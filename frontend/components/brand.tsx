import Image from "next/image";

export function Brand({ compact = false }: { compact?: boolean }) {
  return <span className="brand">
    <Image className="brand-mark" src="/liquidity-mark.png" alt="" width={370} height={410} priority />
    {!compact && <span>Liquidity<span className="brand-dot">.</span></span>}
  </span>;
}
