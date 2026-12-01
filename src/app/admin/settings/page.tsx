import { SettingsForm } from "@/components/admin/settings-form";
import { getSettings } from "@/lib/settings";
import { requireAdminPage } from "@/lib/auth/session";

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const settings = await getSettings();

  return (
    <SettingsForm
      initial={{
        invitesEnabled: settings.invitesEnabled,
        maxContextTokens: settings.maxContextTokens,
        maxImagesPerMessage: settings.maxImagesPerMessage,
      }}
    />
  );
}
