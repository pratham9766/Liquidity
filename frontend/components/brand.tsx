export function Brand({ compact = false }: { compact?: boolean }) {
  return <span className="brand">
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 36 36" fill="none"><path d="M9 9v17h18M15 9v12h12M21 9v6h6" stroke="currentColor" strokeWidth="3.1" strokeLinecap="square" strokeLinejoin="round" /></svg>
    </span>
    {!compact && <span>Liquidity<span className="brand-dot">.</span></span>}
  </span>;
}
