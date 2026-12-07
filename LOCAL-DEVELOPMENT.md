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
