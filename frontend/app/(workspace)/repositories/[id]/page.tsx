import { RepositoryDetail } from "@/components/repositories";
export default async function RepositoryPage({ params }: { params: Promise<{ id: string }> }) {
  return <RepositoryDetail id={(await params).id} />;
}
