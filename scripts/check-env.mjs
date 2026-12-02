import { statSync } from "node:fs";
import path from "node:path";

const required = ["DATABASE_URL", "AUTH_SECRET", "ENCRYPTION_KEY"];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

const configPath = path.resolve(
  process.env.JUSTCHAT_CONFIG || path.join(process.cwd(), "justchat.toml"),
);
let configIsFile = false;
try {
  configIsFile = statSync(configPath).isFile();
} catch {
  // Report the same actionable message for a missing file or directory.
}

if (!configIsFile) {
  console.error(
    `Missing deployment configuration at ${configPath}. Copy justchat.example.toml to justchat.toml and try again.`,
  );
  process.exit(1);
}

if (process.env.POSTGRES_PASSWORD === "justchat") {
  console.error("Change POSTGRES_PASSWORD from the default value before starting the container.");
  process.exit(1);
}

const key = Buffer.from(process.env.ENCRYPTION_KEY, "base64");
if (key.length !== 32) {
  console.error("ENCRYPTION_KEY must be a 32-byte base64 value.");
  process.exit(1);
}

console.log("Environment check passed.");
