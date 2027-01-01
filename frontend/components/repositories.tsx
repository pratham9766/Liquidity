"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FolderGit2, LockKeyhole, Search, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useMe, useMembers, useRepo } from "@/lib/queries";
import { CreateRepository, InviteMember } from "./repository-actions";
import { Empty, ErrorNotice, formatDate, Loading, PageHeading } from "./ui";

export function Repositories() {
  const [offset, setOffset] = useState(0);
  const repos = useQuery({
    queryKey: ["repositories", offset],
    queryFn: ({ signal }) => api.repositories(signal, offset),
  });
  const [search, setSearch] = useState("");
  const filtered = (repos.data || []).filter(r => (r.name + " " + r.description).toLowerCase().includes(search.toLowerCase()));
  return <>
    <PageHeading eyebrow="WORKSPACE" title="Repositories" description="Private spaces for your strategy research." action={<CreateRepository />} />
    <div className="toolbar"><label className="search"><Search size={17} /><input aria-label="Search loaded repositories" placeholder="Search repositories" value={search} onChange={e => setSearch(e.target.value)} /></label></div>
    {repos.isPending ? <Loading /> : repos.isError ? <ErrorNotice error={repos.error} retry={() => void repos.refetch()} /> :
      !filtered.length ? <div className="panel"><Empty icon={<FolderGit2 size={23} />} title={search ? "No matching repositories" : "No repositories yet"}>
        {search ? "Try a different search in the loaded repositories." : "Create a repository to start organizing your research."}</Empty></div> :
      <div className="repo-grid">{filtered.map(r => <Link className="repo-card" href={`/repositories/${r.id}`} key={r.id}>
        <div className="repo-card-top"><span className="stat-icon teal"><FolderGit2 size={20} /></span><span className="pill"><LockKeyhole size={12} /> Private</span></div>
        <h2>{r.name}</h2><p>{r.description || "No description provided."}</p>
        <div className="repo-card-bottom"><span>Updated {formatDate(r.updated_at)}</span><ArrowRight size={16} /></div>
      </Link>)}</div>}
    {(offset > 0 || repos.data?.length === 100) && <div className="pagination">
      <button className="button secondary small" disabled={offset === 0 || repos.isFetching} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous</button>
      <span>Page {offset / 100 + 1}</span>
      <button className="button secondary small" disabled={repos.data?.length !== 100 || repos.isFetching} onClick={() => setOffset(offset + 100)}>Next</button>
    </div>}
  </>;
}

export function RepositoryDetail({ id }: { id: string }) {
  const repo = useRepo(id);
  const members = useMembers(id);
  const me = useMe();
  const strategies = useQuery({ queryKey: ["strategies", id], queryFn: ({ signal }) => api.strategies(id, signal), enabled: !!repo.data });
  const role = members.data?.find(m => m.user_id === me.data?.id)?.role;
  if (repo.isPending) return <Loading />;
  if (repo.isError) return <ErrorNotice error={repo.error} retry={() => void repo.refetch()} />;
  return <>
    <PageHeading eyebrow="PRIVATE REPOSITORY" title={repo.data.name} description={repo.data.description || "Repository research workspace."}
      action={role === "OWNER" ? <InviteMember id={id} /> : undefined} />
    <div className="detail-meta"><span className="pill"><LockKeyhole size={13} /> Private</span>
      {role && <span className="pill"><Users size={13} /> {role.toLowerCase()}</span>}<span>Updated {formatDate(repo.data.updated_at)}</span></div>
    <div className="overview-grid">
      <section className="panel"><div className="panel-heading"><div><div className="eyebrow">RESEARCH</div><h2>Strategies</h2></div>
        {(role === "OWNER" || role === "COLLABORATOR") && <Link className="link-arrow" href={`/strategies/new?repository=${id}`}>New strategy <ArrowRight size={15} /></Link>}</div>
        {strategies.isPending ? <Loading /> : strategies.isError ? <ErrorNotice error={strategies.error} retry={() => void strategies.refetch()} /> :
          !strategies.data.length ? <div className="compact-empty"><FolderGit2 size={18} />No strategies in this repository.</div> :
          <div className="list">{strategies.data.map(s => <Link href={`/strategies/${s.id}`} className="list-row" key={s.id}><span className="row-main"><strong>{s.name}</strong><small>{s.execution_type} · {formatDate(s.updated_at)}</small></span><ArrowRight size={15} /></Link>)}</div>}
      </section>
      <section className="panel"><div className="panel-heading"><div><div className="eyebrow">ACCESS</div><h2>Members</h2></div></div>
        {members.isPending ? <Loading /> : members.isError ? <ErrorNotice error={members.error} retry={() => void members.refetch()} /> :
          <div className="list">{members.data.map(m => <div className="list-row" key={m.user_id}><span className="row-icon"><Users size={17} /></span>
            <span className="row-main"><strong>{m.user_id === me.data?.id ? "You" : m.user_id.slice(0, 8)}</strong><small>{m.user_id}</small></span>
            <span className="pill">{m.role.toLowerCase()}</span></div>)}</div>}
      </section>
    </div>
  </>;
}
