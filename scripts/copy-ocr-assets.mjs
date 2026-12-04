// Copie les ressources OCR (worker, cœur WASM, données de langue) depuis node_modules vers public/ocr
// afin que l'OCR fonctionne 100 % en local, sans CDN tiers et sans envoyer d'image à l'extérieur.
import { mkdirSync, copyFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const out = join(root, 'public', 'ocr');
mkdirSync(join(out, 'core'), { recursive: true });
mkdirSync(join(out, 'lang'), { recursive: true });

const copy = (src, dst) => {
  if (!existsSync(src)) throw new Error(`Fichier OCR introuvable : ${src} (npm install ?)`);
  copyFileSync(src, dst);
};

copy(join(nm, 'tesseract.js', 'dist', 'worker.min.js'), join(out, 'worker.min.js'));

const coreDir = join(nm, 'tesseract.js-core');
for (const f of readdirSync(coreDir)) {
  // Le navigateur charge uniquement les variantes « .wasm.js » LSTM (WASM embarqué).
  if (/^tesseract-core.*lstm\.wasm\.js$/.test(f)) copy(join(coreDir, f), join(out, 'core', f));
}

for (const lang of ['fra', 'eng', 'ara']) {
  copy(
    join(nm, '@tesseract.js-data', lang, '4.0.0_best_int', `${lang}.traineddata.gz`),
    join(out, 'lang', `${lang}.traineddata.gz`),
  );
}
console.log('[ocr] ressources copiées dans public/ocr');
