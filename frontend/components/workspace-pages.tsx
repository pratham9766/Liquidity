"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Activity, ArrowRight, Check, Copy, Database, GitBranch, Mail, UserRound } from "lucide-react";
import { api } from "@/lib/api";
import { keys, useDatasets, useInvites, useMe, useRepoActivity, useRepos } from "@/lib/queries";
import { profileSchema } from "@/lib/schemas";
import { Empty, ErrorNotice, formatDate, Loading, PageHeading, Status } from "./ui";

export function ResearchList({ kind }: { kind: "strategies" | "backtests" }) {
  const repos = useRepos();
  const scope = (repos.data || []).slice(0, 8);
  const activity = useRepoActivity(scope.map(r => r.id));
  const queries = kind === "strategies" ? activity.strategies : activity.jobs;
  const pending = repos.isPending || queries.some(q => q.isPending);
  const error = repos.error || queries.find(q => q.isError)?.error;
  const strategies = activity.strategies.flatMap(q => q.data || []).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const jobs = activity.jobs.flatMap(q => q.data || []).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const isStrategy = kind === "strategies";
  return <>
    <PageHeading eyebrow="WORKSPACE" title={isStrategy ? "Strategies" : "Backtests"} description={isStrategy ? "Read-only strategy inventory across recent repositories." : "Read-only job inventory across recent repositories."} />
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">RESEARCH INVENTORY</div><h2>Recent {kind}</h2></div></div>
      {pending ? <Loading /> : error ? <ErrorNotice error={error} retry={() => { void repos.refetch(); queries.forEach(q => void q.refetch()); }} /> :
        !(isStrategy ? strategies.length : jobs.length) ? <Empty icon={isStrategy ? <GitBranch size={22} /> : <Activity size={22} />} title={`No ${kind} yet`}>
          Records from your recent repositories will appear here.</Empty> :
        <div className="list">{isStrategy ? strategies.map(s => <Link className="list-row" href={`/repositories/${s.repository_id}`} key={s.id}>
          <span className="row-icon"><GitBranch size={18} /></span><span className="row-main"><strong>{s.name}</strong>
            <small>{scope.find(r => r.id === s.repository_id)?.name} · {formatDate(s.created_at)}</small></span><span className="pill">{s.execution_type}</span><ArrowRight size={15} />
        </Link>) : jobs.map(j => <Link className="list-row" href={`/repositories/${j.repository_id}`} key={j.id}>
          <span className="row-icon"><Activity size={18} /></span><span className="row-main"><strong>Run {j.id.slice(0, 8)}</strong>
            <small>{scope.find(r => r.id === j.repository_id)?.name} · {formatDate(j.created_at)}</small></span><Status value={j.status} />
        </Link>)}</div>}
    </section>
    <p className="scope-note">Showing up to 100 records per repository across the 8 most recent repositories. Creation and detailed workflows are planned for later milestones.</p>
  </>;
}

export function DatasetList() {
  const datasets = useDatasets();
  return <>
    <PageHeading eyebrow="WORKSPACE" title="Datasets" description="Your private market data inventory." />
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">MARKET DATA</div><h2>Recent datasets</h2></div></div>
      {datasets.isPending ? <Loading /> : datasets.isError ? <ErrorNotice error={datasets.error} retry={() => void datasets.refetch()} /> :
        !datasets.data.length ? <Empty icon={<Database size={22} />} title="No datasets yet">CSV upload will be available in the market data milestone.</Empty> :
        <div className="list">{datasets.data.map(d => <div className="list-row" key={d.id}><span className="row-icon"><Database size={18} /></span>
          <span className="row-main"><strong>{d.symbol} · {d.timeframe}</strong><small>{d.row_count.toLocaleString()} candles · Added {formatDate(d.created_at)}</small></span>
          <span className="pill">Private</span></div>)}</div>}
    </section>
    {datasets.data?.length === 100 && <p className="scope-note">Showing the 100 most recent datasets.</p>}
  </>;
}

export function Invitations() {
  const invites = useInvites();
  const client = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  async function respond(id: string, action: "accept" | "reject") {
    setBusy(id); setError(null);
    try {
      await api.respond(id, action);
      await Promise.all([client.invalidateQueries({ queryKey: keys.invites }), client.invalidateQueries({ queryKey: keys.repos })]);
    } catch (err) { setError(err); } finally { setBusy(null); }
  }
  const pending = invites.data?.filter(i => i.status === "PENDING") || [];
  return <>
    <PageHeading eyebrow="ACCOUNT" title="Invitations" description="Manage invitations to private research repositories." />
    {error ? <ErrorNotice error={error} /> : null}
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">REPOSITORY ACCESS</div><h2>Pending invitations</h2></div></div>
      {invites.isPending ? <Loading /> : invites.isError ? <ErrorNotice error={invites.error} retry={() => void invites.refetch()} /> :
        !pending.length ? <Empty icon={<Mail size={22} />} title="No pending invitations">Repository invitations sent to your account will appear here.</Empty> :
        <div className="list">{pending.map(i => <div className="list-row" key={i.id}><span className="row-icon"><Mail size={18} /></span>
          <span className="row-main"><strong>Repository {i.repository_id.slice(0, 8)}</strong><small>{i.role.toLowerCase()} access</small></span>
          <button className="button secondary small" disabled={busy !== null} onClick={() => void respond(i.id, "reject")}>Decline</button>
          <button className="button primary small" disabled={busy !== null} onClick={() => void respond(i.id, "accept")}>Accept</button></div>)}</div>}
    </section>
  </>;
}

export function Settings() {
  const me = useMe();
  if (me.isPending) return <Loading />;
  if (me.isError) return <ErrorNotice error={me.error} retry={() => void me.refetch()} />;
  return <ProfileForm key={me.data.id} initial={me.data} />;
}

function ProfileForm({ initial }: { initial: { id: string; email: string; username: string; bio: string } }) {
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const form = useForm<z.infer<typeof profileSchema>>({ resolver: zodResolver(profileSchema), defaultValues: { username: initial.username, bio: initial.bio } });
  async function submit(values: z.infer<typeof profileSchema>) {
    setError(null); setSaved(false);
    try {
      const profile = await api.updateProfile(values.username, values.bio);
      client.setQueryData(keys.me, profile); setSaved(true);
    } catch (err) { setError(err); }
  }
  async function copyId() {
    try { await navigator.clipboard.writeText(initial.id); setCopied(true); }
    catch { setError(new Error("Unable to copy. Select and copy your user ID below.")); }
  }
  return <>
    <PageHeading eyebrow="ACCOUNT" title="Profile settings" description="Manage your research identity and invitation ID." />
    <section className="panel settings-panel"><div className="panel-heading"><div><div className="eyebrow">IDENTITY</div><h2>Profile details</h2></div><UserRound size={19} /></div>
      <div className="panel-body">
        {error ? <ErrorNotice error={error} /> : null}
        <form className="form-stack" onSubmit={form.handleSubmit(submit)} noValidate>
          <label className="field">Email address<input value={initial.email} readOnly /></label>
          <label className="field">Username<input {...form.register("username")} /><small className="field-error">{form.formState.errors.username?.message}</small></label>
          <label className="field">Bio<textarea rows={4} {...form.register("bio")} /><small className="field-error">{form.formState.errors.bio?.message}</small></label>
          <div className="dialog-actions">{saved && <span className="inline-success" role="status"><Check size={15} /> Saved</span>}
            <button className="button primary" disabled={form.formState.isSubmitting}>Save changes</button></div>
        </form>
        <div className="id-box"><div><strong>Invitation user ID</strong><code>{initial.id}</code></div>
          <button className="button secondary small" onClick={() => void copyId()}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy"}</button></div>
      </div>
    </section>
  </>;
}
