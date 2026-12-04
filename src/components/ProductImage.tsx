import { useEffect, useState } from 'react';
import type { Med } from '../lib/types';
import { imageUrl, loadImages, matchImage, type ImageEntry } from '../lib/images';

function Placeholder({ med }: { med: Med }) {
  const f = med.family;
  let path: React.ReactNode;
  if (med.route === 'parenteral') path = <path d="M14 34l16-16 4 4-16 16H14zM28 14l6-6 8 8-6 6M22 28l4 4M10 46l6-6" />;
  else if (/collyre|ophtalm|auricul|nasale/.test(f)) path = <path d="M24 8c8 12 12 18 12 24a12 12 0 0 1-24 0c0-6 4-12 12-24z" />;
  else if (/creme|pommade|gel|lotion|solution\/lotion/.test(f)) path = <path d="M14 14h20l-3 22H17zM18 36v8h12v-8M20 8h8v6h-8z" />;
  else if (/sirop|solution buvable|suspension|poudre/.test(f)) path = <path d="M19 6h10v6l5 6v24a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V18l5-6zM14 28h20" />;
  else if (/suppositoire|ovule/.test(f)) path = <path d="M10 28c0-8 8-14 22-14l6 6c0 14-6 22-14 22-8 0-14-6-14-14z" />;
  else path = <path d="M30 8l10 10-22 22L8 30zM19 19l10 10" />;
  return (
    <div
      className="flex h-[72px] w-[72px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border border-line bg-surface2 text-mute"
      role="img"
      aria-label="Photo non disponible"
    >
      <svg width="30" height="30" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        {path}
      </svg>
      <span className="px-1 text-center text-[9px] leading-tight">Photo non disponible</span>
    </div>
  );
}

/** Photo vérifiée de la boîte exacte, chargée à la demande (lazy) et mise en cache par le service worker ; sinon placeholder compact. */
export function ProductImage({ med }: { med: Med }) {
  const [entry, setEntry] = useState<ImageEntry | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    setEntry(null);
    loadImages().then((s) => alive && setEntry(matchImage(s, med)));
    return () => {
      alive = false;
    };
  }, [med]);

  if (!entry || failed) return <Placeholder med={med} />;
  return (
    <figure className="m-0 shrink-0">
      <img
        src={imageUrl(entry.src)}
        alt={entry.alt ?? `${med.b} ${med.g ?? ''} — ${med.f ?? ''}`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-28 w-28 rounded-2xl border border-line bg-white object-contain p-1"
      />
      <figcaption className="mt-1 max-w-28 text-center text-[9px] leading-tight text-mute">
        Photo : <a className="underline" href={entry.source.url} target="_blank" rel="noreferrer noopener">{entry.source.label}</a>
      </figcaption>
    </figure>
  );
}
