import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Index } from '../lib/data';
import type { Med } from '../lib/types';
import { fuzzySearch, search } from '../lib/search';
import { MedRow } from './MedRow';
import { useT } from '../i18n';
import { ExternalCandidates } from './ExternalCandidates';
import { baseKey } from '../lib/substance';

interface Props {
  index: Index | null;
  onPick: (med: Med) => void;
  autoFocus?: boolean;
  large?: boolean;
  placeholder?: string;
  clearOnPick?: boolean;
  children?: React.ReactNode; // affiché sous la liste de résultats
}

export function SearchBox({ index, onPick, autoFocus, large, placeholder, clearOnPick, children }: Props) {
  const t = useT();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(true);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const exact = useMemo(() => (index && q.trim() ? search(index, q, 60) : []), [index, q]);
  const approx = useMemo(
    () => (index && exact.length === 0 && q.trim().length >= 4 ? fuzzySearch(index, q) : []),
    [index, q, exact.length],
  );
  const hits = exact.length ? exact : approx;
  const isApprox = !exact.length && approx.length > 0;

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, listId]);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const pick = (m: Med) => {
    onPick(m);
    if (clearOnPick) setQ('');
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, Math.max(hits.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      if (open && hits[active]) {
        e.preventDefault();
        pick(hits[active].med);
      }
    } else if (e.key === 'Escape') {
      if (open && q) setOpen(false);
      else setQ('');
    }
  };

  const showPanel = open && q.trim().length > 0;

  return (
    <div className="w-full">
      <div className="relative">
        <svg
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-mute ${large ? 'left-5' : 'left-3.5'}`}
          width={large ? 22 : 18}
          height={large ? 22 : 18}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showPanel && hits.length > 0}
          aria-controls={listId}
          aria-activedescendant={showPanel && hits.length ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          value={q}
          disabled={!index}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          placeholder={index ? (placeholder ?? t('Nom, DCI, dosage, forme, laboratoire…', 'الاسم، DCI، الجرعة، الشكل، المخبر…')) : t('Chargement du catalogue…', 'جارٍ تحميل الدليل…')}
          className={[
            'w-full rounded-2xl border border-line bg-surface text-ink placeholder:text-mute/70 focus:border-accent/70',
            large ? 'py-4 pl-14 pr-12 text-lg' : 'py-2.5 pl-11 pr-10 text-base',
          ].join(' ')}
        />
        {q && (
          <button
            type="button"
            aria-label={t('Effacer', 'مسح')}
            onClick={() => {
              setQ('');
              inputRef.current?.focus();
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-mute hover:text-ink"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>

      {showPanel && (
        <div className="fade-in mt-2 overflow-hidden rounded-2xl border border-line bg-surface">
          {hits.length > 0 ? (
            <>
              <div className="flex items-center justify-between border-b border-line px-4 py-1.5 text-xs text-mute">
                <span>
                  {isApprox ? t('Résultats approchants', 'نتائج تقريبية') : hits.length >= 60 ? t('60 premiers résultats', 'أول 60 نتيجة') : `${hits.length} ${t(hits.length > 1 ? 'résultats' : 'résultat', 'نتيجة')}`}
                </span>
                <span className="hidden sm:inline">{t('↑↓ naviguer · Entrée ouvrir · Échap fermer', '↑↓ تنقل · Enter فتح · Esc إغلاق')}</span>
              </div>
              <ul id={listId} role="listbox" className="max-h-[56vh] divide-y divide-line overflow-y-auto overscroll-contain">
                {hits.map((h, i) => (
                  <li key={h.med.i}>
                    <MedRow med={h.med} id={`${listId}-${i}`} active={i === active} onClick={() => pick(h.med)} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="space-y-2 px-4 py-4 text-sm text-mute">
              <p>
                {t('Aucun résultat dans le catalogue pour', 'لا توجد نتيجة في الدليل عن')} « {q.trim()} ». {t('Aucune correspondance n’est inventée.', 'لا يتم اختلاق أي مطابقة.')}
              </p>
              <ExternalCandidates query={baseKey(q) || q.trim()} />
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
