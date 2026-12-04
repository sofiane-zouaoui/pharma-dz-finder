export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#131819" stroke="#263033" />
      <g transform="rotate(-45 32 32)">
        <rect x="10" y="22" width="44" height="20" rx="10" fill="#e6ecec" />
        <path d="M32 22H20a10 10 0 0 0 0 20h12z" fill="#2dd4bf" />
      </g>
    </svg>
  );
}

export function Logo({ large = false, onClick }: { large?: boolean; onClick?: () => void }) {
  const inner = (
    <>
      <LogoMark size={large ? 56 : 32} />
      <span className={large ? 'text-3xl font-semibold tracking-tight' : 'text-lg font-semibold tracking-tight'}>
        PharmaDZ <span className="text-accent">Finder</span>
      </span>
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex items-center gap-3 rounded-lg" aria-label="Accueil PharmaDZ Finder">
      {inner}
    </button>
  ) : (
    <div className="flex items-center gap-3">{inner}</div>
  );
}
