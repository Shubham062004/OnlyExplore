# OnlyExplore authentication and plan security

The production site redirected from `onlyexplore.me` to `www.onlyexplore.me`. The home page returned HTTP 200, the anonymous admin page redirected, and the anonymous users API returned HTTP 401. The configured administrator’s sign-in returned HTTP 401 with the missing Turnstile site key error.

## Changes

- Password and administrator sign-in can connect to the database without the signup Turnstile settings. Set both Turnstile keys on the production deployment to enable the signup challenge. The public key is embedded at build time, so changes to that key require a rebuild. With both keys absent, signup uses the existing rate limit and contact verification. With one key present, password signup returns HTTP 503.
- With both keys set, the signup form submits a Turnstile token and the server checks Cloudflare’s response for the registration action and the configured hostname. Use the canonical production hostname in `NEXTAUTH_URL` and authorize that hostname on the widget.
- Mock email and SMS logs omit message contents. The profile verification route no longer logs codes. Its stored challenges are tied to the verification purpose, contact type, and exact destination.
- A password reset updates the password and consumes the token in one database operation. A simultaneous request using the same token is rejected.
- Updated Next.js to 15.5.29, NextAuth to 4.24.15, Mongoose to 9.13.4, and Handlebars to 4.7.10 within their existing major versions. Mongoose now uses the MongoDB 7.9 driver. [Next.js release notes](https://github.com/vercel/next.js/releases/tag/v15.5.29) [NextAuth release notes](https://github.com/nextauthjs/next-auth/releases/tag/next-auth%404.24.15) [Mongoose release notes](https://github.com/Automattic/mongoose/releases/tag/9.13.4)
- Updated the locked versions of cross-spawn, Protobuf.js, proxy-addr, and websocket-driver to clear their critical audit entries.
- This fix makes no database schema or migration changes. The existing Premium defaults, manual plan assignments, administrative authorization, and plan audit records remain in effect. See [User plan management](./USER_PLAN_MANAGEMENT.md) for the data model and admin endpoints.

## Dependency audit

`npm audit --omit=dev` went from 103 findings to 93. The final report contains zero critical, 22 high, 70 moderate, and one low finding. Remaining entries include Genkit’s dependency tree, Zod, and the PostCSS dependency shipped with Next.js. The audit suggests a Genkit downgrade and major upgrades for Next.js and Zod. Those changes need compatibility testing across the AI, validation, and rendering paths.

## Verification

The production build, TypeScript check, and integration suite passed. The suite built and ran Next.js against an isolated MongoDB instance, with both Turnstile keys absent and production environment validation enabled. It exercised sign-in for a password user and an administrator, signup defaults, anonymous and non-admin access denials, rejected role and plan updates, administrator plan changes and audit entries, post-downgrade re-login, legacy plan migration, contact verification, and concurrent consumption of a password-reset token. Google provisioning and duplicate-account handling used verified fixtures. Cloudflare validation used mocked responses.

To reproduce locally, point `PLAN_TEST_MONGOD` to the installed MongoDB executable and run `node --import tsx scripts/user-plans.integration.mjs --build`, followed by `npm run typecheck`.

## Remaining work

- The legacy profile contact-change route still needs a delivery implementation and an end-to-end delivery test. Its old logging-only code path did not send a message.
- The broader review of session contact updates, OTP storage, and the legacy two-factor setup routes requires a separate change with account recovery and login regression coverage. Automatic approval declined that rewrite because an authentication regression could lock users out.
- If codes or password-reset links were written to retained logs before this change, restrict access to those logs and review their retention.
