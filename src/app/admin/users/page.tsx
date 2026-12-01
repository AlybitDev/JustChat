import { UsersManager } from "@/components/admin/users-manager";
import { listModelsForAdmin, listUsersForAdmin } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";

export default async function AdminUsersPage() {
  await requireAdminPage();
  const [users, models] = await Promise.all([listUsersForAdmin(), listModelsForAdmin()]);
  return <UsersManager models={models} users={users} />;
}
