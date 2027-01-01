import { BacktestResult } from "@/components/backtest-result";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <BacktestResult id={(await params).id} />;
}
