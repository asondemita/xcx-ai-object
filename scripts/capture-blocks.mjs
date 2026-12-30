// Capture the extension's blocks, and the sample program, as PNG images for the README.
//
//   node --experimental-websocket scripts/capture-blocks.mjs
//
// Opens the Xcratch editor in headless Chrome with the sample project of this
// repository. Every request to the published site of this extension is answered
// from the local files, so the images show the local build (dist/) and the local
// sample (projects/), not what is published.
//
// Writes images/blocks/<opcode>.png, images/sample.png and images/blocks.json
// (alt text and display width of each image).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDITOR = 'https://xcratch.github.io/editor/';
const CHROME = process.env.CHROME_PATH ||
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCALE = 2; // device pixels per CSS pixel
const PADDING = 2; // CSS pixels around a block
const DEBUG = process.argv.includes('--debug');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
const EXTENSION_ID = pkg.extensionId;

// The sample project names the published URL of the module.
const sampleName = fs.readdirSync(path.join(ROOT, 'projects')).find(f => f.endsWith('.sb3'));
const projectJson = JSON.parse(execFileSync(
    'unzip', ['-p', path.join(ROOT, 'projects', sampleName), 'project.json'],
    {maxBuffer: 64 * 1024 * 1024}
).toString('utf-8'));
const extensionURLs = Array.isArray(projectJson.extensionURLs) ?
    Object.fromEntries(projectJson.extensionURLs) : projectJson.extensionURLs;
const moduleUrl = extensionURLs[EXTENSION_ID];
const SITE = moduleUrl.slice(0, moduleUrl.indexOf('/dist/') + 1); // https://host/repo/
const sampleUrl = `${SITE}projects/${sampleName}`;

const MIME = {
    '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json',
    '.sb3': 'application/octet-stream', '.wasm': 'application/wasm', '.map': 'application/json'
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const launchChrome = async () => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-blocks-'));
    const chrome = spawn(CHROME, [
        '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
        '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
        '--lang=ja', 'about:blank'
    ], {stdio: 'ignore'});
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    const port = fs.readFileSync(portFile, 'utf-8').split('\n')[0];
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    return {chrome, profile, wsUrl: version.webSocketDebuggerUrl, userAgent: version['User-Agent']};
};

const connect = wsUrl => new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = [];
    ws.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.id) {
            const {resolve: ok, reject: ng} = pending.get(message.id);
            pending.delete(message.id);
            if (message.error) ng(new Error(message.error.message));
            else ok(message.result);
        } else {
            listeners.forEach(listener => listener(message));
        }
    };
    ws.onerror = reject;
    ws.onopen = () => resolve({
        send: (method, params = {}, sessionId) => new Promise((ok, ng) => {
            const id = nextId++;
            pending.set(id, {resolve: ok, reject: ng});
            ws.send(JSON.stringify({id, method, params, sessionId}));
        }),
        on: listener => listeners.push(listener),
        close: () => ws.close()
    });
});

// Runs in the page. Finds the scratch-blocks workspace through React.
const PAGE_HELPERS = `
window.__capture = {
    workspace () {
        const el = document.querySelector('[class*="blocks_blocks"]');
        if (!el) return null;
        const key = Object.keys(el).find(k => k.startsWith('__reactInternalInstance') || k.startsWith('__reactFiber'));
        let fiber = el[key];
        while (fiber) {
            if (fiber.stateNode && fiber.stateNode.workspace && fiber.stateNode.ScratchBlocks) {
                return fiber.stateNode.workspace;
            }
            fiber = fiber.return;
        }
        return null;
    },
    // Text of a block as written in a manual: "ビデオを [入] にする".
    text (block) {
        const parts = [];
        block.inputList.forEach(input => {
            input.fieldRow.forEach(field => {
                let text = field.getText ? field.getText() : '';
                if (field.imageElement_) text = text === 'flag' ? '🏁' : ''; // a picture: only the green flag is named
                if (!text) return;
                parts.push(field.EDITABLE || field.menuGenerator_ ? '[' + text + ']' : text);
            });
            const child = input.connection && input.connection.targetBlock();
            if (child) {
                const inner = window.__capture.text(child);
                if (child.isShadow()) parts.push(inner.startsWith('[') ? inner : '(' + inner + ')');
                else if (input.type === 3) parts.push('{ ' + inner + ' }');
                else parts.push(child.outputConnection && child.outputShape_ === 1 ? '＜' + inner + '＞' : '(' + inner + ')');
            }
        });
        let text = parts.join(' ').replace(/ 、/g, '、');
        const next = block.getNextBlock && block.getNextBlock();
        if (next) text += ' / ' + window.__capture.text(next);
        return text;
    },
    rect (block) {
        const r = block.getSvgRoot().getBoundingClientRect();
        return {x: r.left, y: r.top, width: r.width, height: r.height};
    },
    // Hide everything but one block, so that the screenshot has a transparent background.
    isolate (block) {
        let style = document.getElementById('__capture_style');
        if (!style) {
            style = document.createElement('style');
            style.id = '__capture_style';
            style.textContent = 'html, body { background: transparent !important; }' +
                ' * { visibility: hidden !important; }' +
                ' .__capture, .__capture *, clipPath, clipPath * { visibility: visible !important; }';
            document.head.appendChild(style);
        }
        document.querySelectorAll('.__capture').forEach(el => el.classList.remove('__capture'));
        block.getSvgRoot().classList.add('__capture');
    },
    // Scroll the palette so that the block is inside its visible part.
    reveal (block) {
        const ws = window.__capture.workspace();
        const flyout = ws.getFlyout();
        if (block.workspace !== flyout.getWorkspace()) return;
        const y = block.getRelativeToSurfaceXY().y * flyout.getWorkspace().scale;
        flyout.scrollbar_.set(Math.max(0, y - 40));
    },
    extensionBlocks (extensionId) {
        const ws = window.__capture.workspace();
        const flyout = ws && ws.getFlyout && ws.getFlyout();
        if (!flyout) return [];
        return flyout.getWorkspace().getTopBlocks(true).filter(b => b.type.startsWith(extensionId + '_'));
    },
    scripts () {
        const ws = window.__capture.workspace();
        return ws ? ws.getTopBlocks(true) : [];
    }
};
`;

const main = async () => {
    const {chrome, profile, wsUrl, userAgent} = await launchChrome();
    const cdp = await connect(wsUrl);
    try {
        const {targetId} = await cdp.send('Target.createTarget', {url: 'about:blank'});
        const {sessionId} = await cdp.send('Target.attachToTarget', {targetId, flatten: true});
        const send = (method, params) => cdp.send(method, params, sessionId);
        const evaluate = async expression => {
            const {result, exceptionDetails} = await send('Runtime.evaluate', {
                expression, returnByValue: true, awaitPromise: true
            });
            if (exceptionDetails) {
                throw new Error(exceptionDetails.exception ?
                    exceptionDetails.exception.description : exceptionDetails.text);
            }
            return result.value;
        };

        const served = [];
        cdp.on(message => {
            if (message.method === 'Fetch.requestPaused') {
                const {requestId, request} = message.params;
                const relative = decodeURIComponent(new URL(request.url).pathname)
                    .slice(new URL(SITE).pathname.length);
                const file = path.join(ROOT, relative);
                const headers = [
                    {name: 'Access-Control-Allow-Origin', value: '*'},
                    {name: 'Cache-Control', value: 'no-store'}
                ];
                if (file.startsWith(ROOT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
                    served.push(relative);
                    headers.push({name: 'Content-Type', value: MIME[path.extname(file)] || 'application/octet-stream'});
                    send('Fetch.fulfillRequest', {
                        requestId, responseCode: 200, responseHeaders: headers,
                        body: fs.readFileSync(file).toString('base64')
                    });
                } else {
                    send('Fetch.fulfillRequest', {requestId, responseCode: 404, responseHeaders: headers, body: ''});
                }
            } else if (DEBUG && message.method === 'Runtime.consoleAPICalled') {
                console.log('[page]', message.params.args.map(a => a.value || a.description).join(' '));
            }
        });
        await send('Fetch.enable', {patterns: [{urlPattern: `${SITE}*`}]});
        await send('Runtime.enable');
        await send('Page.enable');
        await send('Emulation.setUserAgentOverride', {userAgent, acceptLanguage: 'ja'});
        await send('Emulation.setDeviceMetricsOverride', {
            width: 1600, height: 2400, deviceScaleFactor: SCALE, mobile: false
        });
        await send('Page.addScriptToEvaluateOnNewDocument', {source: PAGE_HELPERS});
        await send('Page.navigate', {url: `${EDITOR}#${sampleUrl}`});

        // Wait until the extension's blocks are in the palette.
        let count = 0;
        for (let i = 0; i < 120 && !count; i++) {
            await sleep(500);
            count = await evaluate(`window.__capture ? window.__capture.extensionBlocks(${JSON.stringify(EXTENSION_ID)}).length : 0`);
        }
        if (!count) {
            if (DEBUG) {
                console.log(await evaluate('location.href + " | " + document.title + " | " + document.body.innerText.slice(0, 300)'));
                const shot = await send('Page.captureScreenshot', {format: 'png'});
                fs.writeFileSync(path.join(os.tmpdir(), 'capture-debug.png'), Buffer.from(shot.data, 'base64'));
            }
            throw new Error(`The blocks of ${EXTENSION_ID} did not appear in the editor. Served: ${served.join(', ') || 'nothing'}`);
        }
        await sleep(1500); // let the palette and the scripts settle

        const language = await evaluate('document.documentElement.lang + "|" + navigator.language');
        const blocks = await evaluate(`window.__capture.extensionBlocks(${JSON.stringify(EXTENSION_ID)}).map(b => ({
            opcode: b.type.slice(${EXTENSION_ID.length + 1}), alt: window.__capture.text(b)
        }))`);
        const scripts = await evaluate('window.__capture.scripts().map(b => window.__capture.text(b))');
        if (DEBUG) console.log({language, served, blocks, scripts});

        const imagesDir = path.join(ROOT, 'images');
        const blocksDir = path.join(imagesDir, 'blocks');
        fs.rmSync(blocksDir, {recursive: true, force: true});
        fs.mkdirSync(blocksDir, {recursive: true});

        const shoot = async (selectExpression, file) => {
            const rect = await evaluate(`(() => {
                const block = ${selectExpression};
                window.__capture.reveal(block);
                window.__capture.isolate(block);
                return window.__capture.rect(block);
            })()`);
            await sleep(50);
            const clip = {
                x: Math.floor(rect.x) - PADDING, y: Math.floor(rect.y) - PADDING,
                width: Math.ceil(rect.width) + (PADDING * 2) + 1,
                height: Math.ceil(rect.height) + (PADDING * 2) + 1,
                scale: 1
            };
            const shot = await send('Page.captureScreenshot', {format: 'png', clip, captureBeyondViewport: true});
            fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
            return {width: clip.width, height: clip.height};
        };

        await send('Emulation.setDefaultBackgroundColorOverride', {color: {r: 0, g: 0, b: 0, a: 0}});
        const manifest = {blocks: [], sample: null};
        for (let i = 0; i < blocks.length; i++) {
            const size = await shoot(
                `window.__capture.extensionBlocks(${JSON.stringify(EXTENSION_ID)})[${i}]`,
                path.join(blocksDir, `${blocks[i].opcode}.png`)
            );
            manifest.blocks.push({
                opcode: blocks[i].opcode, file: `images/blocks/${blocks[i].opcode}.png`, alt: blocks[i].alt, ...size
            });
        }
        if (scripts.length !== 1) {
            throw new Error(`The sample should have one script, but it has ${scripts.length}.`);
        }
        const sampleSize = await shoot('window.__capture.scripts()[0]', path.join(imagesDir, 'sample.png'));
        manifest.sample = {file: 'images/sample.png', alt: scripts[0], ...sampleSize};

        fs.writeFileSync(path.join(imagesDir, 'blocks.json'), `${JSON.stringify(manifest, null, 2)}\n`);
        // In a table the page would shrink a picture to make room for the text beside it:
        // max-width keeps the blocks at one size. The sample stands alone and may shrink.
        const tag = (item, keepSize) => `<img src="${item.file}" width="${item.width}"` +
            `${keepSize ? ' style="max-width:none"' : ''} alt="${item.alt}">`;
        console.log(`Editor language: ${language}`);
        console.log(`Served from local files: ${served.join(', ')}`);
        manifest.blocks.forEach(item => console.log(tag(item, true)));
        console.log(tag(manifest.sample));
    } finally {
        cdp.close();
        chrome.kill();
        await sleep(300);
        fs.rmSync(profile, {recursive: true, force: true});
    }
};

main().catch(error => {
    console.error(error.message);
    process.exit(1);
});
