import { useMemo, useState } from 'react';
import type { Index } from '../lib/data';
import type { Med } from '../lib/types';
import { sameDciGroups, type DciGroup } from '../lib/grouping';
import { MedRow } from './MedRow';
import { useLang, useT } from '../i18n';

const PAGE = 12;
const AR: Record<string, [string, string]> = {
  strict: ['نفس الجرعة · نفس الشكل · نفس الطريق · نفس التحرر', 'مطابقة على بيانات الدليل فقط: الاستبدال يؤكده الصيدلي.'],
  dosage: ['نفس الشكل والطريق — جرعة مختلفة أو غير مذكورة', 'غير قابلة للاستبدال دون التحقق من الجرعة.'],
  route: ['نفس الطريق — شكل أو تحرر مختلف', 'أشكال مختلفة (مثل التحرر المطوّل مقابل العادي): لا تُعتبر متكافئة.'],
  other: ['نفس المادة الفعالة — طريق إعطاء مختلف', 'طريق إعطاء مختلف.'],
};

function Group({ g, med, onOpen, defaultOpen }: { g: DciGroup; med: Med; onOpen: (id: string) => void; defaultOpen: boolean }) {
  const { lang } = useLang();
  const t = useT();
  const [shown, setShown] = useState(PAGE);
  const tone = g.level === 'strict' ? 'text-accent' : g.level === 'other' ? 'text-mute' : 'text-warn';
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className={`text-sm font-medium ${tone}`}>{lang === 'ar' ? (AR[g.level]?.[0] ?? g.title) : g.title}</div>
          <div className="text-xs text-mute">{lang === 'ar' ? (AR[g.level]?.[1] ?? g.note) : g.note}</div>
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
              extra={m.nb === med.nb ? <span className="rounded-full border border-accent/40 px-1.5 text-[10px] text-accent">{t('même marque', 'نفس العلامة')}</span> : null}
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
          {t('Afficher la suite', 'عرض المزيد')} ({g.meds.length - shown})
        </button>
      )}
    </details>
  );
}

export function SameDci({ med, index, onOpen }: { med: Med; index: Index; onOpen: (id: string) => void }) {
  const t = useT();
  const groups = useMemo(() => sameDciGroups(index, med), [index, med]);
  const total = groups.reduce((a, g) => a + g.meds.length, 0);
  return (
    <section className="space-y-3" aria-labelledby="same-dci">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="same-dci" className="text-lg font-semibold">
          {t('Autres médicaments avec la même DCI', 'أدوية أخرى بنفس المادة الفعالة (DCI)')}
        </h2>
        <span className="text-xs text-mute">{total} {t('produit(s) · catalogue uniquement', 'منتج · من الدليل فقط')}</span>
      </div>
      {groups.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-mute">
          {t('Aucun autre produit avec cette DCI dans le catalogue.', 'لا يوجد منتج آخر بهذه المادة الفعالة في الدليل.')}
        </p>
      ) : (
        <>
          <p className="text-xs text-mute">
            {t('DCI', 'DCI')} : <span className="text-ink" dir="ltr">{med.d}</span>. {t('Les produits ne sont pas présentés comme équivalents : dosage, forme, voie et libération sont comparés séparément (associations : toutes les substances). La substitution reste de la responsabilité du pharmacien.', 'لا تُعرض المنتجات على أنها متكافئة: تُقارَن الجرعة والشكل والطريق ونوع التحرر على حدة (وفي المركّبات كل المواد الفعالة). والاستبدال من مسؤولية الصيدلي.')}
          </p>
          {groups.map((g, i) => (
            <Group key={g.level} g={g} med={med} onOpen={onOpen} defaultOpen={i === 0} />
          ))}
        </>
      )}
    </section>
  );
}
