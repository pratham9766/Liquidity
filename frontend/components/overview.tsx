"use client";

import Link from "next/link";
import { Activity, ArrowDownRight, ArrowRight, Database, FolderGit2, GitBranch, Layers3, LockKeyhole, Mail, Plus, Upload } from "lucide-react";
import { useDatasets, useMe, useRepoActivity, useRepos } from "@/lib/queries";
import { CreateRepository } from "./repository-actions";
import { Empty, ErrorNotice, formatDate, Loading, Status } from "./ui";

export function Overview() {
  const me = useMe();
  const repos = useRepos();
  const datasets = useDatasets();
  const scope = (repos.data || []).slice(0, 8);
  const activity = useRepoActivity(scope.map(r => r.id));
  const strategies = activity.strategies.flatMap(q => q.data || []).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const jobs = activity.jobs.flatMap(q => q.data || []).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const strategyPending = activity.strategies.some(q => q.isPending);
  const jobPending = activity.jobs.some(q => q.isPending);
  const strategyError = activity.strategies.some(q => q.isError);
  const jobError = activity.jobs.some(q => q.isError);
  const stats = [
    { label: "Repositories", count: repos.isPending || repos.isError ? "—" : repos.data.length, icon: FolderGit2, href: "/repositories", tone: "teal" },
    { label: "Strategies", count: repos.isPending || strategyPending || strategyError || repos.isError ? "—" : strategies.length, icon: GitBranch, href: "/strategies", tone: "blue" },
    { label: "Backtests", count: repos.isPending || jobPending || jobError || repos.isError ? "—" : jobs.length, icon: Activity, href: "/backtests", tone: "violet" },
    { label: "Datasets", count: datasets.isPending || datasets.isError ? "—" : datasets.data.length, icon: Database, href: "/datasets", tone: "amber" },
  ];
  return <>
    <div className="overview-title"><div className="eyebrow"><span className="eyebrow-line" /> WORKSPACE OVERVIEW</div>
      <h1>Research overview</h1><p>Your private trading research workspace at a glance.</p></div>
    <section className="welcome-panel">
      <div className="welcome-copy"><div className="welcome-kicker"><LockKeyhole size={13} /> PRIVATE WORKSPACE</div>
        <h2>Welcome back, {me.data?.username || "researcher"}.</h2>
        <p>Organize your strategies and research in a private repository.</p>
        <div className="flex flex-wrap items-center gap-2"><CreateRepository />
          <Link className="button secondary" href="/strategies/new"><Plus size={16} /> Create strategy</Link>
          <Link className="button secondary" href="/datasets"><Upload size={16} /> Upload data</Link>
          <Link className="button secondary" href="/invitations"><Mail size={16} /> Invitations</Link></div>
      </div>
      <div className="welcome-art" aria-hidden="true">
        <svg viewBox="0 0 440 220" preserveAspectRatio="xMidYMid slice">
          <defs><pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M 22 0 L 0 0 0 22" fill="none" stroke="#55766f" strokeOpacity=".25" /></pattern></defs>
          <rect width="440" height="220" fill="url(#grid)" />
          {Array.from({ length: 15 }, (_, i) => <path key={i} d={`M ${-42 + i * 11} 226 L ${86 + i * 11} 54 L ${182 + i * 11} 112 L ${310 + i * 11} -18`} fill="none" stroke="#50cdb3" strokeOpacity={0.14 + i * 0.035} strokeWidth="1.4" />)}
        </svg>
      </div>
    </section>
    <div className="section-heading"><div><div className="eyebrow">WORKSPACE</div><h2>Research inventory</h2></div></div>
    <div className="stats-grid">{stats.map(({ label, count, icon: Icon, href, tone }) =>
      <Link className="stat-card" href={href} key={label}><div className="stat-top"><span className={`stat-icon ${tone}`}><Icon size={19} /></span><ArrowDownRight size={15} /></div>
        <strong>{count}</strong><span>{label}</span></Link>)}</div>
    <p className="scope-note">Counts reflect up to 100 repositories and datasets, with strategies and backtests from the 8 most recent repositories.</p>
    <div className="overview-grid">
      <section className="panel"><div className="panel-heading"><div><div className="eyebrow">REPOSITORIES</div><h2>Recent repositories</h2></div>
        <Link className="link-arrow" href="/repositories">View all <ArrowRight size={15} /></Link></div>
        {repos.isPending ? <Loading /> : repos.isError ? <ErrorNotice error={repos.error} retry={() => void repos.refetch()} /> :
          !repos.data.length ? <Empty icon={<FolderGit2 size={22} />} title="No repositories yet">Create a private repository to organize your research.</Empty> :
          <div className="list">{repos.data.slice(0, 5).map(r => <Link href={`/repositories/${r.id}`} className="list-row" key={r.id}>
            <span className="row-icon"><FolderGit2 size={18} /></span><span className="row-main"><strong>{r.name}</strong><small>Updated {formatDate(r.updated_at)}</small></span><LockKeyhole size={14} className="muted-icon" /></Link>)}</div>}
      </section>
      <section className="panel"><div className="panel-heading"><div><div className="eyebrow">BACKTESTS</div><h2>Recent runs</h2></div>
        <Link className="link-arrow" href="/backtests">View all <ArrowRight size={15} /></Link></div>
        {repos.isPending || jobPending ? <Loading label="Loading runs" /> : repos.isError ? <ErrorNotice error={repos.error} retry={() => void repos.refetch()} /> :
          jobError ? <ErrorNotice error={activity.jobs.find(q => q.isError)?.error} retry={() => activity.jobs.forEach(q => void q.refetch())} /> :
          !jobs.length ? <Empty icon={<Activity size={22} />} title="No backtests yet">Completed and queued research runs will appear here.</Empty> :
          <div className="list">{jobs.slice(0, 5).map(j => <Link href={`/backtests/${j.id}`} className="list-row" key={j.id}><span className="row-icon"><Activity size={18} /></span>
            <span className="row-main"><strong>Run {j.id.slice(0, 8)}</strong><small>{formatDate(j.created_at)}</small></span><Status value={j.status} /></Link>)}</div>}
      </section>
    </div>
    <section className="panel recent-strategies"><div className="panel-heading"><div><div className="eyebrow">STRATEGIES</div><h2>Recent strategies</h2></div>
      <Link className="link-arrow" href="/strategies">View all <ArrowRight size={15} /></Link></div>
      {repos.isPending || strategyPending ? <Loading label="Loading strategies" /> : repos.isError || strategyError ?
        <ErrorNotice error={repos.error || activity.strategies.find(q => q.isError)?.error} retry={() => { void repos.refetch(); activity.strategies.forEach(q => void q.refetch()); }} /> :
        !strategies.length ? <div className="compact-empty"><Layers3 size={19} /><span>No strategies in your recent repositories.</span></div> :
        <div className="list">{strategies.slice(0, 4).map(s => <Link className="list-row" href={`/strategies/${s.id}`} key={s.id}>
          <span className="row-icon"><GitBranch size={18} /></span><span className="row-main"><strong>{s.name}</strong><small>{s.execution_type} · {formatDate(s.created_at)}</small></span><ArrowRight size={16} /></Link>)}</div>}
    </section>
  </>;
}
