import { ProvidersManager } from "@/components/admin/providers-manager";
import { listProvidersWithCounts } from "@/lib/admin/queries";

export default async function AdminProvidersPage() {
  const providers = await listProvidersWithCounts();
  return <ProvidersManager providers={providers} />;
}
