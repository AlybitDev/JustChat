import { ProvidersManager } from "@/components/admin/providers-manager";
import { listProvidersWithCounts } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";

export default async function AdminProvidersPage() {
  await requireAdminPage();
  const providers = await listProvidersWithCounts();
  return <ProvidersManager providers={providers} />;
}
