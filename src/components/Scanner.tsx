import { useState } from 'react';
import type { Index } from '../lib/data';
import type { ClinicalStore } from '../lib/clinical';
import type { Extracted } from '../lib/match';
import type { Med } from '../lib/types';
import type { useScanner } from '../hooks/useScanner';
import { Fiche } from './Fiche';
import { MedRow } from './MedRow';
import { SearchBox } from './SearchBox';

type Scanner = ReturnType<typeof useScanner>;

const STATUS_UI: Record<Extracted['status'], { label: string; cls: string }> = {
  sure: { label: 'Reconnu', cls: 'border-good/40 text-good' },
  choose: { label: 'Plusieurs présentations', cls: 'border-warn/40 text-warn' },
  dci: { label: 'DCI lue — choisir', cls: 'border-warn/40 text-warn' },
  uncertain: { label: 'À confirmer', cls: 'border-warn/40 text-warn' },
  none: { label: 'Non reconnu', cls: 'border-bad/40 text-bad' },
};

function Entry({ x, index, sc }: { x: Extracted; index: Index; sc: Scanner }) {
  const [manual, setManual] = useState(false);
  const [all, setAll] = useState(false);
  const sel = x.selected ? index.byId.get(x.selected) : null;
  const st = STATUS_UI[x.status];
  const shown = all ? x.candidates : x.candidates.slice(0, 6);
  const setSel = (m: Med | null) => sc.setSelected(x.id, m ? m.i : null);
  return (
    <li className="fade-in rounded-2xl border border-line bg-surface">
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
            <span className="text-xs text-mute">OCR {x.ocrConf}%</span>
            {x.status !== 'none' && <span className="text-xs text-mute">· correspondance {Math.round(x.sim * 100)}%</span>}
            {x.count > 1 && <span className="text-xs text-mute">· lu {x.count}×</span>}
          </div>
          <p className="mt-1 break-words font-mono text-xs text-mute" dir="auto">
            « {x.raw} »
          </p>
        </div>
        <button
          type="button"
          onClick={() => sc.remove(x.id)}
          aria-label="Retirer cette entrée"
          className="shrink-0 rounded-full border border-line p-1.5 text-mute hover:border-bad/50 hover:text-bad"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {x.dosageMismatch && (
        <p className="border-b border-line bg-warn/5 px-4 py-2 text-xs text-warn">
          Le dosage lu ({x.dosageRead.join(', ') || '?'}) ne correspond à aucune présentation proposée : vérifiez avant de confirmer.
        </p>
      )}

      {sel ? (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <MedRow med={sel} dense />
          </div>
          <button type="button" onClick={() => setSel(null)} className="mr-3 shrink-0 rounded-lg border border-line px-2.5 py-1 text-xs text-mute hover:text-ink">
            Changer
          </button>
        </div>
      ) : x.candidates.length > 0 ? (
        <div>
          <p className="px-4 pt-2 text-xs text-mute">
            {x.matchedBy === 'dci' ? 'DCI lue' : 'Nom proche'} : <span className="text-ink">{x.matchedLabel}</span> — choisissez la présentation exacte
            (rien n’est remplacé automatiquement) :
          </p>
          <ul className="divide-y divide-line">
            {shown.map((m) => (
              <li key={m.i}>
                <button type="button" onClick={() => setSel(m)} className="block w-full text-left hover:bg-surface2">
                  <MedRow med={m} dense />
                </button>
              </li>
            ))}
          </ul>
          {x.candidates.length > 6 && !all && (
            <button type="button" onClick={() => setAll(true)} className="w-full border-t border-line px-4 py-2 text-xs text-accent hover:bg-surface2">
              Voir les {x.candidates.length - 6} autres propositions
            </button>
          )}
        </div>
      ) : (
        <p className="px-4 py-3 text-sm text-mute">Aucune présentation proposée pour ce texte.</p>
      )}

      <div className="border-t border-line px-4 py-2">
        <button type="button" onClick={() => setManual((v) => !v)} className="text-xs text-accent">
          {manual ? 'Fermer la correction manuelle' : 'Corriger manuellement (chercher dans la nomenclature)'}
        </button>
        {manual && (
          <div className="mt-2">
            <SearchBox
              index={index}
              autoFocus
              placeholder="Chercher le bon médicament…"
              onPick={(m) => {
                setSel(m);
                setManual(false);
              }}
            />
          </div>
        )}
      </div>
    </li>
  );
}

function Collapsible({ med, index, clinical, onOpen, open }: { med: Med; index: Index; clinical: ClinicalStore | null; onOpen: (id: string) => void; open: boolean }) {
  return (
    <details open={open} className="rounded-3xl border border-line bg-bg">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-3xl bg-surface px-4 py-3">
        <div className="min-w-0">
          <span className="font-semibold">{med.b}</span> <span className="text-accent">{med.g}</span>
          <div className="truncate text-xs text-mute">
            {med.f} · {med.d}
          </div>
        </div>
        <span className="text-xs text-mute">Fiche ▾</span>
      </summary>
      <div className="p-3 sm:p-4">
        <Fiche med={med} index={index} clinical={clinical} onOpen={onOpen} embedded />
      </div>
    </details>
  );
}

export function ScannerView({
  index,
  clinical,
  sc,
  onPick,
  onOpen,
}: {
  index: Index;
  clinical: ClinicalStore | null;
  sc: Scanner;
  onPick: () => void;
  onOpen: (id: string) => void;
}) {
  const { state } = sc;
  const items = state.items;
  const selectedMeds = items.map((x) => (x.selected ? index.byId.get(x.selected) : undefined)).filter((m): m is Med => !!m);
  const unique = [...new Map(selectedMeds.map((m) => [m.i, m])).values()];
  const toConfirm = items.filter((x) => x.status !== 'sure' && x.status !== 'none' && !x.selected);
  const sure = items.filter((x) => x.selected);
  const none = items.filter((x) => x.status === 'none' && !x.selected);

  if (state.phase === 'running') {
    return (
      <div className="mx-auto max-w-md space-y-4 py-16 text-center" role="status" aria-live="polite">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-line border-t-accent" />
        <p className="text-sm">{state.status}</p>
        <div className="h-1.5 overflow-hidden rounded-full bg-surface2">
          <div className="h-full bg-accent transition-all" style={{ width: `${state.pct}%` }} />
        </div>
        <p className="text-xs text-mute">
          Traitement 100 % local sur cet appareil : vos captures ne sont envoyées nulle part et ne sont pas conservées.
        </p>
      </div>
    );
  }

  if (state.phase === 'results') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold">
            {unique.length} fiche{unique.length > 1 ? 's' : ''} confirmée{unique.length > 1 ? 's' : ''}
          </h1>
          <div className="flex gap-2">
            <button type="button" onClick={() => sc.setPhase('review')} className="rounded-xl border border-line px-3 py-1.5 text-sm hover:bg-surface2">
              ← Vérification
            </button>
            <button type="button" onClick={() => { sc.reset(); onPick(); }} className="rounded-xl border border-accent/50 px-3 py-1.5 text-sm text-accent hover:bg-accent/10">
              Nouvelle capture
            </button>
          </div>
        </div>
        {unique.map((m, i) => (
          <Collapsible key={m.i} med={m} index={index} clinical={clinical} onOpen={onOpen} open={unique.length <= 3 || i === 0} />
        ))}
      </div>
    );
  }

  if (state.phase === 'review') {
    return (
      <div className="space-y-5 pb-24">
        <div>
          <h1 className="text-xl font-semibold">Vérification des médicaments détectés</h1>
          <p className="text-sm text-mute">
            {items.length} entrée{items.length > 1 ? 's' : ''} lue{items.length > 1 ? 's' : ''} · {unique.length} confirmée{unique.length > 1 ? 's' : ''} ·{' '}
            {toConfirm.length} à confirmer. Retirez les erreurs avec ✕ ou corrigez manuellement.
          </p>
          {state.error && <p className="mt-2 text-sm text-warn">{state.error}</p>}
        </div>

        {toConfirm.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-warn">À confirmer ({toConfirm.length})</h2>
            <ul className="space-y-3">{toConfirm.map((x) => <Entry key={x.id} x={x} index={index} sc={sc} />)}</ul>
          </section>
        )}
        {sure.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-good">Confirmés ({sure.length})</h2>
            <ul className="space-y-3">{sure.map((x) => <Entry key={x.id} x={x} index={index} sc={sc} />)}</ul>
          </section>
        )}
        {none.length > 0 && (
          <details className="rounded-2xl border border-line">
            <summary className="cursor-pointer px-4 py-2.5 text-sm text-mute">Texte non reconnu ({none.length}) — colonnes autres que le nom, bruit OCR…</summary>
            <ul className="space-y-3 p-3">{none.map((x) => <Entry key={x.id} x={x} index={index} sc={sc} />)}</ul>
          </details>
        )}

        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <span className="text-xs text-mute">{toConfirm.length > 0 ? `${toConfirm.length} entrée(s) non confirmée(s) seront ignorées` : 'Tout est confirmé'}</span>
            <button
              type="button"
              disabled={unique.length === 0}
              onClick={() => sc.setPhase('results')}
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-bg disabled:opacity-40"
            >
              Afficher {unique.length} fiche{unique.length > 1 ? 's' : ''}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-5 py-8 text-center">
      <h1 className="text-2xl font-semibold">Scanner Capture</h1>
      <p className="text-sm text-mute">
        Importez une ou plusieurs captures d’écran de listes de médicaments (XpertPharm). Le texte est lu localement (OCR) puis rapproché de la
        nomenclature.
      </p>
      <button type="button" onClick={onPick} className="rounded-2xl bg-accent px-6 py-3 font-semibold text-bg">
        Choisir des captures
      </button>
      <p className="text-xs text-mute">Astuce : sous Windows, Win+Maj+S puis Ctrl+V ici colle directement une capture.</p>
      <label className="mx-auto flex w-fit items-center gap-2 text-sm text-mute">
        <input type="checkbox" checked={state.arabic} onChange={(e) => sc.setArabic(e.target.checked)} className="accent-teal-400" />
        Texte arabe présent (charge le modèle arabe, plus lent)
      </label>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      <p className="rounded-xl border border-line bg-surface px-4 py-3 text-xs text-mute">
        Confidentialité : aucune capture n’est envoyée à un serveur, ni enregistrée. Aucun nom de patient n’est lu ni conservé.
      </p>
    </div>
  );
}
