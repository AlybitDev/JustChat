import { loadEnvFile } from "node:process";
import readline from "node:readline";

import { hash } from "@node-rs/argon2";
import postgres from "postgres";

for (const file of [".env.local", ".env"]) {
  try {
    loadEnvFile(file);
  } catch {
    // Env files are optional; the container supplies variables directly.
  }
}

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const force = process.argv.includes("--force");

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.resume();
    if (stdin.isTTY) stdin.setRawMode(true);
    let value = "";

    const cleanup = () => {
      if (stdin.isTTY) stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", onData);
    };

    const onData = (chunk) => {
      for (const char of chunk.toString()) {
        if (char === "\u0003") {
          cleanup();
          process.stdout.write("\n");
          process.exit(130);
        }
        if (char === "\r" || char === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        value += char;
        process.stdout.write("*");
      }
    };

    stdin.on("data", onData);
  });
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const email = (argValue("--email") || (await ask("Admin email: "))).trim().toLowerCase();
const name = (argValue("--name") || (await ask("Admin name: "))).trim();
const password = argValue("--password") || (await askHidden("Admin password (min 12 chars): "));

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Enter a valid email address.");
  process.exit(1);
}
if (!name) {
  console.error("An admin name is required.");
  process.exit(1);
}
if (password.length < 12) {
  console.error("Use a password with at least 12 characters.");
  process.exit(1);
}

const client = postgres(databaseUrl, { max: 1 });

try {
  const [existingAdmin] = await client`
    select id from users where role = 'admin' limit 1
  `;

  if (existingAdmin && !force) {
    console.error("An admin already exists. Use --force to add or reset another admin.");
    process.exit(1);
  }

  const passwordHash = await hash(password);
  const [existingUser] = await client`
    select id from users where email = ${email} limit 1
  `;

  if (existingUser) {
    await client`
      update users
      set name = ${name}, password_hash = ${passwordHash}, role = 'admin', updated_at = now()
      where id = ${existingUser.id}
    `;
    console.log(`Promoted ${email} to admin.`);
  } else {
    await client`
      insert into users (name, email, password_hash, role)
      values (${name}, ${email}, ${passwordHash}, 'admin')
    `;
    console.log(`Created admin ${email}.`);
  }
} finally {
  await client.end();
}
