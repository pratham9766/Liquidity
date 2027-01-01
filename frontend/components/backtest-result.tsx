"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { useMe, useMembers } from "@/lib/queries";
import type { Page, Trade } from "@/lib/types";
import { ResearchChart } from "./research-charts";
import { ErrorNotice, formatDate, Loading, PageHeading, Status } from "./ui";

const active = (status?: string) => status === "QUEUED" || status === "RUNNING" || status === "PENDING";
const number = (value: number | null | undefined) => value == null ? "—" : new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);
const metrics = [
  ["net_profit", "Net profit", "Realized profit after modeled costs."],
  ["initial_equity", "Starting equity", "Starting capital used by the simulation."],
  ["final_equity", "Ending equity", "Final closed and marked equity returned by the backend."],
  ["return_pct", "Return %", "Change relative to starting capital."],
  ["win_rate_pct", "Win rate %", "Share of trades with positive net P&L."],
  ["profit_factor", "Profit factor", "Net winning trade P&L divided by absolute losing trade P&L."],
  ["max_drawdown_pct", "Max drawdown %", "Largest peak-to-trough equity decline."],
  ["total_trades", "Trades", "Number of closed trades."],
  ["average_trade", "Expectancy", "Average net P&L per trade."],
  ["risk_reward", "Win/loss ratio", "Average win divided by average loss magnitude."],
  ["average_win", "Average win", "Mean positive net P&L."],
  ["average_loss", "Average loss", "Mean negative net P&L."],
] as const;

async function collect<T>(fetchPage: (offset: number) => Promise<Page<T>>, cap = 20000) {
  const items: T[] = [];
  let offset: number | null = 0;
  while (offset !== null && items.length < cap) {
    const page: Page<T> = await fetchPage(offset);
    items.push(...page.items);
    if (page.next_offset !== null && page.next_offset <= offset) throw new Error("Invalid chart pagination.");
    offset = page.next_offset;
  }
  return { items, truncated: offset !== null };
}
async function collectTrades(fetchPage: (offset: number) => Promise<Trade[]>, cap = 10000) {
  const items: Trade[] = [];
  let offset = 0;
  while (items.length < cap) {
    const page = await fetchPage(offset);
    items.push(...page);
    if (page.length < 100) return { items, truncated: false };
    offset += page.length;
  }
  return { items, truncated: true };
}

export function BacktestResult({ id }: { id: string }) {
  const client = useQueryClient();
  const job = useQuery({ queryKey: ["job", id], queryFn: ({ signal }) => api.job(id, signal),
    refetchInterval: q => active(q.state.data?.status) ? 2000 : false });
  const complete = job.data?.status === "COMPLETED";
  const me = useMe();
  const members = useMembers(job.data?.repository_id || "", !!job.data?.repository_id);
  const canCancel = members.data?.some(m => m.user_id === me.data?.id && (m.role === "OWNER" || m.role === "COLLABORATOR"));
  const result = useQuery({ queryKey: ["result", id], enabled: complete, queryFn: ({ signal }) => api.result(id, signal) });
  const strategyVersion = useQuery({ queryKey: ["chart-strategy-version", job.data?.version_id],
    enabled: !!job.data?.version_id, queryFn: ({ signal }) => api.version(job.data!.version_id, signal) });
  const logs = useQuery({ queryKey: ["logs", id], enabled: !!job.data, queryFn: ({ signal }) => api.logs(id, signal),
    refetchInterval: () => active(job.data?.status) ? 3000 : false });
  const [tab, setTab] = useState<"performance" | "candles" | "trades">("performance");
  const [offset, setOffset] = useState(0);
  const [candleOffset, setCandleOffset] = useState(0);
  const [drawdownUnit, setDrawdownUnit] = useState<"percent" | "amount">("percent");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const series = useQuery({ queryKey: ["series", id], enabled: complete && tab === "performance",
    queryFn: ({ signal }) => collect(o => api.series(id, o, signal)) });
  const monthly = useQuery({ queryKey: ["monthly", id], enabled: complete && tab === "performance", queryFn: ({ signal }) => api.monthly(id, signal) });
  const distribution = useQuery({ queryKey: ["distribution", id], enabled: complete && tab === "performance", queryFn: ({ signal }) => api.distribution(id, signal) });
  const candles = useQuery({ queryKey: ["candles", id, candleOffset], enabled: complete && tab === "candles",
    queryFn: ({ signal }) => api.candles(id, candleOffset, signal) });
  const indicators = useQuery({ queryKey: ["indicators", id, candleOffset], enabled: complete && tab === "candles",
    queryFn: ({ signal }) => api.indicators(id, candleOffset, signal) });
  const markerOffset = 0;
  const markers = useQuery({ queryKey: ["markers", id], enabled: complete && tab === "candles", queryFn: async ({ signal }) => {
    const items = [];
    let next: number | null = 0;
    while (next !== null && next < 10000) {
      const page = await api.markers(id, next, signal);
      items.push(...page.items);
      if (page.next_offset !== null && page.next_offset <= next) throw new Error("Invalid marker pagination.");
      next = page.next_offset;
    }
    return { items: items.sort((a, b) => a.time - b.time), truncated: next !== null };
  } });
  const markerTrades = useQuery({ queryKey: ["marker-trades", id], enabled: complete && tab === "candles",
    queryFn: ({ signal }) => collectTrades(o => api.trades(id, o, signal), 10000) });
  const trades = useQuery({ queryKey: ["trades", id, offset], enabled: complete && tab === "trades", queryFn: ({ signal }) => api.trades(id, offset, signal) });
  async function cancel() {
    setBusy(true); setError(null);
    try { await api.cancelJob(id); await client.invalidateQueries({ queryKey: ["job", id] }); }
    catch (err) { setError(err); } finally { setBusy(false); }
  }
  if (job.isPending) return <Loading label="Loading backtest" />;
  if (job.isError) return <ErrorNotice error={job.error} retry={() => void job.refetch()} />;
  const run = job.data;
  return <>
    <Link className="back-link" href="/backtests"><ArrowLeft size={15} /> Backtesting</Link>
    <PageHeading eyebrow="BACKTEST RUN" title={`Run ${id.slice(0, 8)}`} description={`Created ${formatDate(run.created_at)} · ${run.engine_version}`}
      action={<Status value={run.status} />} />
    {error ? <ErrorNotice error={error} /> : null}
    {active(run.status) && <section className="panel panel-body"><Loading label="Waiting for worker" />
      {canCancel && <button className="button secondary" disabled={busy} onClick={() => void cancel()}>Cancel run</button>}</section>}
    {run.status === "FAILED" && <div className="notice error" role="alert">Execution failed. {run.error_code || "Inspect the execution log below."}</div>}
    {run.status === "CANCELLED" && <div className="notice">This run was cancelled.</div>}
    <details className="panel assumptions"><summary>Run assumptions and reproducibility</summary>
      <dl className="review-grid"><dt>Version ID</dt><dd>{run.version_id}</dd><dt>Dataset ID</dt><dd>{run.dataset_id}</dd>
        {result.data && <><dt>Dataset checksum</dt><dd>{result.data.dataset_checksum}</dd></>}
        {Object.entries(run.config).map(([key, value]) => <div className="review-pair" key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{String(value)}</dd></div>)}</dl>
    </details>
    {complete && (result.isPending ? <Loading label="Loading results" /> : result.isError ? <ErrorNotice error={result.error} retry={() => void result.refetch()} /> :
      <><div className="result-metrics">{metrics.filter(([key]) => key in result.data.metrics).map(([key, label, help]) =>
        <div className="stat-card" key={key}><span>{label}</span><strong>{number(result.data.metrics[key])}</strong><small>{help}</small></div>)}</div>
        <div className="result-tabs" role="tablist">{(["performance", "candles", "trades"] as const).map(t =>
          <button role="tab" aria-selected={tab === t} className={tab === t ? "selected" : ""} key={t} onClick={() => setTab(t)}>{t}</button>)}</div>
        {tab === "performance" && <>
          {series.isPending ? <Loading label="Loading equity series" /> : series.isError ? <ErrorNotice error={series.error} retry={() => void series.refetch()} /> :
            <><div className="chart-grid"><ResearchChart title="Equity curve" mode="equity" currency={run.config.account_currency} points={series.data.items} />
              <section className="panel chart-panel"><div className="panel-heading"><h2>Drawdown {drawdownUnit === "percent" ? "%" : run.config.account_currency}</h2>
                <select aria-label="Drawdown unit" value={drawdownUnit} onChange={e => setDrawdownUnit(e.target.value as "percent" | "amount")}>
                  <option value="percent">Percent</option><option value="amount">Currency</option></select></div>
                <ResearchChart title="Drawdown chart" mode="drawdown" drawdownUnit={drawdownUnit} currency={run.config.account_currency} points={series.data.items} /></section></div>
              {series.data.truncated && <p className="scope-note">Charts show the first 20,000 points.</p>}</>}
          <div className="chart-grid"><section className="panel panel-body"><h2>Monthly performance</h2>
            {monthly.isPending ? <Loading /> : monthly.isError ? <ErrorNotice error={monthly.error} retry={() => void monthly.refetch()} /> : !monthly.data.length ? <p className="muted">No monthly data.</p> :
              <div className="month-grid">{monthly.data.map(m => <div key={m.month} className={m.net_change < 0 ? "negative" : "positive"}>
                <small>{m.month}</small><strong>{number(m.return_pct)}%</strong><small>{number(m.net_change)} {run.config.account_currency}</small></div>)}</div>}</section>
            <section className="panel panel-body"><h2>Trade distribution</h2>
              {distribution.isPending ? <Loading /> : distribution.isError ? <ErrorNotice error={distribution.error} retry={() => void distribution.refetch()} /> : !distribution.data.length ? <p className="muted">No closed trades.</p> :
                <><p className="scope-note">Trade net P&amp;L ranges in {run.config.account_currency}. Bars show backend trade counts.</p>
                <div className="distribution">{distribution.data.map((b, i) => <div key={i}><small>{number(b.lower)} to {number(b.upper)}</small>
                  <span style={{ width: `${b.count / Math.max(...distribution.data.map(x => x.count), 1) * 100}%` }} /><strong>{b.count}</strong></div>)}</div></>}</section></div>
      </>}
      {tab === "candles" && (candles.isPending || indicators.isPending || markers.isPending || markerTrades.isPending ? <Loading label="Loading chart data" /> :
        candles.error || indicators.error || markers.error || markerTrades.error ? <ErrorNotice error={candles.error || indicators.error || markers.error || markerTrades.error}
          retry={() => void Promise.all([candles.refetch(), indicators.refetch(), markers.refetch(), markerTrades.refetch()])} /> :
          !candles.data.items.length ? <div className="empty"><strong>No candle data</strong><p>The selected dataset returned no chart candles.</p></div> :
            <><ResearchChart title="Candles and trade markers" mode="candles" symbol={strategyVersion.data?.spec.symbol}
              currency={run.config.account_currency} candles={candles.data.items}
              indicators={indicators.data}
              markers={markers.data.items} trades={markerTrades.data.items} tradeOffset={markerOffset} />
            <div className="pagination"><span>Showing {candles.data.offset + 1}–{Math.min(candles.data.offset + candles.data.items.length, candles.data.total)} of {candles.data.total} candles</span>
              <button className="button secondary small" disabled={!candles.data.offset} onClick={() => setCandleOffset(Math.max(0, candleOffset - 2000))}>Earlier</button>
              <button className="button secondary small" disabled={candles.data.next_offset === null} onClick={() => setCandleOffset(candles.data.next_offset ?? candleOffset)}>Later</button></div>
            <p className="scope-note">Markers and indicator values come from backend responses and align by UTC candle time.
              {markers.data.truncated || markerTrades.data.truncated ? " The result is capped at 10,000 trades." : ""}</p></>)}
      {tab === "trades" && <section className="panel panel-body"><h2>Trade history</h2>
        {trades.isPending ? <Loading /> : trades.isError ? <ErrorNotice error={trades.error} retry={() => void trades.refetch()} /> : !trades.data.length ? <p className="muted">No closed trades on this page.</p> :
          <div className="table-scroll"><table><thead><tr>{["Entry (UTC)", "Exit (UTC)", "Side", "Lots", "Entry price", "Exit price", "Net P&L", "Reason"].map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{trades.data.map((t, i) => <tr key={i}><td>{t.entry_time}</td><td>{t.exit_time}</td><td>{t.side}</td><td>{t.lots}</td>
              <td>{t.entry_price}</td><td>{t.exit_price}</td><td>{number(t.net_pnl)}</td><td>{t.reason}</td></tr>)}</tbody></table></div>}
        <div className="pagination"><button className="button secondary small" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous</button>
          <button className="button secondary small" disabled={trades.data?.length !== 100} onClick={() => setOffset(offset + 100)}>Next</button></div></section>}
      </>)}
    <details className="panel assumptions"><summary>Execution log</summary>
      {logs.isPending ? <Loading /> : logs.isError ? <ErrorNotice error={logs.error} /> : <ul>{logs.data.map((l, i) => <li key={i}>{l.created_at} · {l.message}</li>)}</ul>}</details>
  </>;
}
