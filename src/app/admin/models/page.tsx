import { ModelsManager } from "@/components/admin/models-manager";
import { listModelsForAdmin, listProvidersWithCounts } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";

export default async function AdminModelsPage() {
  await requireAdminPage();
  const [models, providers] = await Promise.all([listModelsForAdmin(), listProvidersWithCounts()]);

  return <ModelsManager models={models} providers={providers} />;
}
