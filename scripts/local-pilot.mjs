import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
process.umask(0o077);
const dir = join(homedir(), ".pawavet-local-pilot");
mkdirSync(dir, { recursive: true, mode: 0o700 });
const key = join(dir, "mfa.key");
try {
  writeFileSync(key, randomBytes(32).toString("base64"), { flag: "wx", mode: 0o600 });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
const env = {
  PATH: process.env.PATH, HOME: homedir(), NODE_ENV: "development",
  DOTENV_CONFIG_PATH: "/dev/null", APP_URL: "http://localhost:3000",
  PORT: "3000", LOCAL_DATABASE_PATH: join(dir, "postgres"),
  MFA_ENCRYPTION_KEY: readFileSync(key, "utf8"),
  OWNER_SIGNUP_LOCAL_TEST: "true", PAWAVET_LOCAL_PILOT: "1"
};
if (Buffer.from(env.MFA_ENCRYPTION_KEY, "base64").length !== 32)
  throw new Error("Invalid local MFA key. Restore the original mfa.key file.");
function run(file) {
  const result = spawnSync(process.execPath, ["--import", "tsx", file], { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run("scripts/migrate.ts");
console.log("Local pilot only. Open http://localhost:3000 after startup and register with a synthetic address ending in .test.");
run("server.ts");
