"use client";

import { useRef } from "react";

function highlight(text: string) {
  const tokens = text.split(/("(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g);
  return tokens.map((token, i) => {
    const kind = token.startsWith('"') ? "string" : /^-?\d/.test(token) ? "number" : /^(true|false|null)$/.test(token) ? "literal" : "";
    return kind ? <span key={i} className={`syntax-${kind}`}>{token}</span> : token;
  });
}

export function DslEditor({ value, onChange, readOnly = false }: { value: string; onChange?: (v: string) => void; readOnly?: boolean }) {
  const preview = useRef<HTMLPreElement>(null);
  if (readOnly) return <pre className="code-block">{highlight(value)}</pre>;
  return <div className="code-editor">
    <pre aria-hidden="true" ref={preview}>{highlight(value)}{"\n"}</pre>
    <textarea aria-label="Strategy DSL JSON" spellCheck={false} value={value} onChange={e => onChange?.(e.target.value)}
      onScroll={e => { if (preview.current) { preview.current.scrollTop = e.currentTarget.scrollTop; preview.current.scrollLeft = e.currentTarget.scrollLeft; } }} />
  </div>;
}
