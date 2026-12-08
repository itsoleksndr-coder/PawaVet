import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

if (Number(process.versions.node.split(".")[0]) < 22) {
  throw new Error("Node.js 22 or newer is required.");
}
if (existsSync(".env") || existsSync(".local-db") || process.env.DATABASE_URL || process.env.LOCAL_DATABASE_PATH || process.env.RAILWAY_ENVIRONMENT || process.env.NODE_ENV === "production") {
  throw new Error("Existing data, environment configuration or hosted environment detected. Refusing to overwrite or provision it.");
}
if (!existsSync("node_modules")) throw new Error("Run npm ci first.");
const rl = createInterface({ input: stdin, output: stdout });
let email, name, clinic;
try {
  email = (await rl.question("Pilot administrator email: ")).trim().toLowerCase();
  name = (await rl.question("Administrator name: ")).trim();
  clinic = (await rl.question("Synthetic clinic name: ")).trim();
} finally { rl.close(); }
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || !clinic) {
  throw new Error("Enter a valid email and nonempty names.");
}
const key = randomBytes(32).toString("base64");
const password = randomBytes(24).toString("base64url");
const settings = {
  NODE_ENV: "development",
  OWNER_SIGNUP_LOCAL_TEST: "true",
  DATABASE_URL: "",
  APP_URL: process.env.PAWAVET_PREVIEW_ORIGIN || "http://localhost:3000",
  LOCAL_DATABASE_PATH: ".local-db",
  MFA_ENCRYPTION_KEY: key,
  BILLING_ENFORCED: "false",
  BILLING_LAUNCH_APPROVED: "false",
  STRIPE_BILLING_MODE: "test",
  REMINDERS_WORKER_ENABLED: "false",
  VITE_ENABLE_ANALYTICS: "false",
};
writeFileSync(".env", Object.entries(settings).map(([k,v]) => k+"="+v).join("\n")+"\n", { flag: "wx", mode: 0o600 });
const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/provision.ts"], {
  env: { ...process.env, ...settings, ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: name, CLINIC_NAME: clinic },
  stdio: "inherit",
});
if (result.status !== 0) {
  console.error("Provisioning did not report success. Local files were retained; inspect before retrying. Do not delete existing data blindly.");
  process.exit(1);
}
console.log("Pilot login:", email);
console.log("One-time initial password (store privately):", password);
console.log("Keep .env private and back up its MFA key. Start npm run dev; enroll TOTP at first sign-in.");
