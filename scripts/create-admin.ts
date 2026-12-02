/**
 * Creates an HQ admin. The email and password are typed here; the password is never echoed, passed as an
 * argument or written to disk.
 *   npm run admin:create -- local | staging | production
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { getPlatformProxy } from "wrangler";
import { createHqAdmin, emailInput } from "../server/auth/bootstrap";
import { createDb } from "../server/db";

const target = process.argv[2];
if (target !== "local" && target !== "staging" && target !== "production") {
  console.error("usage: npm run admin:create -- local | staging | production");
  process.exit(1);
}
if (!process.stdin.isTTY) {
  console.error("run this in an interactive terminal");
  process.exit(1);
}

let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });
const ask = (question: string, secret = false) =>
  new Promise<string>((resolve) => {
    // readline redraws its own prompt and erases anything written before it, so only the muted
    // password prompt is written by hand.
    if (secret) process.stdout.write(question);
    muted = secret;
    rl.question(secret ? "" : question, (answer) => {
      if (secret) process.stdout.write("\n");
      muted = false;
      resolve(answer);
    });
  });

let email = await ask(`Admin email (${target}): `);
while (!emailInput.safeParse(email).success) {
  console.log("that is not an email address, try again");
  email = await ask(`Admin email (${target}): `);
}
const password = await ask("Password, 12 characters or more (hidden): ", true);
const repeated = await ask("Repeat the password: ", true);
rl.close();
if (password !== repeated) {
  console.error("the two passwords differ; nothing was changed");
  process.exit(1);
}

// A deployed database is reached through a throwaway copy of the config with its D1 binding marked remote,
// so the committed config never points local development at production.
const config = "wrangler.create-admin.tmp.jsonc";
const source = readFileSync("wrangler.jsonc", "utf8").replace(
  /("database_name": "shrouk-production"[^}]*?"migrations_dir": "db\/migrations")(\s*\})/,
  '$1, "remote": true$2',
);
writeFileSync(config, source);
try {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: config,
    environment: target === "local" ? undefined : target,
  });
  try {
    console.log(
      `created HQ admin ${await createHqAdmin(createDb(proxy.env.DB), email, password)} on ${target}`,
    );
  } finally {
    await proxy.dispose();
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  rmSync(config, { force: true });
}
