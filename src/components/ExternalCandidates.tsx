import { useState } from 'react';
import { apiEnabled, fetchCandidates, type ApiResult } from '../lib/api';
import { useT } from '../i18n';

/** Recherche de documents candidats (BDPM, DailyMed, openFDA) — déclenchée par l'utilisateur, jamais automatique. */
export function ExternalCandidates({ query }: { query: string }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'loading' | ApiResult>('idle');
  if (!apiEnabled) return null;
  const run = async () => {
    setState('loading');
    setState(await fetchCandidates(query));
  };
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
      {state === 'idle' && (
        <button type="button" onClick={run} className="text-accent underline">
          {t('Chercher des documents complémentaires (BDPM · DailyMed · openFDA)', 'البحث عن وثائق مكملة (BDPM · DailyMed · openFDA)')}
        </button>
      )}
      {state === 'loading' && <p className="text-mute">{t('Recherche en cours…', 'جارٍ البحث…')}</p>}
      {typeof state === 'object' && (
        <div className="space-y-2">
          <p className="text-xs text-warn">
            {t('Candidats documentaires non validés : produits étrangers, aucune équivalence établie avec le produit algérien.', 'وثائق مرشحة غير موثقة: منتجات أجنبية، ولم تثبت أي مطابقة مع المنتج الجزائري.')}
          </p>
          {state.state === 'error' && state.sources.length === 0 && (
            <p className="text-bad">
              {t('Sources indisponibles', 'المصادر غير متاحة')} ({state.message}). <button type="button" className="text-accent underline" onClick={run}>{t('Réessayer', 'إعادة المحاولة')}</button>
            </p>
          )}
          {state.sources.map((s) => (
            <div key={s.source}>
              <div className="text-xs font-semibold">{s.label}</div>
              {!s.ok && <p className="text-xs text-mute">{t('Indisponible', 'غير متاح')} : {s.error}</p>}
              {s.ok && s.items.length === 0 && <p className="text-xs text-mute">{t('Aucun résultat', 'لا توجد نتائج')}</p>}
              <ul className="space-y-1">
                {s.items.slice(0, 5).map((it) => (
                  <li key={it.id} className="text-xs text-mute">
                    {it.url ? (
                      <a className="text-accent underline" href={it.url} target="_blank" rel="noreferrer noopener">
                        {it.name ?? it.id}
                      </a>
                    ) : (
                      it.name ?? it.id
                    )}
                    {it.form ? ` — ${it.form}` : ''}
                    {it.composition?.length ? ` — ${it.composition.filter((c) => c.nature === 'SA').map((c) => `${c.substance} ${c.dosage}`).join(' + ')}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
