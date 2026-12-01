import { UsersManager } from "@/components/admin/users-manager";
import { listModelsForAdmin, listUsersForAdmin } from "@/lib/admin/queries";

export default async function AdminUsersPage() {
  const [users, models] = await Promise.all([listUsersForAdmin(), listModelsForAdmin()]);
  return <UsersManager models={models} users={users} />;
}
