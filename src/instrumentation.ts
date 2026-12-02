export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { ensureConfigSynced } = await import("@/lib/config");
  try {
    await ensureConfigSynced();
  } catch (error) {
    console.error(
      "[config]",
      error instanceof Error ? error.message : "Could not load the deployment configuration",
    );
  }
}
