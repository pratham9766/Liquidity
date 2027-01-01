"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useRepoActivity, useRepos } from "@/lib/queries";
import { ErrorNotice, Loading, PageHeading } from "./ui";

export function RunComparison() {
  const repos = useRepos();
  const [repo, setRepo] = useState("");
  const activity = useRepoActivity(repo ? [repo] : []);
  const runs = (activity.jobs[0]?.data || []).filter(j => j.status === "COMPLETED");
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [pair, setPair] = useState<{ left: string; right: string } | null>(null);
  const comparison = useQuery({ queryKey: ["run-compare", pair], enabled: !!pair,
    queryFn: ({ signal }) => api.compareRuns(pair!.left, pair!.right, signal) });
  const months = useQuery({ queryKey: ["compare-months", pair], enabled: !!pair && comparison.isSuccess,
    queryFn: ({ signal }) => Promise.all([api.monthly(pair!.left, signal), api.monthly(pair!.right, signal)]) });
  const metrics = [["net_profit", "Net profit"], ["return_pct", "Return %"], ["win_rate_pct", "Win rate %"],
    ["profit_factor", "Profit factor"], ["max_drawdown_pct", "Max drawdown %"], ["total_trades", "Trades"], ["average_trade", "Expectancy"]];
  return <>
    <PageHeading eyebrow="RESEARCH WORKSPACE" title="Analytics" description="Compare completed backtests in the same repository." />
    <section className="panel panel-body form-stack">
      <label className="field">Repository<select value={repo} onChange={e => { setRepo(e.target.value); setLeft(""); setRight(""); setPair(null); }}>
        <option value="">Select repository</option>{repos.data?.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      {repos.error || activity.jobs[0]?.error ? <ErrorNotice error={repos.error || activity.jobs[0]?.error} /> : null}
      {repo && activity.jobs[0]?.isPending && <Loading />}
      {repo && !activity.jobs[0]?.isPending && !runs.length && <p className="muted">No completed runs in the current page.</p>}
      <div className="field-grid">{(["Left", "Right"] as const).map(label => <label className="field" key={label}>{label} run
        <select value={label === "Left" ? left : right} onChange={e => { (label === "Left" ? setLeft : setRight)(e.target.value); setPair(null); }}>
          <option value="">Select run</option>{runs.map(j => <option key={j.id} value={j.id}>{j.id.slice(0, 8)} · {j.created_at.slice(0, 10)}</option>)}</select></label>)}</div>
      <button className="button secondary" disabled={!left || !right || left === right} onClick={() => setPair({ left, right })}>Compare runs</button>
      <p className="scope-note">Run choices include the 100 most recent runs in the repository.</p>
    </section>
    {pair && (comparison.isPending ? <Loading /> : comparison.isError ? <ErrorNotice error={comparison.error} /> :
      <section className="panel panel-body"><h2>Risk and return</h2>
        <p className="muted">{comparison.data.same_dataset ? "Same dataset" : "Different datasets"} · {comparison.data.same_config ? "Same execution settings" : "Different execution settings"}</p>
        <div className="table-scroll"><table><thead><tr><th>Metric</th><th><Link href={`/backtests/${pair.left}`}>Left run</Link></th>
          <th><Link href={`/backtests/${pair.right}`}>Right run</Link></th></tr></thead>
          <tbody>{metrics.map(([key, label]) => <tr key={key}><td>{label}</td><td>{comparison.data.left.metrics[key]?.toLocaleString() ?? "—"}</td>
            <td>{comparison.data.right.metrics[key]?.toLocaleString() ?? "—"}</td></tr>)}</tbody></table></div>
        <p className="muted">Consider drawdown, trade count and execution assumptions alongside profit.</p>
        <h3>Monthly performance</h3>
        {months.isPending ? <Loading /> : months.isError ? <ErrorNotice error={months.error} /> :
          <div className="table-scroll"><table><thead><tr><th>Month</th><th>Left return %</th><th>Right return %</th></tr></thead>
            <tbody>{Array.from(new Set(months.data.flatMap(rows => rows.map(m => m.month)))).sort().map(month =>
              <tr key={month}><td>{month}</td>{months.data.map((rows, i) => <td key={i}>{rows.find(m => m.month === month)?.return_pct?.toFixed(2) ?? "—"}</td>)}</tr>)}</tbody></table></div>}
        <details className="assumptions"><summary>Strategy configurations</summary><div className="chart-grid">
          <pre className="code-block">{JSON.stringify(comparison.data.left_spec, null, 2)}</pre>
          <pre className="code-block">{JSON.stringify(comparison.data.right_spec, null, 2)}</pre></div></details>
      </section>)}
  </>;
}
