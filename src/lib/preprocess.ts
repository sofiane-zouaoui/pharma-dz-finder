/**
 * Pré-traitement d'une capture d'écran pour l'OCR : agrandissement, niveaux de gris, étirement du contraste,
 * inversion automatique des thèmes sombres. Tout reste local (canvas du navigateur).
 */

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Niveaux de gris + étirement de contraste (percentiles 2 %–98 %) + inversion si fond sombre. Modifie `px` en place. */
export function enhance(px: Pixels): { inverted: boolean } {
  const { data, width, height } = px;
  const n = width * height;
  const gray = new Uint8ClampedArray(n);
  const hist = new Uint32Array(256);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const g = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000;
    const v = g | 0;
    gray[i] = v;
    hist[v]++;
    sum += v;
  }
  const mean = sum / n;
  const pct = (p: number) => {
    let acc = 0;
    const target = n * p;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= target) return v;
    }
    return 255;
  };
  const lo = pct(0.02);
  const hi = Math.max(pct(0.98), lo + 1);
  const inverted = mean < 110;
  const scale = 255 / (hi - lo);
  for (let i = 0; i < n; i++) {
    let v = (gray[i] - lo) * scale;
    v = v < 0 ? 0 : v > 255 ? 255 : v;
    if (inverted) v = 255 - v;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  return { inverted };
}

/** Facteur d'agrandissement : le texte de capture est petit (≈12 px) ; l'OCR est meilleur vers 30 px. */
export function scaleFor(width: number, height: number): number {
  const maxSide = Math.max(width, height);
  if (maxSide > 3200) return 3200 / maxSide;
  if (width < 1000) return 3;
  if (width < 2000) return 2;
  return 1;
}

export async function prepareImage(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const s = scaleFor(bmp.width, bmp.height);
  const w = Math.max(1, Math.round(bmp.width * s));
  const h = Math.max(1, Math.round(bmp.height * s));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const img = ctx.getImageData(0, 0, w, h);
  enhance(img);
  ctx.putImageData(img, 0, 0);
  return canvas;
}
