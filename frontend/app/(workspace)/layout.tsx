import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  if (!jar.get("liquidity_refresh")) redirect("/login");
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
