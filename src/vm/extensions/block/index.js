import {FilesetResolver, ObjectDetector} from '@mediapipe/tasks-vision';
import BlockType from '../../extension-support/block-type';
import ArgumentType from '../../extension-support/argument-type';
import Cast from '../../util/cast';
import {STAGE_WIDTH, STAGE_HEIGHT, toStageX, toStageY} from './stage-coordinates';
import {OBJECT_LABELS, normalizeLabel, objectMessageId} from './object-labels';
import translations from './translations.json';
import blockIcon from './block-icon.svg';
import menuIcon from './menu-icon.svg';

/**
 * Formatter which is used for translation.
 * This will be replaced which is used in the runtime.
 * @param {object} messageData - format-message object
 * @returns {string} - message for the locale
 */
let formatMessage = messageData => messageData.default;

/**
 * Setup format-message for this extension.
 */
const setupTranslations = () => {
    if (typeof formatMessage.setup !== 'function') return;
    const localeSetup = formatMessage.setup();
    if (localeSetup && localeSetup.translations[localeSetup.locale]) {
        Object.assign(
            localeSetup.translations[localeSetup.locale],
            translations[localeSetup.locale]
        );
    }
};

const EXTENSION_ID = 'aiObject';

/**
 * URL to get this extension as a module.
 * When it was loaded as a module, 'extensionURL' will be replaced a URL which is retrieved from.
 * @type {string}
 */
let extensionURL = 'https://asondemita.github.io/xcx-ai-object/dist/aiObject.mjs';

/**
 * The `dist/` folder this extension is published in. The WASM runtime and
 * the model are read from it when the module was loaded from somewhere
 * that has no `dist/` folder (a local file, for example).
 * @type {string}
 */
const DEFAULT_ASSET_BASE_URL = 'https://asondemita.github.io/xcx-ai-object/dist/';

/**
 * Version of @mediapipe/tasks-vision whose WASM runtime is fetched. It must
 * be the version bundled into this module (see package.json); a unit test
 * checks that the two agree.
 * @type {string}
 */
const TASKS_VISION_VERSION = '1.3.0';

/**
 * File name of the object detection model (EfficientDet-Lite0, trained on
 * COCO) in the `models/` folder.
 * @type {string}
 */
const MODEL_FILE = 'efficientdet_lite0.tflite';

/**
 * The folder holding the WASM runtime and the model: the `dist/` folder the
 * module was loaded from, so that no other host is needed (school filters
 * often block CDNs). It is the same for `dist/aiObject.mjs` and for a
 * versioned `dist/1.2.3/aiObject.mjs`.
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @returns {string} - URL of the `dist/` folder, ending with a slash.
 */
const assetBaseURL = moduleURL => {
    const url = String(moduleURL || '');
    const at = url.lastIndexOf('/dist/');
    if (!/^https?:\/\//.test(url) || at < 0) return DEFAULT_ASSET_BASE_URL;
    return url.slice(0, at + '/dist/'.length);
};

/**
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @returns {string} - folder of the WASM runtime (too large to bundle into
 *   the module). The folder name carries the version, so modules of older
 *   versions keep finding the runtime they were built for.
 */
const wasmBaseURL = moduleURL =>
    `${assetBaseURL(moduleURL)}tasks-vision-${TASKS_VISION_VERSION}/wasm`;

/**
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @param {string} file - file name of a model.
 * @returns {string} - URL of the model.
 */
const modelURL = (moduleURL, file) => `${assetBaseURL(moduleURL)}models/${file}`;

/**
 * Maximum number of things detected at once, all kinds together. The blocks
 * always report the first one of a kind (the leftmost on the stage).
 * @type {number}
 */
const MAX_OBJECTS = 10;

/**
 * Things the object detector is less sure about than this are ignored.
 * @type {number}
 */
const OBJECT_SCORE_THRESHOLD = 0.5;

/**
 * Video states, the same values as the video sensing extension.
 */
const VideoState = {
    OFF: 'off',
    ON: 'on',
    ON_FLIPPED: 'on-flipped'
};

/**
 * Color of the boxes drawn around the detected things.
 * @type {string}
 */
const OVERLAY_COLOR = '#d500f9';

/**
 * The overlay canvas is drawn at twice the stage size to stay sharp.
 * @type {number}
 */
const OVERLAY_SCALE = 2;

const round1 = value => Math.round(value * 10) / 10;

/**
 * Scratch 3.0 blocks which find things (dogs, cats, cups ...) in the camera
 * video with MediaPipe.
 */
class ExtensionBlocks {
    /**
     * A translation object which is used in this class.
     * @param {FormatObject} formatter - translation object
     */
    static set formatMessage (formatter) {
        formatMessage = formatter;
        if (formatMessage) setupTranslations();
    }

    /**
     * @return {string} - the name of this extension.
     */
    static get EXTENSION_NAME () {
        return formatMessage({
            id: 'aiObject.name',
            default: 'AIカメラ（物）',
            description: 'name of the extension'
        });
    }

    /**
     * @return {string} - the ID of this extension.
     */
    static get EXTENSION_ID () {
        return EXTENSION_ID;
    }

    /**
     * @return {string} - version of the MediaPipe WASM runtime this extension loads.
     */
    static get TASKS_VISION_VERSION () {
        return TASKS_VISION_VERSION;
    }

    /**
     * @return {string} - folder the WASM runtime is read from.
     */
    static get wasmBaseURL () {
        return wasmBaseURL(extensionURL);
    }

    /**
     * @return {string} - URL of the object detection model.
     */
    static get modelURL () {
        return modelURL(extensionURL, MODEL_FILE);
    }

    /**
     * URL to get this extension.
     * @type {string}
     */
    static get extensionURL () {
        return extensionURL;
    }

    /**
     * Set URL to get this extension.
     * The extensionURL will be changed to the URL of the loading server.
     * @param {string} url - URL
     */
    static set extensionURL (url) {
        extensionURL = url;
    }

    /**
     * Construct a set of blocks for the AI Camera Object extension.
     * @param {Runtime} runtime - the Scratch 3.0 runtime.
     */
    constructor (runtime) {
        /**
         * The Scratch 3.0 runtime.
         * @type {Runtime}
         */
        this.runtime = runtime;

        if (runtime.formatMessage) {
            // Replace 'formatMessage' to a formatter which is used in the runtime.
            formatMessage = runtime.formatMessage;
        }

        // Whether the detector is running.
        this._enabled = false;

        // Latest detections, most certain first. Each item is
        // {label, score, x, y, width, height} (normalized box center and size).
        this._detections = [];

        // The loaded MediaPipe task and its in-flight load promise.
        this._task = null;
        this._taskPromise = null;
        this._filesetPromise = null;

        // Detection loop state.
        this._loopScheduled = false;
        this._lastVideoTime = -1;
        this._lastTimestamp = 0;

        // The boxes are shown from the start; the overlay itself is created
        // lazily, when there is a first box to draw.
        this._landmarksVisible = true;
        this._overlayCanvas = null;
        this._overlayCtx = null;
        this._overlaySkinId = null;
        this._overlayDrawableId = null;

        // The red stop button (and the green flag, which stops everything
        // first) stops the detection like the stop block does. The video is
        // left as it is and the loaded model is kept.
        if (typeof runtime.on === 'function') {
            runtime.on('PROJECT_STOP_ALL', () => this.stopDetection());
        }
    }

    /**
     * @returns {object} metadata for this extension and its blocks.
     */
    getInfo () {
        setupTranslations();
        return {
            id: ExtensionBlocks.EXTENSION_ID,
            name: ExtensionBlocks.EXTENSION_NAME,
            extensionURL: ExtensionBlocks.extensionURL,
            blockIconURI: blockIcon,
            menuIconURI: menuIcon,
            showStatusButton: false,
            blocks: [
                {
                    opcode: 'videoToggle',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiObject.videoToggle',
                        default: 'ビデオを [VIDEO_STATE] にする',
                        description: 'turn the camera video on or off'
                    }),
                    arguments: {
                        VIDEO_STATE: {
                            type: ArgumentType.STRING,
                            menu: 'videoStateMenu',
                            defaultValue: VideoState.ON
                        }
                    }
                },
                {
                    opcode: 'setVideoTransparency',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiObject.setVideoTransparency',
                        default: 'ビデオの透明度を [TRANSPARENCY] にする',
                        description: 'set the transparency of the video preview'
                    }),
                    arguments: {
                        TRANSPARENCY: {type: ArgumentType.NUMBER, defaultValue: 50}
                    }
                },
                '---',
                {
                    opcode: 'startDetection',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiObject.startDetection',
                        default: '物をみつけはじめる',
                        description: 'start detecting things'
                    })
                },
                {
                    opcode: 'stopDetection',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiObject.stopDetection',
                        default: '物をみつけるのをやめる',
                        description: 'stop detecting things'
                    })
                },
                {
                    opcode: 'setLandmarksVisible',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiObject.setLandmarksVisible',
                        default: 'みつけたわくを [MODE]',
                        description: 'show or hide the boxes around the detected things on the stage'
                    }),
                    arguments: {
                        // The boxes are shown from the start, so the block
                        // that is dragged out is the one that hides them.
                        MODE: {type: ArgumentType.STRING, menu: 'showHideMenu', defaultValue: 'hide'}
                    }
                },
                '---',
                {
                    opcode: 'whenObjectFound',
                    blockType: BlockType.HAT,
                    text: formatMessage({
                        id: 'aiObject.whenObjectFound',
                        default: '[OBJECT] がみつかったとき',
                        description: 'runs when the chosen kind of thing comes into view'
                    }),
                    arguments: {
                        OBJECT: {type: ArgumentType.STRING, menu: 'objectMenu', defaultValue: 'person'}
                    }
                },
                {
                    opcode: 'isObjectFound',
                    blockType: BlockType.BOOLEAN,
                    text: formatMessage({
                        id: 'aiObject.isObjectFound',
                        default: '[OBJECT] がみつかった',
                        description: 'whether the chosen kind of thing is in view'
                    }),
                    arguments: {
                        OBJECT: {type: ArgumentType.STRING, menu: 'objectMenu', defaultValue: 'person'}
                    }
                },
                {
                    opcode: 'objectValue',
                    blockType: BlockType.REPORTER,
                    text: formatMessage({
                        id: 'aiObject.objectValue',
                        default: '[OBJECT] の [VALUE]',
                        description: 'stage position or size of the chosen kind of thing'
                    }),
                    arguments: {
                        OBJECT: {type: ArgumentType.STRING, menu: 'objectMenu', defaultValue: 'person'},
                        VALUE: {type: ArgumentType.STRING, menu: 'objectValueMenu', defaultValue: 'x'}
                    }
                }
            ],
            menus: {
                videoStateMenu: {acceptReporters: false, items: 'getVideoStateMenu'},
                showHideMenu: {acceptReporters: false, items: 'getShowHideMenu'},
                objectMenu: {acceptReporters: false, items: 'getObjectMenu'},
                objectValueMenu: {acceptReporters: false, items: 'getObjectValueMenu'}
            }
        };
    }

    // ---- Menus ----

    /**
     * Build menu items from a list of {value, id, default}.
     * @param {Array} list - menu definitions.
     * @returns {Array} - items for a block menu.
     */
    _menuItems (list) {
        return list.map(item => ({
            text: formatMessage({id: item.id, default: item.default, description: 'menu item'}),
            value: String(item.value)
        }));
    }

    getVideoStateMenu () {
        return this._menuItems([
            {value: VideoState.ON, id: 'aiObject.videoState.on', default: '入'},
            {value: VideoState.OFF, id: 'aiObject.videoState.off', default: '切'},
            {value: VideoState.ON_FLIPPED, id: 'aiObject.videoState.onFlipped', default: '左右反転'}
        ]);
    }

    getShowHideMenu () {
        return this._menuItems([
            {value: 'hide', id: 'aiObject.landmarks.hide', default: '隠す'},
            {value: 'show', id: 'aiObject.landmarks.show', default: '表示する'}
        ]);
    }

    getObjectMenu () {
        return this._menuItems(OBJECT_LABELS.map(label => ({
            value: label.value,
            id: objectMessageId(label.value),
            default: label.ja
        })));
    }

    getObjectValueMenu () {
        return this._menuItems([
            {value: 'x', id: 'aiObject.objectValue.x', default: 'x座標'},
            {value: 'y', id: 'aiObject.objectValue.y', default: 'y座標'},
            {value: 'width', id: 'aiObject.objectValue.width', default: '幅'},
            {value: 'height', id: 'aiObject.objectValue.height', default: '高さ'}
        ]);
    }

    // ---- Video ----

    /**
     * @returns {?object} - the runtime's video IO device.
     */
    _videoDevice () {
        const devices = this.runtime && this.runtime.ioDevices;
        return (devices && devices.video) || null;
    }

    /**
     * @returns {?HTMLVideoElement} - the camera video element, when it is on.
     */
    _videoElement () {
        const device = this._videoDevice();
        return (device && device.provider && device.provider.video) || null;
    }

    /**
     * @returns {boolean} - whether the stage shows the video mirrored.
     */
    _isMirrored () {
        const device = this._videoDevice();
        return !device || device.mirror !== false;
    }

    /**
     * Turn the camera on (mirrored unless `flipped`).
     * @param {boolean} [flipped] - show the image as the camera sees it.
     * @returns {Promise} - resolves when the video is ready or was refused.
     */
    _enableVideo (flipped = false) {
        const device = this._videoDevice();
        if (!device) return Promise.resolve();
        device.mirror = !flipped;
        const request = device.enableVideo();
        if (!request || typeof request.then !== 'function') return Promise.resolve();
        // A refused camera permission must not break the script.
        return request.catch(() => {});
    }

    videoToggle (args) {
        const state = Cast.toString(args.VIDEO_STATE);
        const device = this._videoDevice();
        if (!device) return;
        if (state === VideoState.OFF) {
            device.disableVideo();
            this._clearDetections();
            return;
        }
        return this._enableVideo(state === VideoState.ON_FLIPPED);
    }

    setVideoTransparency (args) {
        const device = this._videoDevice();
        if (!device) return;
        const transparency = Math.max(0, Math.min(100, Cast.toNumber(args.TRANSPARENCY)));
        device.setPreviewGhost(transparency);
    }

    // ---- Detection ----

    /**
     * @returns {Promise} - resolves to the WASM fileset of the task.
     */
    _loadFileset () {
        if (!this._filesetPromise) {
            this._filesetPromise = FilesetResolver.forVisionTasks(wasmBaseURL(extensionURL))
                .catch(error => {
                    this._filesetPromise = null;
                    throw error;
                });
        }
        return this._filesetPromise;
    }

    /**
     * Create the MediaPipe object detector.
     * @param {object} fileset - the WASM fileset.
     * @param {string} delegate - 'GPU' or 'CPU'.
     * @returns {Promise} - resolves to the task.
     */
    _createTask (fileset, delegate) {
        return ObjectDetector.createFromOptions(fileset, {
            baseOptions: {
                modelAssetPath: modelURL(extensionURL, MODEL_FILE),
                delegate
            },
            runningMode: 'VIDEO',
            maxResults: MAX_OBJECTS,
            scoreThreshold: OBJECT_SCORE_THRESHOLD
        });
    }

    /**
     * Load the object detector, on the GPU when possible.
     * @returns {Promise} - resolves to the task, or null when loading failed.
     */
    _loadTask () {
        if (this._task) return Promise.resolve(this._task);
        if (!this._taskPromise) {
            this._taskPromise = this._loadFileset()
                .then(fileset => this._createTask(fileset, 'GPU')
                    .catch(() => this._createTask(fileset, 'CPU')))
                .then(task => {
                    this._task = task;
                    return task;
                })
                .catch(error => {
                    // Forget the failure so the block can be tried again.
                    this._taskPromise = null;
                    // eslint-disable-next-line no-console
                    console.error('AI Camera Object: failed to load the object detector', error);
                    return null;
                });
        }
        return this._taskPromise;
    }

    /**
     * Start the detector. The block waits until the model is loaded, so the
     * blocks after it can use the results right away.
     * @returns {Promise} - resolves when the detector is ready.
     */
    startDetection () {
        this._enabled = true;
        // Detection needs the camera, so turn it on when it is off.
        const video = this._videoElement() ? Promise.resolve() : this._enableVideo(!this._isMirrored());
        return Promise.all([video, this._loadTask()]).then(() => {
            this._scheduleLoop();
        });
    }

    stopDetection () {
        this._enabled = false;
        this._clearDetections();
    }

    _clearDetections () {
        this._detections = [];
        this._drawOverlay();
    }

    /**
     * Run the detection loop on the next animation frame while the detector
     * is enabled.
     */
    _scheduleLoop () {
        if (this._loopScheduled || !this._enabled) return;
        if (typeof requestAnimationFrame !== 'function') return;
        this._loopScheduled = true;
        requestAnimationFrame(() => {
            this._loopScheduled = false;
            this._detectFrame();
            this._scheduleLoop();
        });
    }

    /**
     * Run the detector on the current video frame.
     */
    _detectFrame () {
        if (!this._enabled || !this._task) return;
        const video = this._videoElement();
        if (!video || video.readyState < 2 || !video.videoWidth) {
            // The camera was turned off: do not keep reporting stale results.
            if (!video && this._detections.length > 0) this._clearDetections();
            return;
        }
        // Skip when the camera has not produced a new frame yet.
        if (video.currentTime === this._lastVideoTime) return;
        this._lastVideoTime = video.currentTime;
        // MediaPipe requires strictly increasing timestamps.
        const timestamp = Math.max(performance.now(), this._lastTimestamp + 1);
        this._lastTimestamp = timestamp;
        try {
            this._setResult(this._task.detectForVideo(video, timestamp), video);
        } catch (error) {
            // eslint-disable-next-line no-console
            console.warn('AI Camera Object: detection failed', error);
        }
        this._drawOverlay();
    }

    /**
     * Store an object detector result as normalized boxes, most certain first.
     * @param {object} result - result object of the object detector.
     * @param {object} frame - the analyzed frame ({videoWidth, videoHeight});
     *   the boxes are reported in its pixels.
     */
    _setResult (result, frame) {
        const frameWidth = frame && frame.videoWidth;
        const frameHeight = frame && frame.videoHeight;
        const objects = [];
        if (frameWidth && frameHeight) {
            ((result && result.detections) || []).forEach(detection => {
                const category = detection.categories && detection.categories[0];
                const box = detection.boundingBox;
                if (!category || !box) return;
                // Keep the part of the box that is inside the frame.
                const left = Math.max(0, box.originX);
                const top = Math.max(0, box.originY);
                const right = Math.min(frameWidth, box.originX + box.width);
                const bottom = Math.min(frameHeight, box.originY + box.height);
                if (right <= left || bottom <= top) return;
                objects.push({
                    label: normalizeLabel(category.categoryName),
                    score: category.score,
                    x: (left + right) / 2 / frameWidth,
                    y: (top + bottom) / 2 / frameHeight,
                    width: (right - left) / frameWidth,
                    height: (bottom - top) / frameHeight
                });
            });
        }
        objects.sort((a, b) => b.score - a.score);
        this._detections = objects;
    }

    /**
     * The detected things of a kind, ordered from the left of the stage to
     * the right so that the first one does not swap from frame to frame.
     * @param {*} label - value of the object menu.
     * @returns {Array} - the object detections of that kind.
     */
    _objectsFor (label) {
        const key = normalizeLabel(Cast.toString(label));
        const mirror = this._isMirrored();
        return this._detections
            .filter(object => object.label === key)
            .sort((a, b) => toStageX(a.x, mirror) - toStageX(b.x, mirror));
    }

    // ---- Blocks: things ----

    whenObjectFound (args) {
        return this.isObjectFound(args);
    }

    isObjectFound (args) {
        return this._objectsFor(args.OBJECT).length > 0;
    }

    objectValue (args) {
        // Always the first one: the leftmost on the stage.
        const object = this._objectsFor(args.OBJECT)[0];
        if (!object) return '';
        switch (Cast.toString(args.VALUE)) {
        case 'y': return round1(toStageY(object.y));
        case 'width': return round1(object.width * STAGE_WIDTH);
        case 'height': return round1(object.height * STAGE_HEIGHT);
        default: return round1(toStageX(object.x, this._isMirrored()));
        }
    }

    // ---- Box overlay ----

    setLandmarksVisible (args) {
        this._landmarksVisible = Cast.toString(args.MODE) !== 'hide';
        this._drawOverlay();
    }

    /**
     * Create the renderer skin and drawable for the overlay if needed.
     * @returns {boolean} - whether the overlay is available.
     */
    _ensureOverlay () {
        if (this._overlaySkinId !== null) return true;
        const renderer = this.runtime && this.runtime.renderer;
        if (!renderer || typeof document === 'undefined') return false;
        const canvas = document.createElement('canvas');
        canvas.width = STAGE_WIDTH * OVERLAY_SCALE;
        canvas.height = STAGE_HEIGHT * OVERLAY_SCALE;
        this._overlayCanvas = canvas;
        this._overlayCtx = canvas.getContext('2d');
        this._overlaySkinId = renderer.createBitmapSkin(canvas, OVERLAY_SCALE);
        // The 'pen' layer group is above the video and behind every sprite.
        this._overlayDrawableId = renderer.createDrawable('pen');
        renderer.updateDrawableSkinId(this._overlayDrawableId, this._overlaySkinId);
        return true;
    }

    /**
     * Redraw the overlay from the latest detections (or clear it when hidden).
     */
    _drawOverlay () {
        const visible = this._landmarksVisible && this._detections.length > 0;
        // Nothing to draw and nothing to clear: do not create the overlay yet.
        if (!visible && this._overlaySkinId === null) return;
        if (!this._ensureOverlay()) return;
        const ctx = this._overlayCtx;
        const mirror = this._isMirrored();
        ctx.clearRect(0, 0, this._overlayCanvas.width, this._overlayCanvas.height);
        if (visible) {
            this._detections.forEach(object => {
                this._drawBox(ctx, object, mirror);
            });
        }
        this.runtime.renderer.updateBitmapSkin(this._overlaySkinId, this._overlayCanvas, OVERLAY_SCALE);
        this.runtime.requestRedraw();
    }

    /**
     * Draw the box of a detected thing with its name.
     * @param {CanvasRenderingContext2D} ctx - drawing context.
     * @param {object} object - an object detection.
     * @param {boolean} mirror - whether the video preview is mirrored.
     */
    _drawBox (ctx, object, mirror) {
        const width = object.width * STAGE_WIDTH * OVERLAY_SCALE;
        const height = object.height * STAGE_HEIGHT * OVERLAY_SCALE;
        const left = ((toStageX(object.x, mirror) + (STAGE_WIDTH / 2)) * OVERLAY_SCALE) - (width / 2);
        const top = (((STAGE_HEIGHT / 2) - toStageY(object.y)) * OVERLAY_SCALE) - (height / 2);
        ctx.strokeStyle = OVERLAY_COLOR;
        ctx.lineWidth = 4;
        ctx.strokeRect(left, top, width, height);
        const known = OBJECT_LABELS.find(label => label.value === object.label);
        const name = known ?
            formatMessage({id: objectMessageId(known.value), default: known.ja, description: 'menu item'}) :
            object.label;
        ctx.font = `bold ${12 * OVERLAY_SCALE}px sans-serif`;
        ctx.textBaseline = 'top';
        const padding = 3 * OVERLAY_SCALE;
        const labelWidth = ctx.measureText(name).width + (padding * 2);
        const labelHeight = 16 * OVERLAY_SCALE;
        // Keep the name inside the stage when the box touches the top edge.
        const labelTop = Math.max(0, top - labelHeight);
        ctx.fillStyle = OVERLAY_COLOR;
        ctx.fillRect(left - 2, labelTop, labelWidth, labelHeight);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(name, left - 2 + padding, labelTop + (2 * OVERLAY_SCALE));
    }
}

export {ExtensionBlocks as default, ExtensionBlocks as blockClass};
