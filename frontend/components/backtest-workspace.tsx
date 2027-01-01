"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowRight, Play } from "lucide-react";
import { api } from "@/lib/api";
import { useDatasets, useMe, useMembers, useRepoActivity, useRepos } from "@/lib/queries";
import type { ExecutionConfig } from "@/lib/types";
import { Empty, ErrorNotice, formatDate, Loading, PageHeading, Status } from "./ui";

export function BacktestWorkspace({ initialVersion = "" }: { initialVersion?: string }) {
  const repos = useRepos();
  const datasets = useDatasets();
  const scope = (repos.data || []).slice(0, 8);
  const activity = useRepoActivity(scope.map(r => r.id));
  const me = useMe();
  const jobs = activity.jobs.flatMap(q => q.data || []).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const [strategyId, setStrategyId] = useState("");
  const [repositoryId, setRepositoryId] = useState("");
  const [versionId, setVersionId] = useState(initialVersion);
  const [datasetId, setDatasetId] = useState("");
  const [step, setStep] = useState<"configure" | "review">("configure");
  const [config, setConfig] = useState<ExecutionConfig>({
    account_currency: "USD", capital: 10000, spread_pips: 1, slippage_pips: 0,
    commission_per_lot_side: 0, swap_per_lot_day: 0, leverage: 10,
    lot_step: 0.01, min_lots: 0.01, share_chart_data: false,
  });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState("");
  const [requestKey, setRequestKey] = useState("");
  const client = useQueryClient();
  const selectedVersion = useQuery({ queryKey: ["run-version", versionId], enabled: !!versionId,
    queryFn: ({ signal }) => api.version(versionId, signal) });
  const effectiveStrategy = strategyId || selectedVersion.data?.strategy_id || "";
  const initialStrategy = useQuery({ queryKey: ["run-strategy", effectiveStrategy], enabled: !!effectiveStrategy,
    queryFn: ({ signal }) => api.strategy(effectiveStrategy, signal) });
  const effectiveRepository = repositoryId || initialStrategy.data?.repository_id || "";
  const members = useMembers(effectiveRepository, !!effectiveRepository);
  const canRun = members.data?.some(m => m.user_id === me.data?.id && (m.role === "OWNER" || m.role === "COLLABORATOR"));
  const repositoryStrategies = useQuery({ queryKey: ["run-strategies", effectiveRepository], enabled: !!effectiveRepository,
    queryFn: ({ signal }) => api.strategies(effectiveRepository, signal) });
  const selectedStrategy = initialStrategy.data || repositoryStrategies.data?.find(s => s.id === effectiveStrategy);
  const versions = useQuery({ queryKey: ["run-versions", effectiveStrategy], enabled: !!effectiveStrategy,
    queryFn: ({ signal }) => api.versions(effectiveStrategy, 0, signal) });
  const selectedData = datasets.data?.find(d => d.id === datasetId);
  const spec = selectedVersion.data?.spec;
  const matching = (datasets.data || []).filter(d => !spec || (d.symbol === spec.symbol && d.timeframe === spec.timeframe));
  function changeNumber(key: keyof ExecutionConfig, value: string) {
    setConfig(old => ({ ...old, [key]: value === "" ? NaN : Number(value) }));
  }
  function review() {
    setError(null);
    const numbers = Object.entries(config).filter(([, v]) => typeof v === "number");
    if (!versionId || !spec || !selectedData || !matching.some(d => d.id === datasetId)) {
      setError(new Error("Select a strategy version and a matching dataset.")); return;
    }
    if (numbers.some(([, v]) => !Number.isFinite(v)) || config.capital <= 0 || config.capital > 1e12 ||
      config.spread_pips < 0 || config.spread_pips > 1000 || config.slippage_pips < 0 || config.slippage_pips > 1000 ||
      config.commission_per_lot_side < 0 || config.commission_per_lot_side > 100000 ||
      config.swap_per_lot_day < 0 || config.swap_per_lot_day > 100000 || config.leverage < 1 || config.leverage > 100 ||
      config.lot_step < .001 || config.lot_step > 100 || config.min_lots < config.lot_step || config.min_lots > 100 ||
      Math.abs(config.min_lots / config.lot_step - Math.round(config.min_lots / config.lot_step)) > 1e-8) {
      setError(new Error("Check capital, costs, leverage and lot sizes. Minimum lots must be a multiple of the lot step.")); return;
    }
    setRequestKey(crypto.randomUUID()); setStep("review");
  }
  async function submit() {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const run = await api.submitBacktest(versionId, datasetId, config, requestKey);
      setRunId(run.id);
      await client.invalidateQueries({ queryKey: ["jobs"] });
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  const numberField = (key: keyof ExecutionConfig, label: string, min: number, max: number, hint?: string) =>
    <label className="field" key={key}>{label}<input type="number" step="any" min={min} max={max} value={Number.isNaN(config[key]) ? "" : String(config[key])}
      onChange={e => changeNumber(key, e.target.value)} />{hint && <small className="muted">{hint}</small>}</label>;
  return <>
    <PageHeading eyebrow="RESEARCH WORKSPACE" title="Backtesting" description="Run a reproducible simulation using a saved strategy version and historical candles." />
    {error ? <ErrorNotice error={error} /> : null}
    {runId ? <section className="panel panel-body"><h2>Backtest submitted</h2><p className="muted">The worker will process the queued run.</p>
      <div className="action-group"><Link className="button primary" href={`/backtests/${runId}`}>View run <ArrowRight size={16} /></Link>
        <button className="button secondary" onClick={() => { setRunId(""); setStep("configure"); }}>Configure another</button></div></section> :
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">{step === "configure" ? "STEP 1 OF 2" : "STEP 2 OF 2"}</div>
      <h2>{step === "configure" ? "Configure a run" : "Review assumptions"}</h2></div><Play size={18} /></div>
      <div className="panel-body form-stack">
      {step === "configure" ? <>
        {(repos.isPending || datasets.isPending) && <Loading />}
        {repos.error || datasets.error ? <ErrorNotice error={repos.error || datasets.error} /> : null}
        <label className="field">Repository<select value={effectiveRepository} onChange={e => {
          setRepositoryId(e.target.value); setStrategyId(""); setVersionId(""); setDatasetId("");
        }}><option value="">Choose a repository</option>{repos.data?.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        {repositoryStrategies.isError && <ErrorNotice error={repositoryStrategies.error} />}
        {members.isError && effectiveRepository && <ErrorNotice error={members.error} />}
        {members.data && effectiveRepository && !canRun && <div className="notice">Your repository role cannot submit backtests.</div>}
        <label className="field">Strategy<select value={effectiveStrategy} onChange={e => { setStrategyId(e.target.value); setVersionId(""); setDatasetId(""); }}>
          <option value="">Choose a strategy</option>{repositoryStrategies.data?.filter(s => s.execution_type === "DSL").map(s => <option key={s.id} value={s.id}>{s.name} · {s.symbol} {s.timeframe}</option>)}</select>
          <small className="muted">Shows the first 100 strategies in this repository.</small></label>
        {versions.isError && <ErrorNotice error={versions.error} />}
        <label className="field">Strategy version<select value={versionId} onChange={e => { setVersionId(e.target.value); setDatasetId(""); }} disabled={!effectiveStrategy || versions.isPending}>
          <option value="">Choose a version</option>{initialVersion && versionId === initialVersion && !strategyId && <option value={initialVersion}>Selected version</option>}
          {versions.data?.map(v => <option key={v.id} value={v.id}>Version {v.number} · {formatDate(v.created_at)}</option>)}</select></label>
        {selectedVersion.isError && <ErrorNotice error={selectedVersion.error} />}
        <label className="field">Historical dataset<select value={datasetId} onChange={e => setDatasetId(e.target.value)} disabled={!spec}>
          <option value="">Choose matching data</option>{matching.map(d => <option key={d.id} value={d.id}>{d.symbol} {d.timeframe} · {formatDate(d.start)} – {formatDate(d.end)} · {d.row_count} candles</option>)}</select>
          <small className="muted">Instrument and timeframe must match the strategy.</small></label>
        {!datasets.isPending && !matching.length && <Link className="text-link" href="/datasets">Upload a matching CSV →</Link>}
        <div className="field-grid">{numberField("capital", "Initial capital", 0, 1e12)}
          <label className="field">Account currency<input readOnly value={spec?.symbol === "USDJPY" ? "JPY" : "USD"} /><small className="muted">Must match the quote currency.</small></label></div>
        <details className="advanced-options"><summary>Trading costs and execution settings</summary>
          <div className="field-grid">{numberField("spread_pips", "Spread (pips)", 0, 1000)}
            {numberField("slippage_pips", "Slippage (pips)", 0, 1000)}
            {numberField("commission_per_lot_side", "Commission per lot, per side", 0, 100000)}
            {numberField("swap_per_lot_day", "Swap per lot per day", 0, 100000)}
            {numberField("leverage", "Leverage", 1, 100)}{numberField("lot_step", "Lot step", .001, 100)}
            {numberField("min_lots", "Minimum lots", .001, 100)}</div>
          <label className="check-field"><input type="checkbox" checked={config.share_chart_data} onChange={e => setConfig(c => ({ ...c, share_chart_data: e.target.checked }))} />
            Allow repository members to view this CSV chart data for the run</label>
        </details>
        <div className="dialog-actions"><button className="button primary" onClick={() => { if (spec?.symbol === "USDJPY") setConfig(c => ({ ...c, account_currency: "JPY" })); else setConfig(c => ({ ...c, account_currency: "USD" })); review(); }} disabled={!selectedVersion.data || !selectedData || !canRun}>Review run <ArrowRight size={16} /></button></div>
      </> : <>
        <p className="muted">Review these assumptions before submitting. Position sizing and exits come from the saved strategy version.</p>
        <dl className="review-grid"><dt>Strategy</dt><dd>{selectedStrategy?.name || "Selected strategy"} · version {selectedVersion.data?.number}</dd>
          <dt>Dataset</dt><dd>{selectedData?.symbol} {selectedData?.timeframe} · {selectedData?.row_count} candles</dd>
          {Object.entries(config).map(([key, value]) => <div className="review-pair" key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{String(value)}</dd></div>)}</dl>
        <div className="dialog-actions"><button className="button secondary" disabled={busy} onClick={() => setStep("configure")}>Edit settings</button>
          <button className="button primary" disabled={busy} onClick={() => void submit()}><Play size={15} /> {busy ? "Submitting…" : "Run backtest"}</button></div>
      </>}
      </div>
    </section>}
    <section className="panel recent-strategies"><div className="panel-heading"><div><div className="eyebrow">HISTORY</div><h2>Recent runs</h2></div></div>
      {repos.isPending || activity.jobs.some(q => q.isPending) ? <Loading /> : repos.error || activity.jobs.some(q => q.isError) ?
        <ErrorNotice error={repos.error || activity.jobs.find(q => q.isError)?.error} /> :
        !jobs.length ? <Empty icon={<Activity size={22} />} title="No runs yet">Your submitted runs will appear here.</Empty> :
        <div className="list">{jobs.map(j => <Link className="list-row" key={j.id} href={`/backtests/${j.id}`}>
          <span className="row-icon"><Activity size={17} /></span><span className="row-main"><strong>Run {j.id.slice(0, 8)}</strong><small>{formatDate(j.created_at)}</small></span><Status value={j.status} /><ArrowRight size={15} /></Link>)}</div>}
    </section>
  </>;
}
