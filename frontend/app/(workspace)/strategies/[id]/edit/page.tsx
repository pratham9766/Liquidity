import { EditStrategy } from "@/components/strategy-lab";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditStrategy id={(await params).id} />;
}
