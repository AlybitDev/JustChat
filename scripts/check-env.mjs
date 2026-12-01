const required = ["DATABASE_URL", "AUTH_SECRET", "ENCRYPTION_KEY"];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

const key = Buffer.from(process.env.ENCRYPTION_KEY, "base64");
if (key.length !== 32) {
  console.error("ENCRYPTION_KEY must be a 32-byte base64 value.");
  process.exit(1);
}

console.log("Environment check passed.");
