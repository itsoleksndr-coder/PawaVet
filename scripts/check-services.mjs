import "dotenv/config";
const required = {
  database: ["DATABASE_URL"],
  ai: ["OPENAI_API_KEY"],
  email: ["RESEND_API_KEY","PASSWORD_RESET_FROM","REMINDER_FROM_EMAIL"],
  sms: ["TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM_NUMBER"],
  telemedicine: ["TELEMED_ROOM_BASE_URL"],
  billing: ["STRIPE_SECRET_KEY","STRIPE_PRICE_ID","STRIPE_OWNER_PRICE_ID","STRIPE_WEBHOOK_SECRET","APP_URL"],
  mfa: ["MFA_ENCRYPTION_KEY"],
};
let missing = false;
for (const [name, keys] of Object.entries(required)) {
  const absent = keys.filter(k => !process.env[k]?.trim());
  missing ||= absent.length > 0;
  console.log(name + ": " + (absent.length ? "missing " + absent.join(", ") : "variables present; provider NOT verified"));
}
console.log("Reminder worker: " + (process.env.REMINDERS_WORKER_ENABLED === "true" ? "enabled" : "disabled"));
console.log("No credentials printed, no messages sent, no transactions created.");
if (missing) process.exitCode = 1;
