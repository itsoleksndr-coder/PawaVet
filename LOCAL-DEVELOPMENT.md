# PawaVet: independent development and preview

The React/TypeScript/Express project runs with Node.js 22+ and an embedded PostgreSQL-compatible development database (PGlite). Railway is not required for development. Use synthetic records only in this pilot. Do not publish the preview as a production clinical service.

From a fresh GitHub checkout on macOS or an existing IDX/Firebase Studio workspace:

1. Run `npm ci`.
2. Run `node scripts/setup-local.mjs` once. Enter the pilot administrator email and names. Save the generated password privately; the MFA key remains in the ignored .env file. The script refuses existing data/configuration and never provisions a hosted database.
3. Run `npm run dev`. On a Mac, open http://localhost:3000. In an existing IDX workspace, rebuild the environment if prompted and open its Web preview. Do not share the preview publicly; use synthetic records only.
4. Enroll an authenticator on first sign-in; save the recovery codes. Run `npm run verify` with Playwright Chromium installed to check the application.

If a workspace already has an .env or database, preserve it and follow the manual setup in README instead. Never commit the .env or clinic data.

Google disabled new Firebase Studio workspaces on June 22, 2026 and will retire the service on March 22, 2027. This repository remains usable outside IDX, including a normal local editor on macOS.

For real clinics, configure persistent PostgreSQL, HTTPS, secure secrets, verified backups, approved telemedicine, SMS/email and AI providers, and billing verification. Local preview does not activate those external services or create a public site. No subscription or hosted service is required by these development instructions.

## Provider configuration and owner billing

For an IDX preview, set PAWAVET_PREVIEW_ORIGIN to the exact trusted preview HTTPS origin before running the initial setup. For an existing .env, update APP_URL manually to the exact origin, preserving secrets and database. Do not use a wildcard origin.

Run `node scripts/check-services.mjs` to identify missing variable names without printing secrets or sending requests. This is only a configuration check. Owner checkout requires STRIPE_OWNER_PRICE_ID (499 USD cents, monthly); clinic checkout retains STRIPE_PRICE_ID (25000 USD cents). Owner billing belongs to the authenticated, clinic-linked user, not the clinic or other owners. Existing owner access remains unchanged; premium benefits and standalone registration are not implemented by this change. Do not enable live checkout or advertise premium benefits until defined and verified. No emergency intake is gated on the owner subscription.

Use a dedicated test account and synthetic records to verify provider replies, email/SMS delivery, authorized telemedicine access, signed Stripe webhook confirmation and cancellation. Real providers need their own credentials and verified senders. Production requires HTTPS, persistent PostgreSQL and backup/restore testing. Never commit secrets.

## Owner self-service and Plus

A standalone owner receives a private non-clinical workspace. Public signup uses a one-time email verification token before account creation and still requires MFA on first login. Set OWNER_SIGNUP_ENABLED=true only after verified Resend sender, HTTPS APP_URL and published terms/privacy. For an isolated localhost development database only, OWNER_SIGNUP_LOCAL_TEST=true supports synthetic addresses ending in .test. Never use that path for real users. Run npm run db:migrate before starting an existing workspace with this change.

Free: private pet profiles (up to 100), MFA, and account management. Plus ($4.99/month): personal care calendar with dated tasks per pet, completion tracking and history. Creation/completion require a server-verified active subscription; existing tasks remain readable after expiration. Visits, urgent care, paid teleconsultations and automated delivery are not included. Independent owner workspaces are not linked to a clinic and cannot submit requests to an imaginary clinic. Linking an existing verified clinic record requires a separate authorized workflow; do not collect payment until provider, test-mode and business checks pass.
