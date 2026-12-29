// Put the MediaPipe WASM runtime into dist/ and check that the object
// detection model is there, so that the extension reads them from the host
// it is published on and needs no other host (school filters often block
// CDNs).
//
//   dist/tasks-vision-{version}/wasm/        copied from node_modules
//   dist/models/efficientdet_lite0.tflite    kept in the repository
//
// The model is not downloaded here: it is committed to the repository. To
// replace it, put the new file at the path above.
//
// Usage: node ./scripts/bundle-assets.mjs
import path from 'path';
import fs from 'fs-extra';
import {fileURLToPath} from 'url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(projectRoot, 'dist');

const MODEL_FILE = 'efficientdet_lite0.tflite';

const tasksVisionDir = path.join(projectRoot, 'node_modules/@mediapipe/tasks-vision');
const {version} = fs.readJsonSync(path.join(tasksVisionDir, 'package.json'));

const wasmDir = path.join(distDir, `tasks-vision-${version}`, 'wasm');
fs.emptyDirSync(wasmDir);
fs.copySync(path.join(tasksVisionDir, 'wasm'), wasmDir);
console.log(`✓ Copied: dist/tasks-vision-${version}/wasm/ (${fs.readdirSync(wasmDir).length} files)`);

const model = path.join(distDir, 'models', MODEL_FILE);
if (!fs.existsSync(model)) {
    console.error(`Error: dist/models/${MODEL_FILE} is missing. Restore it with git, ` +
        'or copy the EfficientDet-Lite0 (float16) object detector model of MediaPipe there.');
    process.exit(1);
}
console.log(`- Kept: dist/models/${MODEL_FILE} (${fs.statSync(model).size} bytes)`);
