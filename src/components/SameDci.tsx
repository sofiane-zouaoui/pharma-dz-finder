import { useMemo, useState } from 'react';
import type { Index } from '../lib/data';
import type { Med } from '../lib/types';
import { sameDciGroups, type DciGroup } from '../lib/grouping';
import { MedRow } from './MedRow';

const PAGE = 12;

function Group({ g, med, onOpen, defaultOpen }: { g: DciGroup; med: Med; onOpen: (id: string) => void; defaultOpen: boolean }) {
  const [shown, setShown] = useState(PAGE);
  const tone = g.level === 'strict' ? 'text-accent' : g.level === 'other' ? 'text-mute' : 'text-warn';
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className={`text-sm font-medium ${tone}`}>{g.title}</div>
          <div className="text-xs text-mute">{g.note}</div>
        </div>
        <span className="shrink-0 rounded-full bg-surface2 px-2.5 py-0.5 text-xs text-mute">{g.meds.length}</span>
      </summary>
      <ul className="divide-y divide-line border-t border-line">
        {g.meds.slice(0, shown).map((m) => (
          <li key={m.i}>
            <MedRow
              med={m}
              dense
              onClick={() => onOpen(m.i)}
              extra={m.nb === med.nb ? <span className="rounded-full border border-accent/40 px-1.5 text-[10px] text-accent">même marque</span> : null}
            />
          </li>
        ))}
      </ul>
      {g.meds.length > shown && (
        <button
          type="button"
          onClick={() => setShown((s) => s + PAGE * 3)}
          className="w-full border-t border-line px-4 py-2.5 text-sm text-accent hover:bg-surface2"
        >
          Afficher {Math.min(PAGE * 3, g.meds.length - shown)} de plus ({g.meds.length - shown} restants)
        </button>
      )}
    </details>
  );
}

export function SameDci({ med, index, onOpen }: { med: Med; index: Index; onOpen: (id: string) => void }) {
  const groups = useMemo(() => sameDciGroups(index, med), [index, med]);
  const total = groups.reduce((a, g) => a + g.meds.length, 0);
  return (
    <section className="space-y-3" aria-labelledby="same-dci">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="same-dci" className="text-lg font-semibold">
          Autres médicaments avec la même DCI
        </h2>
        <span className="text-xs text-mute">{total} produit{total > 1 ? 's' : ''} · nomenclature uniquement</span>
      </div>
      {groups.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-mute">
          Aucun autre produit avec cette DCI dans la nomenclature.
        </p>
      ) : (
        <>
          <p className="text-xs text-mute">
            DCI : <span className="text-ink">{med.d}</span>. Les produits ne sont pas présentés comme équivalents : dosage, forme, voie et libération
            sont comparés séparément. La substitution reste de la responsabilité du pharmacien.
          </p>
          {groups.map((g, i) => (
            <Group key={g.level} g={g} med={med} onOpen={onOpen} defaultOpen={i === 0} />
          ))}
        </>
      )}
    </section>
  );
}
