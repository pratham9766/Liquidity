import { AuthScreen } from "@/components/auth-screen";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const params = await searchParams;
  return <AuthScreen mode="login" expired={params.expired === "1"} />;
}
