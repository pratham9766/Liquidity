import { BacktestWorkspace } from "@/components/backtest-workspace";
export default async function Page({ searchParams }: { searchParams: Promise<{ version?: string }> }) {
  const version = (await searchParams).version;
  return <BacktestWorkspace initialVersion={version && /^[\da-f-]{36}$/i.test(version) ? version : ""} />;
}
