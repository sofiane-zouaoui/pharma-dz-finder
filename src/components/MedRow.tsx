import type { Med } from '../lib/types';

export const TYPE_LABEL: Record<string, string> = { GE: 'Générique', RE: 'Référence', BIO: 'Biologique' };

export function MedRow({
  med,
  active,
  id,
  onClick,
  extra,
  dense,
}: {
  med: Med;
  active?: boolean;
  id?: string;
  onClick?: () => void;
  extra?: React.ReactNode;
  dense?: boolean;
}) {
  return (
    <div
      id={id}
      role={onClick ? 'option' : undefined}
      aria-selected={onClick ? !!active : undefined}
      onClick={onClick}
      onMouseDown={(e) => onClick && e.preventDefault()}
      className={[
        'flex w-full items-start gap-3 text-left transition-colors',
        dense ? 'px-3 py-2' : 'px-4 py-3',
        onClick ? 'cursor-pointer' : '',
        active ? 'bg-accent/10' : onClick ? 'hover:bg-surface2' : '',
      ].join(' ')}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{med.b}</span>
          {med.g && <span className="text-accent">{med.g}</span>}
          {med.t && <span className="rounded-full border border-line px-1.5 text-[10px] text-mute">{TYPE_LABEL[med.t] ?? med.t}</span>}
          {med.h === 1 && !med.r && <span className="rounded-full border border-warn/40 px-1.5 text-[10px] text-warn">Hôpital</span>}
          {extra}
        </div>
        <div className="truncate text-sm text-mute">
          {med.f ?? 'forme non renseignée'} · {med.d}
        </div>
        <div className="truncate text-xs text-mute/80">
          {med.lab ?? 'laboratoire non renseigné'}
          {med.c ? ` · ${med.c}` : ''}
        </div>
      </div>
    </div>
  );
}
