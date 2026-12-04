import type { Index } from '../lib/data';
import type { Med } from '../lib/types';
import { matchClinical, type ClinicalEntry, type ClinicalStore, type ClinicalText } from '../lib/clinical';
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
];

function ClinicalCards({ entry }: { entry: ClinicalEntry }) {
  const r = entry.reference;
  return (
    <section className="space-y-3" aria-label="Informations cliniques">
      <div className="rounded-2xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <Chip tone="accent">{entry.level === 'exact' ? 'Produit exact' : 'Référence compatible'}</Chip>
          <span className="text-xs text-mute">Document du {fmtDate(r.documentDate)}</span>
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
        {r.note && <p className="mt-1 text-xs text-warn">{r.note}</p>}
      </div>

      {SECTIONS.map((s) => (
        <div key={s.key} className="rounded-2xl border border-line bg-surface px-4 py-3">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h3 className={`text-sm font-semibold ${s.tone === 'warn' ? 'text-warn' : ''}`}>{s.fr}</h3>
            <span className="ar text-sm text-mute">{s.ar}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
            <div lang="fr">
              <Body value={entry.fr[s.key]} none={NONE_FR} />
            </div>
            <div lang="ar" dir="rtl" className="border-t border-line pt-3 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
              <BodyAr value={entry.ar[s.key]} />
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}

function Unverified({ med }: { med: Med }) {
  return (
    <div className="rounded-2xl border border-warn/30 bg-warn/5 px-4 py-4">
      <div className="mb-1 text-sm font-semibold text-warn">Informations cliniques non vérifiées pour cette formulation exacte</div>
      <p className="text-sm text-mute">
        Aucune référence officielle compatible (même substance, dosage, forme, voie et libération) n’a été rattachée à{' '}
        <span className="text-ink">
          {med.b} {med.g}
        </span>{' '}
        ({med.f ?? 'forme ?'}). La nomenclature algérienne ne contient ni indication, ni posologie, ni précaution : rien n’a été déduit ni généré.
      </p>
      <p className="ar mt-2 text-sm text-mute">
        لا يوجد مرجع رسمي مطابق (نفس المادة والجرعة والشكل والطريق والتحرر) لهذه التركيبة، لذلك لا تُعرض معلومات سريرية.
      </p>
    </div>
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
  const entry = matchClinical(clinical, med);
  const dciQ = encodeURIComponent(med.d.split('/')[0].trim());
  const dailyQ = encodeURIComponent(med.d.split('/')[0].split(' ')[0].toLowerCase());
  return (
    <article className="fade-in space-y-6" aria-label={`Fiche ${med.b}`}>
      <header className="rounded-3xl border border-line bg-surface p-5">
        <div className="flex gap-4">
          <ProductImage med={med} />
          <div className="min-w-0 flex-1">
            <h1 className={embedded ? 'text-xl font-semibold' : 'text-2xl font-semibold'}>{med.b}</h1>
            <p className="mt-0.5 text-accent">{med.g ?? 'Dosage non renseigné'}</p>
            <p className="text-sm">{med.f ?? 'Forme non renseignée'}</p>
            <p className="mt-1 text-sm text-mute">
              DCI : <span className="text-ink">{med.d}</span>
            </p>
            <p className="text-sm text-mute">
              {med.lab ?? 'Laboratoire non renseigné'}
              {med.co ? ` (${med.co})` : ''}
            </p>
            {med.c && (
              <p className="text-sm text-mute">
                Conditionnement : <span className="text-ink">{med.c}</span>
              </p>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {med.t && <Chip tone="accent">{TYPE_LABEL[med.t] ?? med.t}</Chip>}
          {med.o && <Chip>{ORIGIN[med.o] ?? med.o}</Chip>}
          {med.l && <Chip tone="warn">{med.l}</Chip>}
          {!med.r && <Chip tone="warn">Circuit hospitalier — pas d’usage officine indiqué</Chip>}
          {med.r === 1 && med.h === 1 && <Chip>Officine + hôpital</Chip>}
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1 text-xs text-mute sm:grid-cols-2">
          {med.rn && (
            <div className="flex justify-between gap-2">
              <dt>N° d’enregistrement</dt>
              <dd className="text-ink">{med.rn}</dd>
            </div>
          )}
          {med.rd && (
            <div className="flex justify-between gap-2">
              <dt>Enregistrement (dernière date)</dt>
              <dd className="text-ink">{fmtDate(med.rd)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <dt>Voie (déduite de la forme)</dt>
            <dd className="text-ink">{ROUTE_LABEL[med.route]}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Libération (déduite)</dt>
            <dd className="text-ink">{releaseLabel(med.release)}</dd>
          </div>
          {med.ob && (
            <div className="col-span-full flex justify-between gap-2">
              <dt>Observation</dt>
              <dd className="text-right text-ink">{med.ob}</dd>
            </div>
          )}
        </dl>
      </header>

      {entry ? <ClinicalCards entry={entry} /> : <Unverified med={med} />}

      <SameDci med={med} index={index} onOpen={onOpen} />

      <section className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm" aria-labelledby="sources">
        <h2 id="sources" className="mb-2 text-sm font-semibold">
          Sources
        </h2>
        <ul className="space-y-2 text-mute">
          <li>
            <span className="text-ink">Identification du produit :</span> Nomenclature Nationale des Produits Pharmaceutiques à usage de la médecine humaine
            (Algérie) —{' '}
            <a className="text-accent underline" href="https://allaouayoucef.github.io/dz-pharma-nomenclature/" target="_blank" rel="noreferrer noopener">
              jeu de données
            </a>
            {index.meta ? ` — ${index.meta.editionStatement}` : ''}. Inscription ≠ disponibilité en officine.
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
