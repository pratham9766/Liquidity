import { StrategyBuilder } from "@/components/strategy-builder";
export default async function Page({ searchParams }: { searchParams: Promise<{ repository?: string }> }) {
  const value = (await searchParams).repository;
  return <StrategyBuilder repository={value && /^[\da-f-]{36}$/i.test(value) ? value : undefined} />;
}
