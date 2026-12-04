import type { Med } from '../lib/types';

/** Emplacement d'image : aucune photo n'est affichée sans source vérifiée de l'exact produit (dosage + forme). */
export function FormIcon({ med }: { med: Med }) {
  const f = med.family;
  let path: React.ReactNode;
  if (med.route === 'parenteral')
    path = <path d="M14 34l16-16 4 4-16 16H14zM28 14l6-6 8 8-6 6M22 28l4 4M10 46l6-6" />;
  else if (/collyre|ophtalm|auricul|nasale/.test(f))
    path = <path d="M24 8c8 12 12 18 12 24a12 12 0 0 1-24 0c0-6 4-12 12-24z" />;
  else if (/creme|pommade|gel|lotion|solution\/lotion/.test(f))
    path = <path d="M14 14h20l-3 22H17zM18 36v8h12v-8M20 8h8v6h-8z" />;
  else if (/sirop|solution buvable|suspension|poudre/.test(f))
    path = <path d="M19 6h10v6l5 6v24a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V18l5-6zM14 28h20" />;
  else if (/suppositoire|ovule/.test(f)) path = <path d="M10 28c0-8 8-14 22-14l6 6c0 14-6 22-14 22-8 0-14-6-14-14z" />;
  else path = <path d="M30 8l10 10-22 22L8 30zM19 19l10 10" />;
  return (
    <div
      className="flex h-28 w-28 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line bg-surface2 text-mute"
      role="img"
      aria-label="Image du produit non disponible"
    >
      <svg width="44" height="44" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        {path}
      </svg>
      <span className="px-1 text-center text-[10px] leading-tight">Image non disponible</span>
    </div>
  );
}
