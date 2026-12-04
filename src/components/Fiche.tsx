import type { Index } from '../lib/data';
import type { Med } from '../lib/types';
import { matchClinical, type ClinicalStore } from '../lib/clinical';
import { ROUTE_LABEL, releaseLabel } from '../lib/forms';
import { FormIcon } from './FormIcon';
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

function Section({ fr, ar, children }: { fr: string; ar: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{fr}</h3>
        <span className="ar text-sm text-mute">{ar}</span>
      </div>
      {children}
    </div>
  );
}

const NOT_ESTABLISHED = (
  <p className="text-sm text-mute">
    Aucun élément précis établi dans la référence disponible. <span className="ar block">لا توجد معلومة محددة في المرجع المتاح.</span>
  </p>
);

function Clinical({ med, clinical }: { med: Med; clinical: ClinicalStore | null }) {
  const e = matchClinical(clinical, med);
  if (!e) {
    return (
      <div className="rounded-2xl border border-warn/30 bg-warn/5 px-4 py-4">
        <div className="mb-1 text-sm font-semibold text-warn">Informations cliniques non vérifiées pour cette formulation exacte</div>
        <p className="text-sm text-mute">
          La nomenclature algérienne ne contient ni indication, ni posologie, ni horaire de prise, ni rapport aux repas, ni précaution. Aucune de ces
          informations n’a été déduite ou générée pour <span className="text-ink">{med.b} {med.g}</span> ({med.f ?? 'forme ?'}). Elles s’afficheront ici
          uniquement après vérification dans une référence (RCP/notice) correspondant à la DCI, au dosage, à la forme, à la voie et à la libération exacts.
        </p>
        <p className="ar mt-2 text-sm text-mute">
          المعلومات السريرية (الاستطباب، وقت التناول، العلاقة بالوجبات، طريقة الاستعمال، التحذيرات) غير متوفرة لهذه التركيبة بعد التحقق من مرجع موثوق.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <Section fr="Type de médicament" ar="نوع الدواء">
        {e.typeFr || e.typeAr ? (
          <p className="text-sm">
            {e.typeFr} {e.typeFr && e.typeAr && '—'} <span className="ar">{e.typeAr}</span>
          </p>
        ) : (
          NOT_ESTABLISHED
        )}
      </Section>
      <Section fr="À quoi sert ?" ar="ما فائدته؟">
        {e.indicationsAr ? <p className="ar">{e.indicationsAr}</p> : NOT_ESTABLISHED}
      </Section>
      <Section fr="Quand le prendre ?" ar="متى يؤخذ؟">
        {e.timingAr ? <p className="ar">{e.timingAr}</p> : NOT_ESTABLISHED}
      </Section>
      <Section fr="Par rapport aux repas ?" ar="العلاقة بالوجبات؟">
        {e.mealsAr ? <p className="ar">{e.mealsAr}</p> : NOT_ESTABLISHED}
      </Section>
      <Section fr="Comment le prendre ?" ar="كيف يؤخذ؟">
        {e.howAr ? <p className="ar">{e.howAr}</p> : NOT_ESTABLISHED}
      </Section>
      <Section fr="Précautions" ar="تحذيرات">
        {e.precautionsAr?.length ? (
          <ul className="ar list-disc space-y-1 pr-5">
            {e.precautionsAr.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        ) : (
          NOT_ESTABLISHED
        )}
      </Section>
      <p className="text-xs text-mute">
        Vérifié par {e.verifiedBy} le {fmtDate(e.verifiedOn)}.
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
  const q = encodeURIComponent(med.d.split('/')[0].split(' ')[0].toLowerCase());
  const bdpmName = encodeURIComponent(med.d.split('/')[0].trim());
  return (
    <article className="fade-in space-y-6" aria-label={`Fiche ${med.b}`}>
      <header className="rounded-3xl border border-line bg-surface p-5">
        <div className="flex gap-4">
          <FormIcon med={med} />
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

      <Clinical med={med} clinical={clinical} />

      <SameDci med={med} index={index} onOpen={onOpen} />

      <section className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm" aria-labelledby="sources">
        <h2 id="sources" className="mb-2 text-sm font-semibold">
          Sources
        </h2>
        <ul className="space-y-1.5 text-mute">
          <li>
            <span className="text-ink">Identification du produit :</span> Nomenclature Nationale des Produits Pharmaceutiques à usage de la médecine humaine
            (Ministère de l’Industrie Pharmaceutique, Algérie) —{' '}
            <a className="text-accent underline" href="https://allaouayoucef.github.io/dz-pharma-nomenclature/" target="_blank" rel="noreferrer noopener">
              jeu de données
            </a>
            {index.meta ? ` — ${index.meta.editionStatement}` : ''}. Inscription ≠ disponibilité en officine.
          </li>
          {entry ? (
            entry.sources.map((s) => (
              <li key={s.url}>
                <span className="text-ink">{s.docType} :</span>{' '}
                <a className="text-accent underline" href={s.url} target="_blank" rel="noreferrer noopener">
                  {s.label}
                </a>{' '}
                (consulté le {fmtDate(s.retrievedOn)})
              </li>
            ))
          ) : (
            <li>
              <span className="text-ink">Références à consulter (liens de recherche, correspondance exacte non vérifiée) :</span>{' '}
              <a
                className="text-accent underline"
                href={`https://base-donnees-publique.medicaments.gouv.fr/index.php?page=1&choixRecherche=medicament&txtCaracteres=${bdpmName}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                BDPM
              </a>
              {' · '}
              <a className="text-accent underline" href={`https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=${q}`} target="_blank" rel="noreferrer noopener">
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
