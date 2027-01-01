import { ResearchList } from "@/components/workspace-pages";
export default async function Page({ searchParams }: { searchParams: Promise<{ version?: string }> }) {
  const version = (await searchParams).version;
  return <>{version && /^[\da-f-]{36}$/i.test(version) && <div className="notice">Selected strategy version: {version}. Backtest submission is planned for the next workflow milestone.</div>}
    <ResearchList kind="backtests" /></>;
}
