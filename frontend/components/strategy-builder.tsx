"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Code2, ListFilter, Save, ShieldCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { keys, useRepos } from "@/lib/queries";
import { conditionLabel, defaultSpec, strategySchema, symbols, timeframes, type StrategySpec } from "@/lib/strategy-schema";
import type { Strategy, StrategyVersion } from "@/lib/types";
import { ConditionsEditor } from "./strategy-fields";
import { DslEditor } from "./dsl-editor";
import { ErrorNotice, Loading, PageHeading } from "./ui";

const steps = ["Basics", "Market", "Entry", "Exit", "Risk", "Review"];
const stepFields = ["", "symbol", "entry", "exit", "risk", ""];
function issuesFor(spec: unknown, field?: string): string[] {
  const parsed = strategySchema.safeParse(spec);
  if (parsed.success) return [];
  return parsed.error.issues.filter(issue => !field || String(issue.path[0]) === field ||
    (field === "symbol" && ["timeframe", "side"].includes(String(issue.path[0]))))
    .map(issue => `${issue.path.join(".") || "Strategy"}: ${issue.message}`);
}
function parseJson(raw: string): StrategySpec {
  const value: unknown = JSON.parse(raw);
  const parsed = strategySchema.safeParse(value);
  if (!parsed.success) throw new Error(issuesFor(value).join("\n"));
  return parsed.data;
}

export function StrategyBuilder({ repository, strategy, version }: { repository?: string; strategy?: Strategy; version?: StrategyVersion }) {
  const router = useRouter();
  const client = useQueryClient();
  const repos = useRepos();
  const [repoId, setRepoId] = useState(strategy?.repository_id || repository || "");
  const members = useQuery({ queryKey: keys.members(repoId), queryFn: ({ signal }) => api.members(repoId, signal), enabled: !!repoId });
  const me = useQuery({ queryKey: keys.me, queryFn: ({ signal }) => api.me(signal) });
  const role = members.data?.find(m => m.user_id === me.data?.id)?.role;
  const canEdit = role === "OWNER" || role === "COLLABORATOR";
  const [name, setName] = useState(strategy?.name || "");
  const [description, setDescription] = useState(strategy?.description || "");
  const [spec, setSpec] = useState<StrategySpec>(version?.spec || defaultSpec());
  const [raw, setRaw] = useState(JSON.stringify(version?.spec || defaultSpec(), null, 2));
  const [mode, setMode] = useState<"visual" | "json">(version && !strategySchema.safeParse(version.spec).success ? "json" : "visual");
  const [step, setStep] = useState(0);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function changeSpec(next: StrategySpec) {
    setSpec(next); setRaw(JSON.stringify(next, null, 2)); setDirty(true); setMessage(""); setError(null);
  }
  function switchMode(next: "visual" | "json") {
    if (next === mode) return;
    setError(null); setMessage("");
    if (next === "visual") {
      try { setSpec(parseJson(raw)); }
      catch (err) { setError(new Error(`Cannot switch to visual mode. Your JSON is preserved. ${err instanceof Error ? err.message : ""}`)); return; }
    } else setRaw(JSON.stringify(spec, null, 2));
    setMode(next);
  }
  function next() {
    setError(null); setMessage("");
    if (step === 0 && (!repoId || !name.trim() || name.trim().length > 120 || description.length > 2000)) {
      setError(new Error("Choose a repository and enter a strategy name of up to 120 characters.")); return;
    }
    if (step === 0 && !canEdit) { setError(new Error("A repository owner or collaborator is required to publish.")); return; }
    if (step > 0 && step < 5) {
      const issues = issuesFor(spec, stepFields[step]);
      if (issues.length) { setError(new Error(issues.join("\n"))); return; }
    }
    setStep(Math.min(5, step + 1));
  }
  async function validate(save = false) {
    if (submitting.current) return;
    setError(null); setMessage("");
    let checked: StrategySpec;
    try { checked = mode === "json" ? parseJson(raw) : strategySchema.parse(spec); }
    catch (err) { setError(err); return; }
    if (!repoId || !canEdit || !name.trim()) { setError(new Error("Choose an editable repository and enter a name first.")); return; }
    submitting.current = true; setBusy(true);
    try {
      const validated = await api.validateStrategy(repoId, checked);
      if (!save) {
        setMessage("The backend validated this configuration. Nothing has been saved yet."); return;
      }
      if (strategy) {
        const latest = await api.strategy(strategy.id);
        if (latest.current_version_id !== version?.id) throw new Error("A newer version was published. Open the latest version before publishing.");
        if (!version) throw new Error("The base version is unavailable.");
        await api.createVersion(strategy.id, validated.spec, notes.trim(), version.id);
        void client.invalidateQueries({ queryKey: keys.strategies(repoId) });
        void client.invalidateQueries({ queryKey: ["strategy-page"] });
        void client.invalidateQueries({ queryKey: ["strategy", strategy.id] });
        void client.invalidateQueries({ queryKey: ["versions", strategy.id] });
        setDirty(false); router.push(`/strategies/${strategy.id}`);
      } else {
        const created = await api.createStrategy(repoId, { name: name.trim(), description: description.trim(), execution_type: "DSL", spec: validated.spec });
        void client.invalidateQueries({ queryKey: keys.strategies(repoId) });
        void client.invalidateQueries({ queryKey: ["strategy-page"] });
        setDirty(false); router.push(`/strategies/${created.id}`);
      }
    } catch (err) { setError(err); } finally { submitting.current = false; setBusy(false); }
  }
  function reviewJson() {
    try { setSpec(parseJson(raw)); setMode("visual"); setStep(5); setError(null); }
    catch (err) { setError(err); }
  }
  function formatJson() {
    try {
      const parsed: unknown = JSON.parse(raw);
      setRaw(JSON.stringify(parsed, null, 2)); setError(null); setMessage("JSON formatted.");
    } catch (err) { setError(err); }
  }
  const selectedRepo = repos.data?.find(r => r.id === repoId);
  return <>
    <Link className="back-link" href={strategy ? `/strategies/${strategy.id}` : "/strategies"}><ArrowLeft size={15} /> Back to {strategy ? "strategy" : "Strategy Lab"}</Link>
    <PageHeading eyebrow="STRATEGY LAB" title={strategy ? "Publish a new version" : "Create a strategy"}
      description={strategy ? `Editing a working copy of version ${version?.number}. Published versions remain unchanged.` : "Define the rules and risk settings for a reproducible strategy."} />
    <div className="lab-layout">
      <aside className="lab-steps" aria-label="Builder steps">{steps.map((label, index) => <button type="button" key={label}
        className={`step-link ${step === index ? "selected" : ""}`} disabled={index > step || mode === "json"}
        onClick={() => { setStep(index); setError(null); setMessage(""); }}>
        <span>{index < step ? <Check size={14} /> : index + 1}</span>{label}</button>)}</aside>
      <section className="panel lab-panel">
        <div className="lab-panel-head"><div><div className="eyebrow">{mode === "json" ? "ADVANCED MODE" : `STEP ${step + 1} OF 6`}</div>
          <h2>{mode === "json" ? "Strategy JSON" : steps[step]}</h2></div>
          {step >= 2 && <div className="mode-switch"><button className={mode === "visual" ? "selected" : ""} onClick={() => switchMode("visual")}><ListFilter size={15} /> Visual</button>
            <button className={mode === "json" ? "selected" : ""} onClick={() => switchMode("json")}><Code2 size={15} /> JSON</button></div>}</div>
        <div className="lab-body">
          {error ? <div className="lab-error"><ErrorNotice error={error} />{error instanceof ApiError && error.fields.length > 0 &&
            <ul>{error.fields.map((f, i) => <li key={i}>{f.field}: {f.message}</li>)}</ul>}</div> : null}
          {message && <div className="notice success" role="status"><ShieldCheck size={16} />{message}</div>}
          {mode === "json" ? <>
            <p className="muted">Edit the same DSL used by the visual builder. Unsupported fields and expressions are rejected. Invalid JSON stays here until corrected.</p>
            <DslEditor value={raw} onChange={v => { setRaw(v); setDirty(true); setMessage(""); setError(null); }} />
            <div className="lab-actions"><button className="button secondary" onClick={formatJson}>Format JSON</button>
              <button className="button secondary" disabled={busy || !canEdit} onClick={() => void validate()}>Validate with backend</button>
              <button className="button primary" onClick={reviewJson}>Review strategy <ArrowRight size={16} /></button></div>
          </> : <>
            {step === 0 && <div className="form-stack">
              <p className="muted">Choose where the strategy lives and give it a recognizable name.</p>
              <label className="field">Repository<select value={repoId} disabled={!!strategy} onChange={e => { setRepoId(e.target.value); setDirty(true); }}>
                <option value="">Select a private repository</option>
                {repoId && !selectedRepo && <option value={repoId}>Repository {repoId.slice(0, 8)}</option>}
                {(repos.data || []).map(r => <option value={r.id} key={r.id}>{r.name}</option>)}</select></label>
              {repos.isError && <ErrorNotice error={repos.error} retry={() => void repos.refetch()} />}
              {!repos.isPending && !repos.isError && !repos.data?.length && <p className="muted">Create a <Link className="text-link" href="/repositories">repository</Link> first.</p>}
              {repoId && (members.isPending ? <Loading label="Checking access" /> : members.isError ? <ErrorNotice error={members.error} retry={() => void members.refetch()} /> :
                !canEdit && <div className="notice">Your role can view this repository. Publishing requires collaborator or owner access.</div>)}
              <label className="field">Strategy name<input value={name} readOnly={!!strategy} maxLength={120} placeholder="e.g. EURUSD trend crossover"
                onChange={e => { setName(e.target.value); setDirty(true); }} /></label>
              <label className="field">Description<textarea rows={3} maxLength={2000} value={description} readOnly={!!strategy}
                placeholder="What market behavior does this strategy look for?" onChange={e => { setDescription(e.target.value); setDirty(true); }} /></label>
            </div>}
            {step === 1 && <div className="form-stack"><p className="muted">Select the market and the direction of positions this strategy may open.</p>
              <div className="field-grid"><label className="field">Instrument<select value={spec.symbol} onChange={e => changeSpec({ ...spec, symbol: e.target.value as StrategySpec["symbol"] })}>
                {symbols.map(s => <option key={s}>{s}</option>)}</select></label>
                <label className="field">Timeframe<select value={spec.timeframe} onChange={e => changeSpec({ ...spec, timeframe: e.target.value as StrategySpec["timeframe"] })}>
                  {timeframes.map(t => <option key={t}>{t}</option>)}</select></label></div>
              <label className="field">Trading direction<select value={spec.side} onChange={e => changeSpec({ ...spec, side: e.target.value as StrategySpec["side"] })}>
                <option value="long">Long · buy first</option><option value="short">Short · sell first</option></select></label></div>}
            {step === 2 && <ConditionsEditor values={spec.entry} change={entry => changeSpec({ ...spec, entry })} />}
            {step === 3 && <><p className="muted">Optional signal exits close at the next candle open. Stops and targets also remain active.</p>
              <ConditionsEditor exit values={spec.exit} change={exit => changeSpec({ ...spec, exit })} /></>}
            {step === 4 && <div className="form-stack"><p className="muted">Risk is a percentage of current balance before costs. Position size is constrained by lot and margin settings at backtest time. One pip for {spec.symbol} is {spec.symbol === "EURUSD" || spec.symbol === "GBPUSD" ? "0.0001" : "0.01"} price units.</p>
              <label className="field">Risk per trade (%)<input type="number" step="any" min="0.01" max="5" value={Number.isFinite(spec.risk.risk_percent) ? spec.risk.risk_percent : ""}
                onChange={e => changeSpec({ ...spec, risk: { ...spec.risk, risk_percent: e.target.valueAsNumber } })} /></label>
              <label className="field">Stop loss (pips)<input type="number" step="any" min="0.01" max="10000" value={Number.isFinite(spec.risk.stop_pips) ? spec.risk.stop_pips : ""}
                onChange={e => changeSpec({ ...spec, risk: { ...spec.risk, stop_pips: e.target.valueAsNumber } })} /></label>
              <label className="field">Take profit (risk multiple)<input type="number" step="any" min="0.01" max="20" value={Number.isFinite(spec.risk.reward_multiple) ? spec.risk.reward_multiple : ""}
                onChange={e => changeSpec({ ...spec, risk: { ...spec.risk, reward_multiple: e.target.valueAsNumber } })} /></label>
            </div>}
            {step === 5 && <><StrategySummary spec={spec} /><details className="dsl-details"><summary>Generated DSL</summary><DslEditor readOnly value={JSON.stringify(spec, null, 2)} /></details>
              {strategy && <label className="field">Version notes <span className="optional">Optional</span><textarea maxLength={1000} rows={3} value={notes}
                onChange={e => { setNotes(e.target.value); setDirty(true); }} placeholder="Explain what changed" /></label>}
              <button className="button secondary" disabled={busy || !canEdit} onClick={() => void validate()}>Validate with backend</button></>}
            <div className="lab-actions">
              {step > 0 && <button className="button secondary" onClick={() => { setStep(step - 1); setError(null); setMessage(""); }}><ArrowLeft size={16} /> Back</button>}
              {step < 5 ? <button className="button primary" onClick={next}>Continue <ArrowRight size={16} /></button> :
                <button className="button primary" disabled={busy || !canEdit} onClick={() => void validate(true)}><Save size={16} />{busy ? "Saving…" : strategy ? "Publish version" : "Save strategy"}</button>}
            </div>
          </>}
        </div>
      </section>
    </div>
  </>;
}

export function StrategySummary({ spec }: { spec: StrategySpec }) {
  return <div className="strategy-summary">
    <div className="summary-market"><span className="pill">{spec.symbol}</span><span className="pill">{spec.timeframe}</span><span className="pill">{spec.side}</span></div>
    <h3>Entry logic</h3><ul>{spec.entry.map((c, i) => <li key={i}>{conditionLabel(c)}</li>)}</ul>
    <h3>Exit logic</h3><ul>{spec.exit.length ? spec.exit.map((c, i) => <li key={i}>{conditionLabel(c)}</li>) : <li>No signal-based exit</li>}</ul>
    <h3>Risk management</h3><p>{spec.risk.risk_percent}% balance risk · {spec.risk.stop_pips} pip stop · {spec.risk.reward_multiple}× reward</p>
    <p className="muted">All conditions in each group use AND. Stops, targets and end-of-data exits also apply.</p>
  </div>;
}
