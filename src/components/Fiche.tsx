import type { Index } from '../lib/data';
import type { Med } from '../lib/types';
import { useEffect, useState } from 'react';
import { displayStatus, resolveClinical, type ClinicalEntry, type ClinicalStore, type ClinicalText, type DisplayStatus, type Resolution } from '../lib/clinical';
import { useLang, useT } from '../i18n';
import { baseKey } from '../lib/substance';
import { loadEnriched, type RecordV2 } from '../lib/enriched';
import type { SectionKey, SectionOut } from '../../enrichment/src/types';
import { ExternalCandidates } from './ExternalCandidates';
import { candidatesGeneratedAt, candidatesOf, loadCandidates, type CandidateRow } from '../lib/candidates';
import { ROUTE_LABEL, releaseLabel } from '../lib/forms';
import { ProductImage } from './ProductImage';
import { SameDci } from './SameDci';
import { TYPE_LABEL } from './MedRow';

const ORIGIN: Record<string, string> = { F: 'Fabriqué localement', I: 'Importé' };

const Chip = ({ children, tone = 'mute' }: { children: React.ReactNode; tone?: 'mute' | 'accent' | 'warn' }) => (
  <span
    className={[
      'rounded-full border px-2.5 py-0.5 text-xs',
      tone === 'accent' ? 'border-accent/40 text-accent' : tone === 'warn' ? 'border-warn/40 text-warn' : 'border-line text-mute',
    ].join(' ')}
  >
    {children}
  </span>
);

const STATUS_UI: Record<DisplayStatus, { fr: string; ar: string; cls: string }> = {
  verified: { fr: 'Vérifié', ar: 'موثّق', cls: 'border-good/50 text-good' },
  partially_verified: { fr: 'Partiellement vérifié', ar: 'موثّق جزئيا', cls: 'border-accent/50 text-accent' },
  unverified: { fr: 'Non vérifié', ar: 'غير موثّق', cls: 'border-warn/50 text-warn' },
  unavailable: { fr: 'Indisponible', ar: 'غير متاح', cls: 'border-line text-mute' },
};
function StatusBadge({ status }: { status: DisplayStatus }) {
  const t = useT();
  const u = STATUS_UI[status];
  return <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${u.cls}`}>{t(u.fr, u.ar)}</span>;
}

const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : undefined);

const NONE_FR = 'Aucun élément précis établi dans la référence disponible.';
const NONE_AR = 'لا توجد معلومة محددة في المرجع المتاح.';

function Body({ value, none }: { value?: string | string[]; none: string }) {
  if (!value || (Array.isArray(value) && !value.length)) return <p className="text-sm text-mute">{none}</p>;
  if (Array.isArray(value))
    return (
      <ul className="list-disc space-y-1 pl-5 text-sm marker:text-accent/60">
        {value.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ul>
    );
  return <p className="text-sm leading-relaxed">{value}</p>;
}
function BodyAr({ value }: { value?: string | string[] }) {
  if (!value || (Array.isArray(value) && !value.length)) return <p className="ar text-sm text-mute">{NONE_AR}</p>;
  if (Array.isArray(value))
    return (
      <ul className="ar list-disc space-y-1 pr-5 marker:text-accent/60">
        {value.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ul>
    );
  return <p className="ar">{value}</p>;
}

type Key = keyof ClinicalText;
const SECTIONS: Array<{ key: Key; fr: string; ar: string; tone?: 'warn' }> = [
  { key: 'type', fr: 'Type de médicament', ar: 'نوع الدواء' },
  { key: 'indications', fr: 'À quoi sert ?', ar: 'ما فائدته؟' },
  { key: 'timing', fr: 'Quand le prendre ?', ar: 'متى يؤخذ؟' },
  { key: 'meals', fr: 'Par rapport aux repas ?', ar: 'العلاقة بالوجبات؟' },
  { key: 'how', fr: 'Comment le prendre ?', ar: 'كيف يؤخذ؟' },
  { key: 'contraindications', fr: 'Contre-indications', ar: 'موانع الاستعمال', tone: 'warn' },
  { key: 'precautions', fr: 'Précautions', ar: 'تحذيرات واحتياطات', tone: 'warn' },
  { key: 'sideEffects', fr: 'Effets indésirables', ar: 'الآثار الجانبية' },
];

function ClinicalCards({ entry, differences, status }: { entry: ClinicalEntry; differences: string[]; status: DisplayStatus }) {
  const r = entry.reference;
  const { lang } = useLang();
  const t = useT();
  return (
    <section className="space-y-3" aria-label="Informations cliniques">
      <div className="rounded-2xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <StatusBadge status={status} />
          <Chip tone="accent">{entry.level === 'exact' ? t('Produit exact', 'المنتج نفسه') : differences.length ? t('Référence proche', 'مرجع قريب') : t('Référence compatible', 'مرجع متوافق')}</Chip>
          <span className="text-xs text-mute">{t('Document du', 'تاريخ الوثيقة')} {fmtDate(r.documentDate)}</span>
        </div>
        <p className="text-mute">
          {entry.level === 'exact' ? (
            <>Informations tirées de la notice de ce produit.</>
          ) : (
            <>
              Informations tirées du RCP de <span className="text-ink">{r.product}</span> ({r.holder}, {r.country}) — même substance, même dosage, même forme,
              même voie et même libération que ce produit. <span className="text-warn">Ce n’est pas la notice du produit algérien exact.</span>
            </>
          )}
        </p>
        {differences.length > 0 && (
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-warn">
            {differences.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
        {r.note && <p className="mt-1 text-xs text-warn">{r.note}</p>}
      </div>

      {SECTIONS.filter((s) => s.key !== 'sideEffects' || entry.fr.sideEffects?.length || entry.ar.sideEffects?.length).map((s) => (
        <div key={s.key} className="rounded-2xl border border-line bg-surface px-4 py-3">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h3 className={`text-sm font-semibold ${s.tone === 'warn' ? 'text-warn' : ''}`}>{s.fr}</h3>
            <span className="ar text-sm text-mute">{s.ar}</span>
          </div>
          {(() => {
            const sep = 'border-t border-line pt-3 sm:border-t-0 sm:pt-0';
            const fr = (
              <div lang="fr" dir="ltr" className={lang === 'ar' ? sep + ' sm:border-r sm:pr-5' : ''}>
                <Body value={entry.fr[s.key]} none={NONE_FR} />
              </div>
            );
            const ar = (
              <div lang="ar" dir="rtl" className={lang === 'ar' ? '' : sep + ' sm:border-l sm:pl-5'}>
                <BodyAr value={entry.ar[s.key]} />
              </div>
            );
            // l'ordre du DOM suit la langue choisie (lecture, lecteurs d'écran, RTL)
            return (
              <div className={`grid gap-3 sm:grid-cols-2 sm:gap-5 ${lang === 'ar' ? 'sm:[direction:rtl]' : ''}`}>
                {lang === 'ar' ? (
                  <>
                    {ar}
                    {fr}
                  </>
                ) : (
                  <>
                    {fr}
                    {ar}
                  </>
                )}
              </div>
            );
          })()}
        </div>
      ))}
    </section>
  );
}

const STAGE_UI = {
  strict: { label: 'Référence compatible trouvée', cls: 'border-good/40 text-good' },
  close: { label: 'Forme proche', cls: 'border-warn/40 text-warn' },
  partial: { label: 'Même substance — écart à vérifier', cls: 'border-warn/40 text-warn' },
} as const;

function Unverified({ med, res }: { med: Med; res: Resolution }) {
  const t = useT();
  const [cands, setCands] = useState<CandidateRow[]>([]);
  const [when, setWhen] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadCandidates().then((s) => {
      if (!alive) return;
      setCands(candidatesOf(s, med));
      setWhen(candidatesGeneratedAt(s));
    });
    return () => {
      alive = false;
    };
  }, [med]);
  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-warn/30 bg-warn/5 px-4 py-4">
        <div className="mb-1 flex flex-wrap items-center gap-2 text-sm font-semibold text-warn">
          <StatusBadge status={displayStatus(res, cands.length > 0)} />
          {t('Informations cliniques non vérifiées pour cette formulation exacte', 'المعلومات السريرية غير موثّقة لهذه التركيبة بالذات')}
        </div>
        <p className="text-sm text-mute">
          Aucune référence officielle déjà extraite et compatible (substance, dosage, forme, voie, libération) n’est rattachée à{' '}
          <span className="text-ink">
            {med.b} {med.g}
          </span>
          . La nomenclature algérienne ne contient ni indication ni posologie : rien n’a été déduit ni généré.
        </p>
        <p className="ar mt-2 text-sm text-mute">
          لا يوجد مرجع رسمي مطابق تم استخراج محتواه لهذه التركيبة، لذلك لا تُعرض معلومات سريرية.
        </p>
      </div>

      {res.examined.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
          <h3 className="mb-1 text-sm font-semibold">{t('Références examinées et écartées', 'المراجع المفحوصة والمستبعدة')}</h3>
          <ul className="space-y-1 text-xs text-mute">
            {res.examined.map((x) => (
              <li key={x.entryId}>
                <span className="text-ink">{x.product}</span> — {x.reasons.join(' ; ')}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ExternalCandidates query={baseKey(med.d).split(' ').slice(0, 3).join(' ')} />

      {cands.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface px-4 py-3">
          <h3 className="mb-1 text-sm font-semibold">{t('Références officielles candidates (BDPM)', 'مراجع رسمية مرشحة (BDPM)')}</h3>
          <p className="mb-2 text-xs text-mute">
            RCP français trouvés par substance, dosage, forme, voie et libération{when ? ` (index du ${new Date(when).toLocaleDateString('fr-FR')})` : ''}. Le
            contenu n’a pas été extrait ni traduit : ouvrez le RCP pour le consulter.
          </p>
          <ul className="space-y-2">
            {cands.map((c) => (
              <li key={c.cis} className="rounded-xl border border-line bg-surface2 px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] ${STAGE_UI[c.stage].cls}`}>{STAGE_UI[c.stage].label}</span>
                  <a
                    className="text-accent underline"
                    href={`https://base-donnees-publique.medicaments.gouv.fr/medicament/${c.cis}/extrait`}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {c.name}
                  </a>
                </div>
                <div className="text-xs text-mute">
                  {c.form} · {c.holder}
                </div>
                {c.differences.map((d) => (
                  <div key={d} className="text-xs text-warn">
                    ⚠ {d}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const ENRICHED_SECTIONS: Array<{ key: SectionKey; fr: string; ar: string; tone?: 'warn' }> = [
  { key: 'type', fr: 'Type de médicament et classe', ar: 'نوع الدواء وصنفه' },
  { key: 'indications', fr: 'À quoi sert ?', ar: 'ما فائدته؟' },
  { key: 'timing', fr: 'Quand et comment le prendre ? (posologie, fréquence, durée)', ar: 'متى وكيف يؤخذ؟ (الجرعة، التكرار، المدة)' },
  { key: 'meals', fr: 'Par rapport aux repas ?', ar: 'العلاقة بالوجبات؟' },
  { key: 'how', fr: 'Mode d’administration', ar: 'طريقة الاستعمال' },
  { key: 'contraindications', fr: 'Contre-indications', ar: 'موانع الاستعمال', tone: 'warn' },
  { key: 'interactions', fr: 'Interactions importantes', ar: 'التداخلات الدوائية المهمة', tone: 'warn' },
  { key: 'precautions', fr: 'Avertissements et précautions', ar: 'تحذيرات واحتياطات', tone: 'warn' },
  { key: 'sideEffects', fr: 'Effets indésirables importants', ar: 'الآثار الجانبية المهمة' },
];

function EnrichedSection({ sec, title }: { sec: SectionOut | undefined; title: (typeof ENRICHED_SECTIONS)[number] }) {
  const { lang } = useLang();
  const t = useT();
  const st = (sec?.status ?? 'unavailable') as DisplayStatus;
  const empty = !sec || sec.status === 'unavailable' || (!sec.fr?.length && !sec.ar?.length);
  const fr = (
    <div lang="fr" dir="ltr">
      <Body value={sec?.fr} none={sec?.note ?? NONE_FR} />
    </div>
  );
  const ar = (
    <div lang="ar" dir="rtl">
      <BodyAr value={sec?.ar} />
    </div>
  );
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className={`text-sm font-semibold ${title.tone === 'warn' ? 'text-warn' : ''}`}>{t(title.fr, title.ar)}</h3>
        <div className="flex flex-wrap items-center gap-2">
          {!empty && sec && (
            <span className={`rounded-full border px-2 py-0.5 text-[11px] ${sec.level === 'product' ? 'border-accent/40 text-accent' : 'border-warn/40 text-warn'}`}>
              {sec.level === 'product'
                ? t('Propre au produit (référence compatible)', 'خاص بهذا المنتج (مرجع متوافق)')
                : t('Information sur la substance — pas propre à ce produit', 'معلومة عامة عن المادة الفعالة — ليست خاصة بهذا المنتج')}
            </span>
          )}
          <StatusBadge status={st} />
        </div>
      </div>
      {empty ? (
        <p className="text-sm text-mute">
          {lang === 'ar' ? (sec?.noteAr ?? NONE_AR) : (sec?.note ?? NONE_FR)}
          {lang !== 'ar' && <span className="ar block text-sm">{sec?.noteAr ?? NONE_AR}</span>}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">{lang === 'ar' ? <>{ar}{fr}</> : <>{fr}{ar}</>}</div>
      )}
      {!empty && sec?.note && (
        <p className="mt-2 text-xs text-warn">ⓘ {lang === 'ar' ? (sec.noteAr ?? sec.note) : sec.note}</p>
      )}
      {sec?.conflicts?.length ? (
        <div className="mt-2 rounded-xl border border-warn/40 bg-warn/5 px-3 py-2 text-xs text-warn">
          <div className="font-semibold">{t('Sources en désaccord — vérifier avant usage', 'تضارب بين المصادر — يجب التحقق قبل الاستعمال')}</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {sec.conflicts.map((c, i) => (
              <li key={i}>
                {c.text} <span className="text-mute">({c.ref})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {!empty && sec && sec.sources.length > 0 && (
        <p className="mt-2 text-[11px] text-mute">
          {t('Source', 'المصدر')} :{' '}
          {sec.sources.map((x, i) => (
            <span key={x.url + x.ref}>
              {i > 0 && ' · '}
              <a className="text-accent underline" href={x.url} target="_blank" rel="noreferrer noopener">
                {x.ref}
              </a>
            </span>
          ))}
          {sec.origin === 'llm' && <span> — {t('reformulé et traduit, chiffres et unités contrôlés', 'أُعيدت صياغته وترجمته مع مراقبة الأرقام والوحدات')}</span>}
        </p>
      )}
    </div>
  );
}

export function EnrichedCards({ rec }: { rec: RecordV2 }) {
  const t = useT();
  return (
    <section className="space-y-3" aria-label={t('Informations cliniques enrichies', 'المعلومات السريرية')}>
      <div className="rounded-2xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <StatusBadge status={rec.status as DisplayStatus} />
          <span className="text-xs text-mute">{t('Mise à jour', 'آخر تحديث')} : {fmtDate(rec.checkedAt)}</span>
        </div>
        <p className="text-mute">
          {rec.locked
            ? t('Fiche validée par un humain.', 'بطاقة تمت مراجعتها والموافقة عليها من مختص.')
            : t(
                'Fiche générée automatiquement à partir de documents officiels, puis contrôlée par des règles automatiques. Elle n’a pas été validée par un pharmacien. Chaque rubrique indique son statut et sa source.',
                'بطاقة مولَّدة آليا من وثائق رسمية ثم فُحصت بقواعد آلية. لم يراجعها صيدلي بعد. كل فقرة تبيّن حالتها ومصدرها.',
              )}
        </p>
        <p className="mt-1 text-xs text-warn">
          {t(
            'Les sources étrangères décrivent un produit de référence ou la substance active : ce n’est pas la notice du produit algérien.',
            'المصادر الأجنبية تخص منتجا مرجعيا أو المادة الفعالة، وليست نشرة المنتج الجزائري نفسه.',
          )}
        </p>
        {rec.humanReview.needed && !rec.locked && rec.humanReview.reasons.length > 0 && (
          <details className="mt-1 text-xs text-mute">
            <summary className="cursor-pointer">{t('Points à valider par un humain', 'نقاط تحتاج مراجعة بشرية')} ({rec.humanReview.reasons.length})</summary>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {rec.humanReview.reasons.slice(0, 8).map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
      {ENRICHED_SECTIONS.map((s) => (
        <EnrichedSection key={s.key} sec={rec.sections[s.key]} title={s} />
      ))}
      <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs text-mute">
        <h3 className="mb-1 text-sm font-semibold text-ink">{t('Documents consultés', 'الوثائق المعتمدة')}</h3>
        <ul className="space-y-1">
          {rec.sources.map((s) => (
            <li key={s.docId}>
              <a className="text-accent underline" href={s.url} target="_blank" rel="noreferrer noopener">
                {s.title}
              </a>{' '}
              — {s.source.toUpperCase()} · {s.kind.toUpperCase()} · {t('consulté le', 'بتاريخ')} {fmtDate(s.retrievedAt)} ·{' '}
              {s.level === 'compatible' || s.level === 'exact'
                ? t('composition, dosage, forme, voie et libération concordent', 'التركيب والجرعة والشكل والطريق والتحرر متطابقة')
                : s.level === 'close'
                  ? t('forme proche', 'شكل قريب')
                  : t('même substance seulement', 'نفس المادة الفعالة فقط')}
              {s.differences.length > 0 && <span className="text-warn"> ⚠ {s.differences.join(' ; ')}</span>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Fiche({
  med,
  index,
  clinical,
  onOpen,
  embedded,
}: {
  med: Med;
  index: Index;
  clinical: ClinicalStore | null;
  onOpen: (id: string) => void;
  embedded?: boolean;
}) {
  const t = useT();
  const res = resolveClinical(clinical, med);
  const entry = res.entry;
  // fiche enrichie automatiquement (fragment chargé à l'ouverture ; aucune recherche documentaire dans le navigateur)
  const [rec, setRec] = useState<RecordV2 | null>(null);
  useEffect(() => {
    let alive = true;
    setRec(null);
    if (!entry) loadEnriched(med).then((r) => alive && setRec(r));
    return () => {
      alive = false;
    };
  }, [med, !!entry]); // eslint-disable-line react-hooks/exhaustive-deps
  const usable = !!rec && Object.values(rec.sections).some((x) => x && x.status !== 'unavailable');
  const merged = index.dups.get(med.i) ?? [];
  const dciQ = encodeURIComponent(med.d.split('/')[0].trim());
  const dailyQ = encodeURIComponent(med.d.split('/')[0].split(' ')[0].toLowerCase());
  return (
    <article className="fade-in space-y-6" aria-label={`Fiche ${med.b}`}>
      <header className="rounded-3xl border border-line bg-surface p-5">
        <div className="flex gap-4">
          <ProductImage med={med} />
          <div className="min-w-0 flex-1">
            <h1 className={embedded ? 'text-xl font-semibold' : 'text-2xl font-semibold'}>{med.b}</h1>
            <p className="mt-0.5 text-accent">{med.g ?? t('Dosage non renseigné', 'الجرعة غير مذكورة')}</p>
            <p className="text-sm">{med.f ?? t('Forme non renseignée', 'الشكل غير مذكور')}</p>
            <p className="mt-1 text-sm text-mute">
              {t('DCI', 'الاسم العلمي (DCI)')} : <span className="text-ink" dir="ltr">{med.d}</span>
            </p>
            <p className="text-sm text-mute">
              {med.lab ?? t('Laboratoire non renseigné', 'المخبر غير مذكور')}
              {med.co ? ` (${med.co})` : ''}
            </p>
            {med.c && (
              <p className="text-sm text-mute">
                {t('Conditionnement', 'التعبئة')} : <span className="text-ink" dir="ltr">{med.c}</span>
              </p>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {med.t && <Chip tone="accent">{TYPE_LABEL[med.t] ?? med.t}</Chip>}
          {med.o && <Chip>{ORIGIN[med.o] ?? med.o}</Chip>}
          {med.l && <Chip tone="warn">{med.l}</Chip>}
          {med.h === 1 && !med.r && <Chip tone="warn">{t('Circuit hospitalier — pas d’usage officine indiqué', 'استعمال استشفائي — غير مُشار إليه للصيدلية')}</Chip>}
          {med.r === 1 && med.h === 1 && <Chip>{t('Officine + hôpital', 'صيدلية + مستشفى')}</Chip>}
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1 text-xs text-mute sm:grid-cols-2">
          {med.rn && (
            <div className="flex justify-between gap-2">
              <dt>{t('N° d’enregistrement', 'رقم التسجيل')}</dt>
              <dd className="text-ink">{med.rn}</dd>
            </div>
          )}
          {med.rd && (
            <div className="flex justify-between gap-2">
              <dt>{t('Enregistrement (dernière date)', 'تاريخ التسجيل')}</dt>
              <dd className="text-ink">{fmtDate(med.rd)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <dt>{t('Voie (déduite de la forme)', 'طريق الإعطاء (مستنتج من الشكل)')}</dt>
            <dd className="text-ink">{ROUTE_LABEL[med.route]}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>{t('Libération (déduite)', 'نوع التحرر (مستنتج)')}</dt>
            <dd className="text-ink">{releaseLabel(med.release)}</dd>
          </div>
          {med.ob && (
            <div className="col-span-full flex justify-between gap-2">
              <dt>{t('Observation', 'ملاحظة')}</dt>
              <dd className="text-right text-ink">{med.ob}</dd>
            </div>
          )}
        </dl>
      </header>

      {entry ? (
        <ClinicalCards entry={entry} differences={res.differences} status={displayStatus(res, false)} />
      ) : usable ? (
        <EnrichedCards rec={rec!} />
      ) : (
        <Unverified med={med} res={res} />
      )}

      {merged.length > 0 && (
        <p className="rounded-2xl border border-line bg-surface px-4 py-2 text-xs text-mute">
          {t('Entrées apparentées fusionnées avec cette fiche (conservées dans les données)', 'مدخلات مماثلة مدمجة مع هذه البطاقة (محفوظة في البيانات)')} :{' '}
          {merged.map((m) => `${m.i} (${m.f ?? '?'}${m.c ? `, ${m.c}` : ''})`).join(' ; ')}
        </p>
      )}

      <SameDci med={med} index={index} onOpen={onOpen} />

      <section className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm" aria-labelledby="sources">
        <h2 id="sources" className="mb-2 text-sm font-semibold">
          {t('Sources', 'المصادر')}
        </h2>
        <ul className="space-y-2 text-mute">
          <li>
            <span className="text-ink">{t('Identification du produit :', 'تعريف المنتج:')}</span>{' '}
            {t('catalogue algérien fourni (classeur Excel, source de référence)', 'الدليل الجزائري المقدَّم (ملف Excel، المرجع الأساسي)')}
            {index.meta ? ` — ${index.meta.editionStatement}` : ''}
            {med.src === 'n' ? ` — ${t('ligne issue de l’ancienne nomenclature, absente du catalogue fourni', 'سطر من القائمة الوطنية القديمة وغير موجود في الدليل المقدَّم')}` : ''}.{' '}
            {t('Un enregistrement n’est pas une preuve de commercialisation actuelle.', 'التسجيل ليس دليلا على التسويق الحالي.')}
          </li>
          {entry ? (
            <li>
              <span className="text-ink">Informations cliniques :</span>{' '}
              {entry.sources.map((s) => (
                <span key={s.url}>
                  <a className="text-accent underline" href={s.url} target="_blank" rel="noreferrer noopener">
                    {s.label}
                  </a>{' '}
                  (consulté le {fmtDate(s.retrievedOn)})
                </span>
              ))}
              . Contenu de la Base de Données Publique des Médicaments (France), sous licence Etalab 2.0.
              <br />
              <span className="text-xs">
                {entry.preparedBy}. Le texte d’origine reste la référence ; en cas de doute, se reporter au lien ci-dessus.
                {entry.reviewedBy ? ` Relu par ${entry.reviewedBy}.` : ' Pas encore relu par un pharmacien.'}
              </span>
            </li>
          ) : (
            <li>
              <span className="text-ink">Rechercher une référence (liens de recherche, correspondance exacte non vérifiée) :</span>{' '}
              <a
                className="text-accent underline"
                href={`https://base-donnees-publique.medicaments.gouv.fr/index.php?page=1&choixRecherche=medicament&txtCaracteres=${dciQ}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                BDPM
              </a>
              {' · '}
              <a className="text-accent underline" href={`https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=${dailyQ}`} target="_blank" rel="noreferrer noopener">
                DailyMed
              </a>
              {' · '}
              <a className="text-accent underline" href="https://www.vidal.fr/" target="_blank" rel="noreferrer noopener">
                VIDAL
              </a>
              . Ces produits étrangers peuvent différer du produit algérien (dosage, forme, excipients).
            </li>
          )}
        </ul>
      </section>
    </article>
  );
}
