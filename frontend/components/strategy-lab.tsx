"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowLeft, ArrowRight, GitBranch, History, Plus, Search, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";
import { keys, useMe, useRepos } from "@/lib/queries";
import { strategySchema } from "@/lib/strategy-schema";
import type { Strategy } from "@/lib/types";
import { DslEditor } from "./dsl-editor";
import { StrategyBuilder, StrategySummary } from "./strategy-builder";
import { Dialog, Empty, ErrorNotice, formatDate, Loading, PageHeading } from "./ui";

export function StrategyLab() {
  const repos = useRepos();
  const [repository, setRepository] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const scope = repository ? [repository] : (repos.data || []).slice(0, 8).map(r => r.id);
  const queries = useQueries({ queries: scope.map(id => ({
    queryKey: ["strategy-page", id, offset],
    queryFn: ({ signal }: { signal: AbortSignal }) => api.strategyPage(id, offset, signal),
  })) });
  const rows = queries.flatMap(q => q.data || []).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const filtered = rows.filter(s => [s.name, s.description, s.symbol, s.timeframe, s.creator_username, repos.data?.find(r => r.id === s.repository_id)?.name]
    .some(v => v?.toLowerCase().includes(search.toLowerCase())));
  const pending = repos.isPending || queries.some(q => q.isPending);
  const error = repos.error || queries.find(q => q.isError)?.error;
  return <>
    <PageHeading eyebrow="RESEARCH WORKSPACE" title="Strategy Lab" description="Create, inspect and version your private trading rules."
      action={<Link className="button primary" href={`/strategies/new${repository ? `?repository=${repository}` : ""}`}><Plus size={17} /> New strategy</Link>} />
    <p className="scope-note">AI assistance is planned and has no connected service. Use the visual builder or DSL editor to define rules today.</p>
    <div className="lab-toolbar">
      <label className="search"><Search size={17} /><input aria-label="Search loaded strategies" placeholder="Search name, market or creator" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label className="field inline-field">Repository<select value={repository} onChange={e => { setRepository(e.target.value); setOffset(0); }}>
        <option value="">Recent repositories</option>{(repos.data || []).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    </div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">PRIVATE STRATEGIES</div><h2>Strategy library</h2></div></div>
      {pending ? <Loading label="Loading strategies" /> : error ? <ErrorNotice error={error} retry={() => { void repos.refetch(); queries.forEach(q => void q.refetch()); }} /> :
        !filtered.length ? <Empty icon={<GitBranch size={23} />} title={search ? "No matching strategies" : "No strategies yet"}
          action={!search && <Link className="button secondary" href={`/strategies/new${repository ? `?repository=${repository}` : ""}`}>Create strategy <ArrowRight size={15} /></Link>}>
          {search ? "Try another search or repository." : "Start with a guided strategy and publish its first version."}</Empty> :
        <div className="strategy-list">{filtered.map(s => <Link href={`/strategies/${s.id}`} key={s.id} className="strategy-row">
          <span className="row-icon"><GitBranch size={19} /></span><div className="row-main"><strong>{s.name}</strong>
            <small>{repos.data?.find(r => r.id === s.repository_id)?.name || "Repository"} · {s.creator_username || "Unknown creator"}</small>
            {s.description && <p>{s.description}</p>}</div>
          <div className="strategy-tags"><span className="pill">{s.symbol || s.execution_type}</span>{s.timeframe && <span className="pill">{s.timeframe}</span>}
            <small>v{s.current_version ?? "—"} · {formatDate(s.updated_at)}</small></div><ArrowRight size={16} />
        </Link>)}</div>}
    </section>
    <div className="pagination"><span>Page {offset / 100 + 1} · Search filters this page.</span>
      <button className="button secondary small" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous</button>
      <button className="button secondary small" disabled={!queries.some(q => q.data?.length === 100)} onClick={() => setOffset(offset + 100)}>Next</button></div>
    <p className="scope-note">Recent view covers the eight most recently updated repositories. Choose a repository to browse its full library. Repository choices include the first 100 accessible repositories.</p>
  </>;
}

function Author({ id }: { id: string | null }) {
  const profile = useQuery({ queryKey: ["public-profile", id], queryFn: ({ signal }) => api.publicProfile(id!, signal), enabled: !!id });
  return <>{profile.data?.username || (id ? `User ${id.slice(0, 8)}` : "Unknown author")}</>;
}

function useAccess(strategy?: Strategy) {
  const me = useMe();
  const members = useQuery({ queryKey: keys.members(strategy?.repository_id || ""), queryFn: ({ signal }) => api.members(strategy!.repository_id, signal), enabled: !!strategy });
  const role = members.data?.find(m => m.user_id === me.data?.id)?.role;
  return { role, pending: me.isPending || (!!strategy && members.isPending), error: members.error };
}

export function StrategyDetail({ id }: { id: string }) {
  const client = useQueryClient();
  const router = useRouter();
  const strategy = useQuery({ queryKey: ["strategy", id], queryFn: ({ signal }) => api.strategy(id, signal) });
  const access = useAccess(strategy.data);
  const repo = useQuery({ queryKey: keys.repo(strategy.data?.repository_id || ""), queryFn: ({ signal }) => api.repository(strategy.data!.repository_id, signal), enabled: !!strategy.data });
  const [offset, setOffset] = useState(0);
  const versions = useQuery({ queryKey: ["versions", id, offset], queryFn: ({ signal }) => api.versions(id, offset, signal), enabled: !!strategy.data });
  const [selected, setSelected] = useState<string | null>(null);
  const selectedId = selected || strategy.data?.current_version_id;
  const version = useQuery({ queryKey: ["version", selectedId], queryFn: ({ signal }) => api.version(selectedId!, signal), enabled: !!selectedId });
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [comparison, setComparison] = useState<{ left: string; right: string } | null>(null);
  const diff = useQuery({ queryKey: ["version-diff", id, comparison], queryFn: ({ signal }) => api.compareVersions(id, comparison!.left, comparison!.right, signal), enabled: !!comparison });
  const [dialog, setDialog] = useState<"metadata" | "archive" | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const canEdit = access.role === "OWNER" || access.role === "COLLABORATOR";
  async function perform() {
    if (busy) return;
    if (dialog === "metadata" && (!name.trim() || name.trim().length > 120 || description.length > 2000)) {
      setError(new Error("Enter a name of up to 120 characters and a description of up to 2,000 characters.")); return;
    }
    setBusy(true); setError(null);
    try {
      if (dialog === "archive") {
        await api.archiveStrategy(id);
        await client.invalidateQueries({ queryKey: ["strategy-page"] });
        void client.invalidateQueries({ queryKey: ["strategies"] });
        router.replace("/strategies"); return;
      }
      const updated = await api.updateStrategy(id, name.trim(), description.trim());
      client.setQueryData(["strategy", id], updated);
      void client.invalidateQueries({ queryKey: ["strategy-page"] });
      void client.invalidateQueries({ queryKey: keys.strategies(updated.repository_id) });
      setDialog(null); setNotice("Strategy details saved.");
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  if (strategy.isPending) return <Loading label="Loading strategy" />;
  if (strategy.isError) return <ErrorNotice error={strategy.error} retry={() => void strategy.refetch()} />;
  const s = strategy.data;
  const validSpec = version.data && strategySchema.safeParse(version.data.spec);
  return <>
    <Link className="back-link" href="/strategies"><ArrowLeft size={15} /> Strategy Lab</Link>
    <PageHeading eyebrow="STRATEGY DETAIL" title={s.name} description={s.description || "No description provided."}
      action={<div className="action-group">{canEdit && <><button className="button secondary" onClick={() => { setName(s.name); setDescription(s.description); setError(null); setDialog("metadata"); }}>Edit details</button>
        {s.execution_type === "DSL" && <Link className="button primary" href={`/strategies/${id}/edit`}>New version</Link>}</>}
        {access.role === "OWNER" && <button className="icon-button" aria-label="Archive strategy" onClick={() => { setError(null); setDialog("archive"); }}><Archive size={17} /></button>}</div>} />
    {notice && <div className="notice success" role="status">{notice}</div>}
    {access.error ? <ErrorNotice error={access.error} /> : null}
    <div className="detail-meta"><Link className="pill" href={`/repositories/${s.repository_id}`}>{repo.data?.name || "Repository"}</Link>
      <span className="pill">Current v{s.current_version ?? "—"}</span><span>Created by <Author id={s.creator_id} /></span><span>Updated {formatDate(s.updated_at)}</span></div>
    <div className="lab-detail-grid">
      <section className="panel"><div className="panel-heading"><div><div className="eyebrow">CONFIGURATION</div><h2>{selected ? "Historical snapshot" : "Current strategy"}</h2></div>
        {selected && <button className="button secondary small" onClick={() => setSelected(null)}>Current version</button>}</div>
        <div className="lab-body">
          {version.isPending ? <Loading label="Loading version" /> : version.isError ? <ErrorNotice error={version.error} retry={() => void version.refetch()} /> :
            version.data && <><p className="muted">Version {version.data.number} · {formatDate(version.data.created_at)} · <Author id={version.data.author_id} /></p>
              {s.execution_type === "PYTHON" ? <><div className="notice"><ShieldAlert size={17} /> Python execution is unavailable.</div>
                <DslEditor readOnly value={version.data.source || "Source unavailable"} /></> :
                validSpec && validSpec.success ? <><StrategySummary spec={validSpec.data} /><details className="dsl-details"><summary>View DSL JSON</summary>
                  <DslEditor readOnly value={JSON.stringify(validSpec.data, null, 2)} /></details></> :
                  <><div className="notice">This snapshot uses an unsupported configuration. Its original JSON is preserved.</div>
                    <DslEditor readOnly value={JSON.stringify(version.data.spec, null, 2)} /></>}
            </>}
          {s.execution_type === "DSL" && s.current_version_id && <div className="lab-actions">
            <Link className="button secondary" href={`/backtests?version=${s.current_version_id}`}>Backtest workspace <ArrowRight size={15} /></Link></div>}
        </div>
      </section>
      <section className="panel"><div className="panel-heading"><div><div className="eyebrow">IMMUTABLE HISTORY</div><h2>Versions</h2></div><History size={18} /></div>
        {versions.isPending ? <Loading label="Loading versions" /> : versions.isError ? <ErrorNotice error={versions.error} retry={() => void versions.refetch()} /> :
          !versions.data.length ? <div className="compact-empty">No versions available.</div> :
          <div className="list">{versions.data.map(v => <button className="list-row version-row" key={v.id} onClick={() => setSelected(v.id)}>
            <span className="row-main"><strong>Version {v.number} {v.id === s.current_version_id && <span className="pill">Current</span>}</strong>
              <small>{formatDate(v.created_at)} · <Author id={v.author_id} /></small>{v.notes && <small>{v.notes}</small>}</span><ArrowRight size={15} /></button>)}</div>}
        <div className="pagination padded"><button className="button secondary small" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous</button>
          <button className="button secondary small" disabled={versions.data?.length !== 100} onClick={() => setOffset(offset + 100)}>Next</button></div>
      </section>
    </div>
    <section className="panel recent-strategies"><div className="panel-heading"><div><div className="eyebrow">CHANGE REVIEW</div><h2>Compare versions</h2></div></div>
      <div className="lab-body"><p className="muted">Choose two snapshots from the current history page. The backend returns a unified diff.</p>
        <div className="field-grid">{(["Left", "Right"] as const).map((label) => <label className="field" key={label}>{label} version
          <select value={label === "Left" ? left : right} onChange={e => { (label === "Left" ? setLeft : setRight)(e.target.value); setComparison(null); }}>
            <option value="">Select version</option>{(versions.data || []).map(v => <option key={v.id} value={v.id}>Version {v.number}</option>)}</select></label>)}</div>
        <button className="button secondary" disabled={!left || !right || left === right} onClick={() => setComparison({ left, right })}>Compare</button>
        {comparison && (diff.isPending ? <Loading label="Comparing" /> : diff.isError ? <ErrorNotice error={diff.error} retry={() => void diff.refetch()} /> :
          <pre className="code-block">{diff.data.diff.length ? diff.data.diff.map((line, i) => <span className={line.startsWith("+") ? "diff-add" : line.startsWith("-") ? "diff-remove" : ""} key={i}>{line}{"\n"}</span>) : "No differences."}</pre>)}
      </div>
    </section>
    {dialog && <Dialog title={dialog === "archive" ? "Archive strategy?" : "Edit strategy details"} close={() => { if (!busy) setDialog(null); }}
      description={dialog === "archive" ? "Archived strategies become inaccessible through the workspace. This action cannot be undone here." : "Metadata changes do not alter published versions."}>
      {error ? <ErrorNotice error={error} /> : null}
      {dialog === "metadata" && <div className="form-stack"><label className="field">Name<input maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
        <label className="field">Description<textarea maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} /></label></div>}
      <div className="dialog-actions"><button className="button secondary" disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
        <button className={`button ${dialog === "archive" ? "danger" : "primary"}`} disabled={busy} onClick={() => void perform()}>{busy ? "Working…" : dialog === "archive" ? "Archive" : "Save details"}</button></div>
    </Dialog>}
  </>;
}

export function EditStrategy({ id }: { id: string }) {
  const strategy = useQuery({ queryKey: ["strategy", id], queryFn: ({ signal }) => api.strategy(id, signal) });
  const access = useAccess(strategy.data);
  const current = strategy.data?.current_version_id;
  const version = useQuery({ queryKey: ["version", current], queryFn: ({ signal }) => api.version(current!, signal), enabled: !!current });
  if (strategy.isPending || access.pending || (current && version.isPending)) return <Loading label="Loading editor" />;
  if (strategy.isError || version.isError || access.error) return <ErrorNotice error={strategy.error || version.error || access.error} />;
  if (!strategy.data || !version.data || !["OWNER", "COLLABORATOR"].includes(access.role || "") || strategy.data.execution_type !== "DSL")
    return <div className="notice error" role="alert">This strategy cannot be edited with your current access or execution type.</div>;
  return <StrategyBuilder key={version.data.id} strategy={strategy.data} version={version.data} />;
}
