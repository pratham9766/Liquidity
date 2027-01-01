"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, ChartNoAxesCombined, ChevronDown, ChevronRight, Database, FolderGit2, GitBranch, LayoutDashboard, LogOut, Mail, Menu, PanelLeftClose, PanelLeftOpen, Settings2, Workflow, X } from "lucide-react";
import { Brand } from "./brand";
import { ErrorNotice, Loading } from "./ui";
import { api, ApiError } from "@/lib/api";
import { useMe } from "@/lib/queries";

const navigation = [
  { label: "Overview", href: "/overview", icon: LayoutDashboard },
  { label: "Repositories", href: "/repositories", icon: FolderGit2 },
  { label: "Strategy Lab", href: "/strategies", icon: GitBranch },
  { label: "Backtesting", href: "/backtests", icon: Activity },
  { label: "Market Data", href: "/datasets", icon: Database },
  { label: "Analytics", href: "/analytics", icon: ChartNoAxesCombined },
];
const secondary = [
  { label: "Invitations", href: "/invitations", icon: Mail },
  { label: "Settings", href: "/settings", icon: Settings2 },
];

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const client = useQueryClient();
  const me = useMe();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profile, setProfile] = useState(false);
  const [logoutError, setLogoutError] = useState<unknown>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const signingOut = useRef(false);
  const profileRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!signingOut.current && me.error instanceof ApiError && me.error.status === 401) {
      client.clear();
      router.replace("/login?expired=1");
    }
  }, [me.error, client, router]);
  useEffect(() => {
    if (!drawer && !profile) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { setDrawer(false); setProfile(false); }
    }
    function onPointer(event: PointerEvent) {
      if (profile && event.target instanceof Node && !profileRef.current?.contains(event.target)) setProfile(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [drawer, profile]);
  async function logout() {
    signingOut.current = true;
    setLoggingOut(true);
    try {
      await api.logout();
      client.clear();
      window.location.replace("/login");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        client.clear(); window.location.replace("/login");
      } else { signingOut.current = false; setLogoutError(error); }
    } finally { setLoggingOut(false); }
  }
  const current = [...navigation, ...secondary].find(item => pathname.startsWith(item.href));
  const navLinks = (items: typeof navigation) => items.map(({ label, href, icon: Icon }) => (
    <Link key={href} href={href} title={label} onClick={() => { setDrawer(false); setProfile(false); }} className={`nav-link ${pathname.startsWith(href) ? "active" : ""}`}
      aria-current={pathname.startsWith(href) ? "page" : undefined}><Icon size={18} strokeWidth={1.7} /><span>{label}</span></Link>
  ));
  return <div className={`workspace ${collapsed ? "sidebar-collapsed" : ""}`}>
    {drawer && <button className="drawer-scrim" aria-label="Close navigation" onClick={() => setDrawer(false)} />}
    <aside className={`sidebar ${drawer ? "open" : ""}`}>
      <Link className="brand-link" href="/overview" aria-label="Liquidity overview"><Brand /></Link>
      <button className="mobile-close icon-button" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={19} /></button>
      <div className="workspace-label"><span className="workspace-icon"><Workflow size={18} /></span>
        <span className="workspace-label-copy"><strong>Research workspace</strong><small>Private workspace</small></span></div>
      <div className="nav-caption">WORKSPACE</div><nav aria-label="Workspace">{navLinks(navigation)}</nav>
      <div className="nav-caption secondary-caption">ACCOUNT</div><nav aria-label="Account">{navLinks(secondary)}</nav>
      <div className="sidebar-foot"><span className="live-dot" /> Research environment <span className="version">v1.0</span></div>
    </aside>
    <div className="workspace-main">
      <header className="topbar">
        <div className="breadcrumb"><button className="desktop-toggle icon-button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</button>
          <button className="menu-toggle icon-button" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Menu size={20} /></button>
          <span>Workspace</span><ChevronRight size={15} /><strong>{current?.label || "Workspace"}</strong></div>
        <div className="profile-wrap" ref={profileRef}><button className="profile-button" onClick={() => setProfile(!profile)} aria-expanded={profile}>
          <span className="avatar">{me.data?.username.slice(0, 2).toUpperCase() || "…"}</span>
          <span className="profile-name">{me.data?.username || "Account"}</span><ChevronDown size={15} /></button>
          {profile && <div className="profile-menu"><span className="muted">{me.data?.email}</span>
            <Link href="/settings" onClick={() => setProfile(false)}><Settings2 size={16} /> Profile settings</Link>
            <button onClick={logout} disabled={loggingOut}><LogOut size={16} />{loggingOut ? "Signing out…" : "Sign out"}</button></div>}
        </div>
      </header>
      <main className="content">
        {logoutError ? <ErrorNotice error={logoutError} /> : null}
        {me.isPending ? <Loading label="Verifying session" /> : me.isError ? <ErrorNotice error={me.error} retry={() => void me.refetch()} /> : children}
      </main>
    </div>
  </div>;
}
