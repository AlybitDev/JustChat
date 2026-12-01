import { ModelsManager } from "@/components/admin/models-manager";
import { listModelsForAdmin, listProvidersWithCounts } from "@/lib/admin/queries";

export default async function AdminModelsPage() {
  const [models, providers] = await Promise.all([listModelsForAdmin(), listProvidersWithCounts()]);

  return <ModelsManager models={models} providers={providers} />;
}
