import { useCallback, useEffect, useRef, useState } from 'react';
import { buildIndex, loadIndex, type Index } from './lib/data';
import { loadClinical, type ClinicalStore } from './lib/clinical';
import { Logo } from './components/Logo';
import { SearchBox } from './components/SearchBox';
import { Fiche } from './components/Fiche';
import { ScannerView } from './components/Scanner';
import { useScanner } from './hooks/useScanner';
import { LangProvider, LangToggle, useT } from './i18n';

type Route = { name: 'home' } | { name: 'med'; id: string } | { name: 'scan' };

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('m/')) return { name: 'med', id: decodeURIComponent(h.slice(2)) };
  if (h === 'scan') return { name: 'scan' };
  return { name: 'home' };
}

const go = {
  home: () => void (location.hash = '#/'),
  med: (id: string) => void (location.hash = `#/m/${encodeURIComponent(id)}`),
  scan: () => void (location.hash = '#/scan'),
};

function useRoute(): Route {
  const [r, setR] = useState<Route>(parse);
  useEffect(() => {
    const f = () => {
      setR(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}

function Shell() {
  const t = useT();
  const route = useRoute();
  const [index, setIndex] = useState<Index | null>(null);
  const [clinical, setClinical] = useState<ClinicalStore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sc = useScanner(index);
  const { start } = sc;

  useEffect(() => {
    loadIndex().then(setIndex).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if (route.name !== 'home' && !clinical) loadClinical().then(setClinical);
  }, [route.name, clinical]);

  const pickFiles = useCallback(() => fileRef.current?.click(), []);
  const onFiles = useCallback(
    (files: File[]) => {
      if (!files.length) return;
      go.scan();
      void start(files);
    },
    [start],
  );

  // Ctrl+V d'une capture (Win+Maj+S) : lance le scan directement
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        onFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [onFiles]);

  const med = route.name === 'med' && index ? (index.byId.get(route.id) ?? index.byId.get(index.legacy.get(route.id) ?? '')) : undefined;
  const home = route.name === 'home';

  return (
    <div className="min-h-dvh">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = ''; // permet de re-sélectionner la même capture
        }}
      />

      {!home && (
        <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="mx-auto flex max-w-3xl items-start gap-3 px-4 py-3">
            <div className="shrink-0 pt-0.5">
              <Logo onClick={go.home} />
            </div>
            <div className="min-w-0 flex-1">
              <SearchBox index={index} onPick={(m) => go.med(m.i)} clearOnPick placeholder="Rechercher un médicament…" />
            </div>
          </div>
        </header>
      )}

      <div className="absolute end-3 top-3 z-20" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <LangToggle />
      </div>

      <main className={home ? 'mx-auto flex min-h-dvh max-w-2xl flex-col px-4' : 'mx-auto max-w-3xl px-4 py-6'}>
        {error && (
          <p className="mt-6 rounded-xl border border-bad/40 bg-bad/5 px-4 py-3 text-sm text-bad">
            {t('Impossible de charger le catalogue', 'تعذّر تحميل الدليل')} : {error}
          </p>
        )}

        {home && (
          <div className="flex flex-1 flex-col justify-start pt-[14vh] sm:pt-[18vh]">
            <div className="mb-8 flex justify-center">
              <Logo large />
            </div>
            <SearchBox index={index} onPick={(m) => go.med(m.i)} large autoFocus>
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={pickFiles}
                  className="inline-flex items-center gap-2 rounded-2xl border border-accent/50 px-5 py-3 text-sm font-medium text-accent transition-colors hover:bg-accent/10"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10" />
                  </svg>
                  {t('Scanner Capture', 'مسح لقطة الشاشة')}
                </button>
              </div>
            </SearchBox>
          </div>
        )}

        {route.name === 'med' && index && (med ? (
          <Fiche key={med.i} med={med} index={index} clinical={clinical} onOpen={go.med} />
        ) : (
          <p className="py-16 text-center text-mute">{t('Fiche introuvable dans le catalogue chargé.', 'البطاقة غير موجودة في الدليل المحمَّل.')}</p>
        ))}

        {route.name === 'scan' && index && (
          <ScannerView index={index} clinical={clinical} sc={sc} onPick={pickFiles} onOpen={go.med} />
        )}

        {!index && !error && !home && <p className="py-16 text-center text-mute">{t('Chargement du catalogue…', 'جارٍ تحميل الدليل…')}</p>}

        <footer className={home ? 'mt-auto pb-6 pt-10 text-center' : 'pb-10 pt-12 text-center'}>
          <p className="text-xs text-mute">
            {index?.meta ? `${index.meta.editionStatement} · ${index.all.length} ${t('entrées', 'مدخل')}` : t('Catalogue algérien', 'الدليل الجزائري')}
          </p>
          <p className="mx-auto mt-1 max-w-md text-[11px] leading-snug text-mute/70">
            {t('Outil de référence personnel, non officiel. Un enregistrement au catalogue n’implique pas la disponibilité en officine. Ne remplace ni le RCP ni le jugement du pharmacien.', 'أداة مرجعية شخصية وغير رسمية. التسجيل في الدليل لا يعني توفر الدواء في الصيدلية. لا تغني عن الملخص الرسمي ولا عن تقدير الصيدلي.')}
          </p>
        </footer>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LangProvider>
      <Shell />
    </LangProvider>
  );
}

// ré-export utile aux tests
export { buildIndex };
