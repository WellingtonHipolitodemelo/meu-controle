import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'assets/ocr');
fs.mkdirSync(output, { recursive: true });
for (const [source, target] of [
  ['tesseract.js/dist/tesseract.min.js', 'library.ocr'],
  ['tesseract.js/dist/worker.min.js', 'worker.ocr'],
  ['tesseract.js-core/tesseract-core-lstm.js', 'core.ocr'],
  ['tesseract.js-core/tesseract-core-lstm.wasm', 'wasm.ocr'],
  ['@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz', 'portuguese.ocr'],
]) fs.copyFileSync(path.join(root, 'node_modules', source), path.join(output, target));
for (const pkg of ['tesseract.js', 'tesseract.js-core']) {
  const dir = path.join(root, 'node_modules', pkg);
  const license = fs.readdirSync(dir).find(name => /^license/i.test(name));
  if (license) fs.copyFileSync(path.join(dir, license), path.join(output, `${pkg}-LICENSE.txt`));
}
console.log('Leitor OCR e modelo em português preparados como recursos locais.');
