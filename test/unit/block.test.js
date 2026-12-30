import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { blockClass } from "../../src/vm/extensions/block/index.js";
import { toStageX, toStageY } from "../../src/vm/extensions/block/stage-coordinates.js";
import { OBJECT_LABELS, objectMessageId } from "../../src/vm/extensions/block/object-labels.js";
import translations from "../../src/vm/extensions/block/translations.json";
import entryTranslations from "../../src/gui/lib/libraries/extensions/entry/translations.json";

const root = path.resolve(__dirname, "../..");
const PUBLISHED = "https://asondemita.github.io/xcx-ai-object/dist";
const LOCALES = ["en", "ja", "ja-Hira"];

describe("blockClass", () => {
    const makeRuntime = (mirror = true) => ({
        formatMessage: function (msg) {
            return msg.default;
        },
        ioDevices: { video: { mirror } }
    });

    const objectResult = objects => ({
        detections: objects.map(o => ({
            categories: [{ categoryName: o.name, score: o.score }],
            boundingBox: { originX: o.box[0], originY: o.box[1], width: o.box[2], height: o.box[3] },
            keypoints: []
        }))
    });
    const frame = { videoWidth: 640, videoHeight: 480 };

    const blocksOf = info => info.blocks.filter(item => typeof item === "object");

    test("should create an instance of blockClass", () => {
        const block = new blockClass(makeRuntime());
        expect(block).toBeInstanceOf(blockClass);
    });

    test("getInfo returns the extension id and the blocks in order", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        expect(info.id).toBe("aiObject");
        expect(blockClass.EXTENSION_ID).toBe("aiObject");
        expect(info.extensionURL).toBe(`${PUBLISHED}/aiObject.mjs`);
        expect(info.blocks.map(item => (typeof item === "object" ? item.opcode : item))).toEqual([
            "videoToggle",
            "setVideoTransparency",
            "---",
            "startDetection",
            "stopDetection",
            "setLandmarksVisible",
            "---",
            "whenObjectFound",
            "isObjectFound",
            "objectValue"
        ]);
        expect(Object.keys(info.menus).sort()).toEqual(
            ["objectMenu", "objectValueMenu", "showHideMenu", "videoStateMenu"]);
    });

    test("every block has a method and every menu has an items method", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        blocksOf(info).forEach(b => {
            expect(typeof block[b.opcode]).toBe("function");
            Object.values(b.arguments || {}).forEach(arg => {
                if (arg.menu) {
                    expect(info.menus[arg.menu]).toBeDefined();
                    // the default is one of the menu values
                    const values = block[info.menus[arg.menu].items]().map(item => item.value);
                    expect(values).toContain(arg.defaultValue);
                }
            });
        });
        Object.values(info.menus).forEach(menu => {
            const items = block[menu.items]();
            expect(items.length).toBeGreaterThan(0);
            items.forEach(item => expect(typeof item.value).toBe("string"));
        });
    });

    test("every message id has en / ja / ja-Hira translations", () => {
        const ids = new Set();
        const runtime = makeRuntime();
        runtime.formatMessage = msg => {
            ids.add(msg.id);
            return msg.default;
        };
        // formatMessage in the module is replaced by the constructor.
        const collector = new blockClass(runtime);
        const info = collector.getInfo();
        Object.values(info.menus).forEach(menu => collector[menu.items]());
        // 1 name + 8 blocks + 3 video states + 2 show / hide + 4 values + 80 things
        expect(ids.size).toBe(98);
        ids.forEach(id => expect(id).toMatch(/^aiObject\./));
        LOCALES.forEach(locale => {
            ids.forEach(id => {
                expect(translations[locale]).toHaveProperty([id]);
                expect(translations[locale][id]).not.toBe("");
            });
            // and nothing is left over from the blocks that were taken out
            expect(Object.keys(translations[locale]).sort()).toEqual([...ids].sort());
        });
    });

    test("every one of the 80 things has a name in every language", () => {
        expect(OBJECT_LABELS).toHaveLength(80);
        OBJECT_LABELS.forEach(label => {
            const id = objectMessageId(label.value);
            expect(id).toMatch(/^aiObject\.object\.[a-z_]+$/);
            expect(translations.en[id]).toBe(label.en);
            expect(translations.ja[id]).toBe(label.ja);
            expect(translations["ja-Hira"][id]).toBe(label.hira);
        });
    });

    test("translated block texts keep the arguments of the block", () => {
        const info = new blockClass(makeRuntime()).getInfo();
        const placeholders = text => (text.match(/\[[A-Z_]+\]/g) || []).sort();
        blocksOf(info).forEach(item => {
            const expected = Object.keys(item.arguments || {}).map(name => `[${name}]`)
                .sort();
            expect(placeholders(item.text)).toEqual(expected);
            LOCALES.forEach(locale => {
                expect(placeholders(translations[locale][`aiObject.${item.opcode}`])).toEqual(expected);
            });
        });
    });

    test("the extension is named for what it does, in every language", () => {
        expect(blockClass.EXTENSION_NAME).toBe("AIカメラ（物）");
        expect(translations.ja["aiObject.name"]).toBe("AIカメラ（物）");
        expect(translations["ja-Hira"]["aiObject.name"]).toBe("AIカメラ（もの）");
        expect(translations.en["aiObject.name"]).toBe("AI Camera Object");
        expect(entryTranslations.ja["aiObject.entry.name"]).toBe("AIカメラ（物）");
        expect(entryTranslations["ja-Hira"]["aiObject.entry.name"]).toBe("AIカメラ（もの）");
        expect(entryTranslations.en["aiObject.entry.name"]).toBe("AI Camera Object");
        LOCALES.forEach(locale => {
            expect(entryTranslations[locale]["aiObject.entry.description"]).toMatch(/80/);
        });
    });

    test("the entry points at the published module", () => {
        const code = fs.readFileSync(
            path.join(root, "src/gui/lib/libraries/extensions/entry/index.jsx"), "utf-8");
        expect(code).toContain("extensionId: 'aiObject'");
        expect(code).toContain(`extensionURL: '${PUBLISHED}/aiObject.mjs'`);
        expect(code).toContain("helpLink: 'https://asondemita.github.io/xcx-ai-object/'");
        expect(code).toContain("tags: ['camera', 'ai', 'object']");
        const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8"));
        expect(pkg.extensionId).toBe("aiObject");
    });

    test("WASM version matches the bundled @mediapipe/tasks-vision", () => {
        const pkg = JSON.parse(fs.readFileSync(
            path.join(root, "node_modules/@mediapipe/tasks-vision/package.json"), "utf-8"));
        expect(blockClass.TASKS_VISION_VERSION).toBe(pkg.version);
    });

    test("normalized coordinates convert to stage coordinates", () => {
        // not mirrored: image left edge is stage left edge
        expect(toStageX(0, false)).toBe(-240);
        expect(toStageX(1, false)).toBe(240);
        // mirrored: image left edge is stage right edge
        expect(toStageX(0, true)).toBe(240);
        expect(toStageX(1, true)).toBe(-240);
        expect(toStageX(0.5, true)).toBeCloseTo(0);
        // image top is stage top
        expect(toStageY(0)).toBe(180);
        expect(toStageY(1)).toBe(-180);
    });

    test("nothing is found and the values are empty before anything is detected", () => {
        const block = new blockClass(makeRuntime());
        expect(block.whenObjectFound({ OBJECT: "cat" })).toBe(false);
        expect(block.isObjectFound({ OBJECT: "cat" })).toBe(false);
        ["x", "y", "width", "height"].forEach(value => {
            expect(block.objectValue({ OBJECT: "cat", VALUE: value })).toBe("");
        });
    });

    test("the WASM runtime and the model are read from the dist folder of the module", () => {
        const original = blockClass.extensionURL;
        try {
            expect(blockClass.extensionURL).toBe(`${PUBLISHED}/aiObject.mjs`);
            expect(blockClass.wasmBaseURL).toBe(`${PUBLISHED}/tasks-vision-1.3.0/wasm`);
            expect(blockClass.modelURL).toBe(`${PUBLISHED}/models/efficientdet_lite0.tflite`);
            // a versioned module uses the same folder
            blockClass.extensionURL = "https://example.org/x/dist/0.1.0/aiObject.mjs";
            expect(blockClass.wasmBaseURL).toBe("https://example.org/x/dist/tasks-vision-1.3.0/wasm");
            expect(blockClass.modelURL).toBe("https://example.org/x/dist/models/efficientdet_lite0.tflite");
            blockClass.extensionURL = "http://localhost:8831/dist/aiObject.mjs";
            expect(blockClass.wasmBaseURL).toBe("http://localhost:8831/dist/tasks-vision-1.3.0/wasm");
            expect(blockClass.modelURL).toBe("http://localhost:8831/dist/models/efficientdet_lite0.tflite");
            // no dist folder to read from: the published one
            ["blob:https://example.org/1234", "https://example.org/aiObject.mjs", ""].forEach(url => {
                blockClass.extensionURL = url;
                expect(blockClass.wasmBaseURL).toBe(`${PUBLISHED}/tasks-vision-1.3.0/wasm`);
                expect(blockClass.modelURL).toBe(`${PUBLISHED}/models/efficientdet_lite0.tflite`);
            });
        } finally {
            blockClass.extensionURL = original;
        }
    });

    test("the WASM runtime and the model are in dist", () => {
        const dist = path.join(root, "dist");
        const wasm = path.join(dist, `tasks-vision-${blockClass.TASKS_VISION_VERSION}`, "wasm");
        const source = path.join(root, "node_modules/@mediapipe/tasks-vision/wasm");
        const files = fs.readdirSync(source);
        expect(files).toHaveLength(4);
        files.forEach(file => {
            expect(fs.statSync(path.join(wasm, file)).size).toBe(fs.statSync(path.join(source, file)).size);
        });
        const model = path.join(dist, "models", blockClass.modelURL.split("/").pop());
        expect(fs.statSync(model).size).toBeGreaterThan(1000000);
        // only the model of this extension is shipped
        expect(fs.readdirSync(path.join(dist, "models"))).toEqual(["efficientdet_lite0.tflite"]);
    });

    test("no other host is named in the sources", () => {
        const sources = [];
        const collect = dir => {
            fs.readdirSync(dir, { withFileTypes: true }).forEach(item => {
                const file = path.join(dir, item.name);
                // util and extension-support are links into scratch-vm
                if (item.isSymbolicLink()) return;
                // a tool for the manual: it opens the Xcratch editor to take pictures
                // of the blocks, and is not part of what is published
                if (item.name === "capture-blocks.mjs") return;
                if (item.isDirectory()) collect(file);
                else sources.push(file);
            });
        };
        collect(path.join(root, "src"));
        collect(path.join(root, "scripts"));
        expect(sources.length).toBeGreaterThan(10);
        sources.forEach(file => {
            const code = fs.readFileSync(file, "utf-8");
            // the build script names the logging address once, to remove it
            const text = file.endsWith("rollup.config.mjs") ?
                code.replace('url:"https://odml.pa.googleapis.com/v1/log"', "") : code;
            expect([file, /jsdelivr|googleapis|unpkg|gstatic/.test(text)]).toEqual([file, false]);
            // every web address is the published site (or a namespace / a comment example)
            (text.match(/https?:\/\/[A-Za-z0-9.-]+/g) || []).forEach(url => {
                expect([file, url]).toEqual([
                    file,
                    expect.stringMatching(/^https?:\/\/(asondemita\.github\.io|www\.w3\.org)$/)
                ]);
            });
        });
    });

    test("the built module names no other host: the usage logger of MediaPipe is cut off", () => {
        const code = fs.readFileSync(path.join(root, "dist/aiObject.mjs"), "utf-8");
        // ("type.googleapis.com/..." without a scheme is the name of a protobuf
        // type inside the library, not an address that is fetched)
        const otherHost = /jsdelivr|unpkg|gstatic|\/\/[A-Za-z0-9.-]*googleapis/;
        expect(code).not.toMatch(otherHost);
        // @mediapipe/tasks-vision would post usage statistics to this host
        expect(code).not.toMatch(/odml\.pa\.googleapis\.com/);
        // the logger is built in a failed state: it queues and sends nothing
        expect(code).toMatch(/usage logging is off/);
        expect(code).not.toMatch(/this\.flush\(\);?\s*\},\s*6e4\)/);
        // the library still has the logger: the patch in the build is what removes it
        const library = fs.readFileSync(
            path.join(root, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"), "utf-8");
        expect(library.split("odml.pa.googleapis.com").length).toBe(2);
        expect(code).not.toMatch(/\/v1\/log/);
        const hosts = new Set((code.match(/https?:\/\/[A-Za-z0-9.-]+/g) || [])
            .map(url => url.replace(/^https?:\/\//, "")));
        // stackoverflow.com is in a comment of the library
        expect([...hosts].sort()).toEqual(["asondemita.github.io", "stackoverflow.com"]);
        // and the versioned copies are the same
        const versions = path.join(root, "dist/versions.json");
        if (fs.existsSync(versions)) {
            JSON.parse(fs.readFileSync(versions, "utf-8")).versions.forEach(item => {
                const copy = fs.readFileSync(path.join(root, "dist", item.module), "utf-8");
                expect(copy).not.toMatch(otherHost);
            });
        }
    });

    test("only things are left: no hand, face or body blocks, menus or models", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        const opcodes = blocksOf(info).map(item => item.opcode);
        [
            "isFound", "handPosition", "handGesture", "isHandGesture", "whenGesture",
            "facePosition", "faceExpression", "posePosition"
        ].forEach(opcode => {
            expect(opcodes).not.toContain(opcode);
            expect(block[opcode]).toBeUndefined();
        });
        blocksOf(info).forEach(item => {
            expect(Object.keys(item.arguments || {})).not.toContain("KIND");
        });
        expect(info.menus.kindMenu).toBeUndefined();
        const code = fs.readFileSync(path.join(root, "src/vm/extensions/block/index.js"), "utf-8");
        expect(code).not.toMatch(/GestureRecognizer|FaceLandmarker|PoseLandmarker/);
        expect(code).not.toMatch(/gesture_recognizer|face_landmarker|pose_landmarker/);
    });

    test("starting and stopping take no argument", () => {
        const info = new blockClass(makeRuntime()).getInfo();
        ["startDetection", "stopDetection"].forEach(opcode => {
            const item = info.blocks.find(entry => entry.opcode === opcode);
            expect(item.arguments).toBeUndefined();
            LOCALES.forEach(locale => {
                expect(translations[locale][`aiObject.${opcode}`]).not.toMatch(/\[/);
            });
        });
        expect(translations.ja["aiObject.startDetection"]).toBe("物をみつけはじめる");
        expect(translations.ja["aiObject.stopDetection"]).toBe("物をみつけるのをやめる");
        expect(translations["ja-Hira"]["aiObject.startDetection"]).toBe("ものを みつけはじめる");
        expect(translations["ja-Hira"]["aiObject.stopDetection"]).toBe("ものを みつけるのをやめる");
        // the default texts are the Japanese ones, and no block says "検出"
        info.blocks.filter(entry => typeof entry === "object").forEach(entry => {
            expect(entry.text).toBe(translations.ja[`aiObject.${entry.opcode}`]);
            expect(entry.text).not.toMatch(/検出/);
            expect(translations["ja-Hira"][`aiObject.${entry.opcode}`]).not.toMatch(/けんしゅつ/);
        });
    });

    test("the block texts do not repeat the name of the extension", () => {
        const info = new blockClass(makeRuntime()).getInfo();
        ["whenObjectFound", "isObjectFound", "objectValue"].forEach(opcode => {
            const item = info.blocks.find(entry => entry.opcode === opcode);
            expect(item.text).not.toMatch(/物の/);
            expect(item.text).toMatch(/^\[OBJECT\]/);
            expect(translations.ja[`aiObject.${opcode}`]).toMatch(/^\[OBJECT\]/);
            expect(translations["ja-Hira"][`aiObject.${opcode}`]).toMatch(/^\[OBJECT\]/);
            expect(translations["ja-Hira"][`aiObject.${opcode}`]).not.toMatch(/ものの/);
            expect(translations.en[`aiObject.${opcode}`].replace(/\[[A-Z_]+\]/g, "")).not.toMatch(/object/i);
        });
        expect(translations.ja["aiObject.whenObjectFound"]).toBe("[OBJECT] がみつかったとき");
        expect(translations.ja["aiObject.isObjectFound"]).toBe("[OBJECT] がみつかった");
        expect(translations.ja["aiObject.objectValue"]).toBe("[OBJECT] の [VALUE]");
        expect(translations.en["aiObject.whenObjectFound"]).toBe("when [OBJECT] is found");
    });

    test("object menu lists the 80 kinds with person first, and person is the default", () => {
        const block = new blockClass(makeRuntime());
        const items = block.getObjectMenu();
        expect(items.length).toBe(80);
        expect(new Set(items.map(item => item.value)).size).toBe(80);
        expect(items[0]).toEqual({ text: "人", value: "person" });
        expect(items[1]).toEqual({ text: "犬", value: "dog" });
        expect(items[2]).toEqual({ text: "猫", value: "cat" });
        expect(items[3]).toEqual({ text: "鳥", value: "bird" });
        expect(items[79]).toEqual({ text: "ベンチ", value: "bench" });
        const info = block.getInfo();
        ["whenObjectFound", "isObjectFound", "objectValue"].forEach(opcode => {
            const item = info.blocks.find(entry => entry.opcode === opcode);
            expect(item.arguments.OBJECT.defaultValue).toBe("person");
        });
    });

    test("loanwords stay in katakana in the hiragana menu, and the kite is not an octopus", () => {
        const hira = value => OBJECT_LABELS.find(label => label.value === value).hira;
        const ja = value => OBJECT_LABELS.find(label => label.value === value).ja;
        expect(hira("cup")).toBe("コップ");
        expect(hira("cell phone")).toBe("スマートフォン");
        expect(hira("parking meter")).toBe("パーキングメーター");
        // mixed words: only the loanword part
        expect(hira("toothbrush")).toBe("はブラシ");
        expect(hira("microwave")).toBe("でんしレンジ");
        expect(hira("baseball bat")).toBe("やきゅうのバット");
        expect(hira("skis")).toBe("スキーいた");
        // Japanese words stay in hiragana
        expect(hira("dog")).toBe("いぬ");
        expect(hira("clock")).toBe("とけい");
        expect(hira("elephant")).toBe("ぞう");
        expect(hira("zebra")).toBe("しまうま");
        expect(hira("teddy bear")).toBe("ぬいぐるみのくま");
        expect(ja("kite")).toBe("たこ（空にあげる）");
        expect(hira("kite")).toBe("たこ（そらにあげる）");
        // no kanji in the hiragana names
        OBJECT_LABELS.forEach(label => expect(label.hira).not.toMatch(/[\u4e00-\u9fff]/));
    });

    test("the value menu offers x, y, width and height", () => {
        const block = new blockClass(makeRuntime());
        expect(block.getObjectValueMenu()).toEqual([
            { text: "x座標", value: "x" },
            { text: "y座標", value: "y" },
            { text: "幅", value: "width" },
            { text: "高さ", value: "height" }
        ]);
    });

    test("an object reports its box center and size in stage units", () => {
        const block = new blockClass(makeRuntime(false));
        // box 160x120 px at (80, 60) in a 640x480 frame: center (160, 120)
        block._setResult(objectResult([
            { name: "dog", score: 0.8, box: [80, 60, 160, 120] }
        ]), frame);
        expect(block.whenObjectFound({ OBJECT: "dog" })).toBe(true);
        expect(block.whenObjectFound({ OBJECT: "cat" })).toBe(false);
        expect(block.isObjectFound({ OBJECT: "dog" })).toBe(true);
        expect(block.isObjectFound({ OBJECT: "cat" })).toBe(false);
        expect(block.objectValue({ OBJECT: "dog", VALUE: "x" })).toBe(-120);
        expect(block.objectValue({ OBJECT: "dog", VALUE: "y" })).toBe(90);
        expect(block.objectValue({ OBJECT: "dog", VALUE: "width" })).toBe(120);
        expect(block.objectValue({ OBJECT: "dog", VALUE: "height" })).toBe(90);
        expect(block.objectValue({ OBJECT: "cat", VALUE: "x" })).toBe("");
        expect(block.objectValue({ OBJECT: "cat", VALUE: "width" })).toBe("");
    });

    test("a thing filling the frame is as large as the stage", () => {
        const block = new blockClass(makeRuntime());
        block._setResult(objectResult([
            { name: "person", score: 0.8, box: [0, 0, 640, 480] }
        ]), frame);
        expect(block.objectValue({ OBJECT: "person", VALUE: "x" })).toBeCloseTo(0);
        expect(block.objectValue({ OBJECT: "person", VALUE: "y" })).toBeCloseTo(0);
        expect(block.objectValue({ OBJECT: "person", VALUE: "width" })).toBe(480);
        expect(block.objectValue({ OBJECT: "person", VALUE: "height" })).toBe(360);
    });

    test("object x follows the mirrored video", () => {
        const block = new blockClass(makeRuntime(true));
        block._setResult(objectResult([
            { name: "cat", score: 0.8, box: [80, 60, 160, 120] }
        ]), frame);
        expect(block.objectValue({ OBJECT: "cat", VALUE: "x" })).toBe(120);
        expect(block.objectValue({ OBJECT: "cat", VALUE: "y" })).toBe(90);
        expect(block.objectValue({ OBJECT: "cat", VALUE: "width" })).toBe(120);
    });

    test("the leftmost thing of a kind is reported", () => {
        const block = new blockClass(makeRuntime(false));
        // The more certain dog is on the right: the first follows position, not score.
        block._setResult(objectResult([
            { name: "dog", score: 0.9, box: [320, 240, 320, 240] },
            { name: "cat", score: 0.7, box: [0, 240, 64, 48] },
            { name: "dog", score: 0.6, box: [0, 0, 64, 48] }
        ]), frame);
        expect(block.objectValue({ OBJECT: "dog", VALUE: "x" })).toBe(-216);
        expect(block.objectValue({ OBJECT: "dog", VALUE: "width" })).toBe(48);
        expect(block.objectValue({ OBJECT: "cat", VALUE: "width" })).toBe(48);
        expect(block.objectValue({ OBJECT: "bird", VALUE: "x" })).toBe("");
        // a NUMBER left in a project saved with an older extension is ignored
        expect(block.objectValue({ OBJECT: "dog", NUMBER: 2, VALUE: "x" })).toBe(-216);
    });

    test("the leftmost thing follows the mirrored video", () => {
        const block = new blockClass(makeRuntime(true));
        block._setResult(objectResult([
            { name: "dog", score: 0.9, box: [320, 240, 320, 240] },
            { name: "dog", score: 0.6, box: [0, 0, 64, 48] }
        ]), frame);
        // mirrored: the dog at the right of the image is on the left of the stage
        expect(block.objectValue({ OBJECT: "dog", VALUE: "x" })).toBe(-120);
    });

    test("there is no count block and no number argument", () => {
        const block = new blockClass(makeRuntime(false));
        const info = block.getInfo();
        const opcodes = blocksOf(info).map(item => item.opcode);
        expect(opcodes).not.toContain("objectCount");
        expect(block.objectCount).toBeUndefined();
        blocksOf(info).forEach(item => {
            ["NUMBER", "INDEX", "COUNT"].forEach(name => {
                expect(Object.keys(item.arguments || {})).not.toContain(name);
            });
            expect(item.text).not.toMatch(/NUMBER|番目|数/);
        });
        const value = info.blocks.find(item => item.opcode === "objectValue");
        expect(Object.keys(value.arguments)).toEqual(["OBJECT", "VALUE"]);
        Object.keys(translations).forEach(locale => {
            expect(translations[locale]).not.toHaveProperty(["aiObject.objectCount"]);
            expect(translations[locale]["aiObject.objectValue"]).not.toContain("NUMBER");
        });
    });

    test("a box reaching outside the frame is clipped to it", () => {
        const block = new blockClass(makeRuntime(false));
        block._setResult(objectResult([
            { name: "person", score: 0.9, box: [-64, -48, 384, 288] }
        ]), frame);
        // visible part: 0..320 x 0..240
        expect(block.objectValue({ OBJECT: "person", VALUE: "width" })).toBe(240);
        expect(block.objectValue({ OBJECT: "person", VALUE: "height" })).toBe(180);
        expect(block.objectValue({ OBJECT: "person", VALUE: "x" })).toBe(-120);
        expect(block.objectValue({ OBJECT: "person", VALUE: "y" })).toBe(90);
        // the right and bottom edges are clipped too
        block._setResult(objectResult([
            { name: "person", score: 0.9, box: [480, 360, 320, 240] }
        ]), frame);
        expect(block.objectValue({ OBJECT: "person", VALUE: "width" })).toBe(120);
        expect(block.objectValue({ OBJECT: "person", VALUE: "height" })).toBe(90);
        expect(block.objectValue({ OBJECT: "person", VALUE: "x" })).toBe(180);
        expect(block.objectValue({ OBJECT: "person", VALUE: "y" })).toBe(-135);
        // a box wholly outside the frame is not a detection
        block._setResult(objectResult([
            { name: "person", score: 0.9, box: [700, 0, 64, 48] }
        ]), frame);
        expect(block.isObjectFound({ OBJECT: "person" })).toBe(false);
    });

    test("other spellings of a label match the menu value", () => {
        const block = new blockClass(makeRuntime(false));
        block._setResult(objectResult([
            { name: "Cell_Phone", score: 0.9, box: [0, 0, 64, 48] },
            { name: "sofa", score: 0.8, box: [0, 0, 64, 48] },
            { name: " Teddy Bear ", score: 0.7, box: [0, 0, 64, 48] }
        ]), frame);
        expect(block.whenObjectFound({ OBJECT: "cell phone" })).toBe(true);
        expect(block.whenObjectFound({ OBJECT: "couch" })).toBe(true);
        expect(block.isObjectFound({ OBJECT: "teddy bear" })).toBe(true);
        // and the block argument is normalized the same way
        expect(block.isObjectFound({ OBJECT: "Teddy_Bear" })).toBe(true);
    });

    test("object results are empty without a frame size or detections", () => {
        const block = new blockClass(makeRuntime());
        const dog = objectResult([{ name: "dog", score: 0.8, box: [80, 60, 160, 120] }]);
        block._setResult(dog, frame);
        block._setResult({ detections: [] }, frame);
        expect(block.whenObjectFound({ OBJECT: "dog" })).toBe(false);
        expect(block.isObjectFound({ OBJECT: "dog" })).toBe(false);
        block._setResult(dog, frame);
        block._setResult(dog, undefined);
        expect(block.whenObjectFound({ OBJECT: "dog" })).toBe(false);
        block._setResult(dog, frame);
        block._setResult(undefined, frame);
        expect(block.objectValue({ OBJECT: "dog", VALUE: "x" })).toBe("");
    });

    // A renderer and a document that record what the overlay draws.
    const withOverlay = (run, mirror = true, prepare = () => {}) => {
        const calls = [];
        const ctx = new Proxy({}, {
            get: (target, name) => {
                if (name === "measureText") return () => ({ width: 10 });
                if (name in target) return target[name];
                return (...args) => calls.push([name, ...args]);
            }
        });
        const runtime = makeRuntime(mirror);
        runtime.renderer = {
            createBitmapSkin: jest.fn(() => 7),
            createDrawable: jest.fn(() => 8),
            updateDrawableSkinId: jest.fn(),
            updateBitmapSkin: jest.fn()
        };
        runtime.requestRedraw = jest.fn();
        prepare(runtime);
        const original = global.document;
        global.document = { createElement: () => ({ getContext: () => ctx }) };
        try {
            run(new blockClass(runtime), calls, runtime);
        } finally {
            global.document = original;
        }
    };
    const boxes = calls => calls.filter(call => call[0] === "strokeRect").map(call => call.slice(1));

    test("the boxes are shown from the start", () => {
        const block = new blockClass(makeRuntime());
        expect(block._landmarksVisible).toBe(true);
        const info = block.getInfo();
        const item = info.blocks.find(entry => entry.opcode === "setLandmarksVisible");
        // so the block in the palette is the one that hides them
        expect(item.arguments.MODE.defaultValue).toBe("hide");
        expect(block.getShowHideMenu()).toEqual([
            { text: "隠す", value: "hide" },
            { text: "表示する", value: "show" }
        ]);
        expect(translations.ja["aiObject.setLandmarksVisible"]).toBe("みつけたわくを [MODE]");
        expect(translations["ja-Hira"]["aiObject.setLandmarksVisible"]).toBe("みつけたわくを [MODE]");
        expect(translations["ja-Hira"]["aiObject.setLandmarksVisible"]).toMatch(/わく/);
        LOCALES.forEach(locale => {
            expect(translations[locale]["aiObject.setLandmarksVisible"]).not.toMatch(/点|てん|point/);
        });
    });

    test("a detected thing is boxed on the stage without any block asking for it", () => {
        withOverlay((block, calls, runtime) => {
            // nothing detected yet: the overlay is not even created
            block._drawOverlay();
            expect(runtime.renderer.createBitmapSkin).not.toHaveBeenCalled();
            block._setResult(objectResult([
                { name: "dog", score: 0.8, box: [80, 60, 160, 120] }
            ]), frame);
            block._drawOverlay();
            expect(runtime.renderer.createDrawable).toHaveBeenCalledWith("pen");
            // not mirrored: stage box x -180..-60, y 135..45, on a canvas of twice the stage
            expect(boxes(calls)).toEqual([[120, 90, 240, 180]]);
            expect(calls.filter(call => call[0] === "fillText").map(call => call[1])).toEqual(["犬"]);
            expect(runtime.requestRedraw).toHaveBeenCalled();
        }, false);
    });

    test("the boxes follow the mirrored video", () => {
        withOverlay((block, calls) => {
            block._setResult(objectResult([
                { name: "dog", score: 0.8, box: [80, 60, 160, 120] }
            ]), frame);
            block._drawOverlay();
            expect(boxes(calls)).toEqual([[600, 90, 240, 180]]);
        }, true);
    });

    test("the boxes can be hidden and shown again", () => {
        withOverlay((block, calls, runtime) => {
            block._setResult(objectResult([
                { name: "dog", score: 0.8, box: [80, 60, 160, 120] },
                { name: "cup", score: 0.6, box: [320, 240, 64, 48] }
            ]), frame);
            block._drawOverlay();
            expect(boxes(calls)).toHaveLength(2);
            calls.length = 0;
            block.setLandmarksVisible({ MODE: "hide" });
            expect(block._landmarksVisible).toBe(false);
            // cleared, and nothing drawn
            expect(calls.map(call => call[0])).toEqual(["clearRect"]);
            expect(runtime.renderer.updateBitmapSkin).toHaveBeenCalledTimes(2);
            // hiding the boxes does not stop the detection
            expect(block.isObjectFound({ OBJECT: "dog" })).toBe(true);
            block.setLandmarksVisible({ MODE: "show" });
            expect(block._landmarksVisible).toBe(true);
            expect(boxes(calls)).toHaveLength(2);
        });
    });

    test("stopping the detection clears the results and the boxes", () => {
        withOverlay((block, calls) => {
            block._enabled = true;
            block._setResult(objectResult([
                { name: "dog", score: 0.8, box: [80, 60, 160, 120] }
            ]), frame);
            block._drawOverlay();
            calls.length = 0;
            block.stopDetection();
            expect(block._enabled).toBe(false);
            expect(block._detections).toHaveLength(0);
            expect(block.isObjectFound({ OBJECT: "dog" })).toBe(false);
            expect(calls.map(call => call[0])).toEqual(["clearRect"]);
            // the boxes come back with the next detection
            expect(block._landmarksVisible).toBe(true);
        });
    });

    test("the red stop button stops the detection and leaves the video as it is", async () => {
        withOverlay((block, calls, runtime) => {
            expect(runtime.on).toHaveBeenCalledTimes(1);
            const [event, stopAll] = runtime.on.mock.calls[0];
            expect(event).toBe("PROJECT_STOP_ALL");
            block._enabled = true;
            block._task = { detectForVideo: jest.fn() };
            block._setResult(objectResult([
                { name: "person", score: 0.8, box: [80, 60, 160, 120] }
            ]), frame);
            block._drawOverlay();
            calls.length = 0;
            stopAll();
            expect(block._enabled).toBe(false);
            expect(block.isObjectFound({ OBJECT: "person" })).toBe(false);
            // the boxes are cleared
            expect(calls.map(call => call[0])).toEqual(["clearRect"]);
            // the video is not touched and the model is kept
            expect(runtime.ioDevices.video.disableVideo).not.toHaveBeenCalled();
            expect(runtime.ioDevices.video.enableVideo).not.toHaveBeenCalled();
            expect(runtime.ioDevices.video.setPreviewGhost).not.toHaveBeenCalled();
            expect(runtime.ioDevices.video.mirror).toBe(true);
            expect(block._task).not.toBeNull();
            // a frame that arrives after the stop is not analyzed
            block._detectFrame();
            expect(block._task.detectForVideo).not.toHaveBeenCalled();
        }, true, runtime => {
            runtime.on = jest.fn();
            runtime.ioDevices.video.provider = { video: { readyState: 4, videoWidth: 640, currentTime: 1 } };
            runtime.ioDevices.video.disableVideo = jest.fn();
            runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
            runtime.ioDevices.video.setPreviewGhost = jest.fn();
        });
        // a runtime without events (as in the other tests) is not an error
        expect(() => new blockClass(makeRuntime())).not.toThrow();
    });

    test("the green flag stops everything first, then the start block starts again", async () => {
        const runtime = makeRuntime();
        runtime.on = jest.fn();
        runtime.ioDevices.video.provider = { video: {} };
        const block = new blockClass(runtime);
        const stopAll = runtime.on.mock.calls[0][1];
        const frames = [];
        const original = global.requestAnimationFrame;
        global.requestAnimationFrame = callback => frames.push(callback);
        try {
            // stopped while the model is still loading: no loop starts
            let loaded;
            block._loadTask = jest.fn(() => new Promise(resolve => {
                loaded = resolve;
            }));
            const first = block.startDetection();
            stopAll();
            loaded(null);
            await first;
            expect(block._enabled).toBe(false);
            expect(frames).toHaveLength(0);
            // green flag: stop all, then the start block
            stopAll();
            block._loadTask = jest.fn(() => Promise.resolve(null));
            await block.startDetection();
            expect(block._enabled).toBe(true);
            expect(frames).toHaveLength(1);
            // started twice: still one loop
            await block.startDetection();
            expect(frames).toHaveLength(1);
        } finally {
            global.requestAnimationFrame = original;
        }
    });

    test("starting waits for the model and turns the video on when it is off", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
        const block = new blockClass(runtime);
        block._loadTask = jest.fn(() => Promise.resolve(null));
        await block.startDetection();
        expect(block._enabled).toBe(true);
        expect(block._loadTask).toHaveBeenCalledTimes(1);
        expect(runtime.ioDevices.video.enableVideo).toHaveBeenCalledTimes(1);
        // the mirroring chosen before is kept
        expect(runtime.ioDevices.video.mirror).toBe(true);
        // the video is on already: it is left alone
        runtime.ioDevices.video.provider = { video: {} };
        runtime.ioDevices.video.mirror = false;
        await block.startDetection();
        expect(runtime.ioDevices.video.enableVideo).toHaveBeenCalledTimes(1);
        expect(runtime.ioDevices.video.mirror).toBe(false);
    });

    test("a refused camera does not break the start block", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.reject(new Error("denied")));
        const block = new blockClass(runtime);
        block._loadTask = jest.fn(() => Promise.resolve(null));
        await expect(block.startDetection()).resolves.toBeUndefined();
    });

    test("turning the video off clears detections", () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.disableVideo = jest.fn();
        const block = new blockClass(runtime);
        block._setResult(objectResult([
            { name: "dog", score: 0.8, box: [80, 60, 160, 120] }
        ]), frame);
        block.videoToggle({ VIDEO_STATE: "off" });
        expect(runtime.ioDevices.video.disableVideo).toHaveBeenCalled();
        expect(block._detections).toHaveLength(0);
    });

    test("video on mirrors, flipped does not, and a refused camera is not an error", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.reject(new Error("denied")));
        const block = new blockClass(runtime);
        await expect(block.videoToggle({ VIDEO_STATE: "on-flipped" })).resolves.toBeUndefined();
        expect(runtime.ioDevices.video.mirror).toBe(false);
        await block.videoToggle({ VIDEO_STATE: "on" });
        expect(runtime.ioDevices.video.mirror).toBe(true);
    });

    test("video transparency is clamped to 0..100", () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.setPreviewGhost = jest.fn();
        const block = new blockClass(runtime);
        block.setVideoTransparency({ TRANSPARENCY: 150 });
        expect(runtime.ioDevices.video.setPreviewGhost).toHaveBeenLastCalledWith(100);
        block.setVideoTransparency({ TRANSPARENCY: -5 });
        expect(runtime.ioDevices.video.setPreviewGhost).toHaveBeenLastCalledWith(0);
    });

    test("blocks do not throw without a video device or a renderer", () => {
        const block = new blockClass({ formatMessage: msg => msg.default });
        expect(() => block.videoToggle({ VIDEO_STATE: "on" })).not.toThrow();
        expect(() => block.setVideoTransparency({ TRANSPARENCY: 50 })).not.toThrow();
        block._setResult(objectResult([
            { name: "dog", score: 0.8, box: [80, 60, 160, 120] }
        ]), frame);
        expect(() => block.setLandmarksVisible({ MODE: "show" })).not.toThrow();
        expect(() => block.setLandmarksVisible({ MODE: "hide" })).not.toThrow();
        expect(() => block.stopDetection()).not.toThrow();
    });

    test("the sample project uses only blocks and menu values that exist", () => {
        const file = path.join(root, "projects/object-tracking.sb3");
        const project = JSON.parse(execFileSync("unzip", ["-p", file, "project.json"]).toString());
        expect(project.extensions).toEqual(["aiObject"]);
        expect(project.extensionURLs).toEqual([["aiObject", blockClass.extensionURL]]);
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        const all = Object.values(project.targets[1].blocks);
        const used = all.filter(item => item.opcode.startsWith("aiObject_"));
        expect(used.map(item => item.opcode).sort()).toEqual([
            "aiObject_isObjectFound",
            "aiObject_objectValue",
            "aiObject_objectValue",
            "aiObject_startDetection"
        ]);
        // no block of another extension (the old all-in-one one, for example)
        all.forEach(item => {
            expect(item.opcode).toMatch(/^(aiObject|event|control|looks|motion)_/);
        });
        used.forEach(item => {
            const opcode = item.opcode.replace("aiObject_", "");
            const definition = info.blocks.find(entry => entry.opcode === opcode);
            expect(definition).toBeDefined();
            // every argument is a menu that takes no reporter: its value is a field
            expect(Object.keys(item.inputs)).toEqual([]);
            expect(Object.keys(item.fields).sort())
                .toEqual(Object.keys(definition.arguments || {}).sort());
            Object.keys(item.fields).forEach(name => {
                const menu = info.menus[definition.arguments[name].menu];
                expect(menu.acceptReporters).toBe(false);
                expect(block[menu.items]().map(entry => entry.value)).toContain(item.fields[name][0]);
            });
        });
        // the star follows the person
        const values = used.filter(item => item.opcode === "aiObject_objectValue");
        expect(values.map(item => item.fields.OBJECT[0])).toEqual(["person", "person"]);
        expect(values.map(item => item.fields.VALUE[0]).sort()).toEqual(["x", "y"]);
        // every costume named in the project is in the file
        const names = execFileSync("unzip", ["-Z1", file]).toString()
            .trim()
            .split("\n");
        project.targets.forEach(target => {
            target.costumes.forEach(costume => expect(names).toContain(costume.md5ext));
        });
    });
});
