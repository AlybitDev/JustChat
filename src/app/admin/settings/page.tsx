import { SettingsForm } from "@/components/admin/settings-form";
import { getSettings } from "@/lib/settings";

export default async function AdminSettingsPage() {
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
