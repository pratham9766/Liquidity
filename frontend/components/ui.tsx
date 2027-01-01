"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AlertCircle, LoaderCircle, X } from "lucide-react";
import { ApiError } from "@/lib/api";

export function ErrorNotice({ error, retry }: { error: unknown; retry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return <div className="notice error" role="alert"><AlertCircle size={17} /><span>{message}
    {error instanceof ApiError && error.fields.length > 0 && <ul>{error.fields.map((f, i) => <li key={i}>{f.field} · {f.message}</li>)}</ul>}</span>
    {retry && !(error instanceof ApiError && error.status === 401) && <button className="text-button" onClick={retry}>Retry</button>}
  </div>;
}
export function Loading({ label = "Loading workspace" }: { label?: string }) {
  return <div className="loading" role="status"><LoaderCircle size={18} className="spin" />{label}…</div>;
}
export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="empty"><span className="empty-icon">{icon}</span><strong>{title}</strong><p>{children}</p>{action}</div>;
}
export function Dialog({ title, description, close, children }: {
  title: string; description?: string; close: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} className="dialog" onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="dialog-inner"><div className="dialog-heading"><h2>{title}</h2>
      <button className="icon-button" aria-label="Close dialog" onClick={close}><X size={18} /></button></div>
      {description && <p className="muted">{description}</p>}{children}</div>
  </dialog>;
}
export function PageHeading({ eyebrow, title, description, action }: {
  eyebrow: string; title: string; description: string; action?: ReactNode;
}) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>
    <p>{description}</p></div>{action}</div>;
}
export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}
export function Status({ value }: { value: string }) {
  return <span className={`status status-${value.toLowerCase()}`}><i />{value.toLowerCase()}</span>;
}
