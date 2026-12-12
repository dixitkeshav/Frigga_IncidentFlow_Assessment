# IncidentFlow historical verification record

This document preserves an earlier review when the Atlas connection failed. The issue was
resolved. For current results, see the [verification matrix](verification-matrix.md) and
[testing report](testing-report.md). The failure counts below describe that earlier run.

Reviewed on 12 December 2026 against Frigga Cloud's Software Developer Intern assessment and the approved 72-hour plan. Scope is the working tree based on `fc1af72`, including local review changes. No deployment or submission was attempted.

**52 tests passed and one failed.** The failing Atlas scenario stopped at DNS resolution before its database assertions. There were no skips in the full run. Pass applies only to the check named in each row. Blocked means an external prerequisite prevented verification. Partial means some acceptance evidence remains outstanding.

## Verification matrix

| Requirement                                        | Implementation                                            | Executed evidence and result                                                                                                           | Limitation                                                                                                        |
| -------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Practical problem, features and team workflow      | README, client/src/App.jsx                                | Pass · Reviewed scope and ran the responder walkthrough                                                                                | Test data in walkthrough                                                                                          |
| MERN architecture                                  | client/src, server/app.js, server/db.js, server/incidents | Pass · Production bundle, Express routing and model imports exercised                                                                  | Live persistence evaluated separately                                                                             |
| Fresh installation                                 | package.json, package-lock.json                           | Blocked · Isolated npm ci lacked cached sift 17.1.4 and the registry lookup failed                                                     | Existing install used for checks                                                                                  |
| React dashboard, filters, counts and pagination    | incidents/Dashboard.jsx, server/incidents/query.js        | Pass · Client and service tests for search, paging, cancellation and aggregation shape                                                 | No Atlas query timing or actual aggregation verification                                                          |
| Create, edit, assign, detail, history              | client/src/incidents, server/incidents                    | Partial · Creation, stale edits, details and timeline tests passed                                                                     | Live assignment and concurrent writes blocked                                                                     |
| Lifecycle and reasons                              | server/incidents/transitions.js, Detail.jsx               | Pass · All 16 pairs and responder create, investigate, resolve and reopen scenario                                                     | Browser fetch simulated                                                                                           |
| Login, logout and session rotation                 | server/auth, server/middleware/session.js                 | Pass · In-process tests for invalid credentials, revocation, cookie flags, rotation, throttling and logout                             | Memory store and simulated TLS                                                                                    |
| CSRF, team and role boundaries                     | server/middleware/access.js, csrf.js                      | Pass · Origin, session token, Viewer denial and scoped lookups tested                                                                  | Live two-team access and persistence require Atlas                                                                |
| API contracts and errors                           | server/app.js, controllers, middleware/errors.js          | Partial · In-process checks for 200, 204, 400, 401, 403, 404, 413, 415, 422 and 429                                                    | Real 201, replay 200, conflicts and rollback 500 blocked. Outage 503 mapping reviewed only                        |
| MongoDB, topology and indexes                      | server/db.js, models, scripts/check-db.js                 | Fail · npm run check:db returned DNS refusal                                                                                           | No live index or commit/abort confirmation                                                                        |
| Duplicate requests, atomic writes and history      | server/incidents/service.js, server/tests/api.test.js     | Partial · Model doubles verified version checks, session reuse and duplicate-key handling                                              | Live race and rollback assertions did not run                                                                     |
| Demo accounts, eight fixtures and reseed safety    | server/scripts/seed.js                                    | Partial · Simulated transition audit failure propagated from one transaction                                                           | Seed not run. Confirm two runs in an isolated demo database                                                       |
| Loading, empty, network and retry states           | client/src/api.js, incidents/Form.jsx, Dashboard.jsx      | Pass · jsdom tests for error, retry, empty state, pending storage and stale requests                                                   | Memory-only retry cannot survive leaving the page                                                                 |
| Accessibility and responsive design                | client/src/styles.css, ui.jsx, App.jsx                    | Partial · Label, keyboard focus and navigation assertions passed                                                                       | Chrome failed to launch. No visual or screen-reader certification                                                 |
| Maintainability, conventions and dependency checks | eslint.config.js, vite.config.js, lockfile                | Pass · npm run lint, npm run format:check, git diff --check and dependency tree inspection                                             | npm flagged ESLint 9 as deprecated. Reassess before future upgrades                                               |
| Tests and debugging                                | checks/rules.test.js, server/tests, client/src/tests      | Fail · npm test exited 1. Rules 24 passed, React 16 passed, HTTP 7 passed, service 5 passed, Atlas 1 failed                            | api.test.js skips when TEST_MONGODB_URI is absent                                                                 |
| Production build and SPA deep links                | vite.config.js, server/app.js, dist                       | Pass · npm run build transformed 46 modules. In-process checks returned HTML on four UI routes and JSON on three API routes            | Existing dependencies and temporary memory sessions                                                               |
| Startup, HTTPS and deployment                      | server/config.js, index.js, middleware/session.js         | Fail · npm start stopped at Atlas DNS                                                                                                  | No hosted verification or deployment. Deployment is outside the original submission requirement                   |
| Vulnerability review                               | package-lock.json, development log                        | Blocked · Both npm audits failed at registry DNS. Reviewed versions for four named advisories                                          | No current audit total                                                                                            |
| Git hygiene and credential exposure                | .gitignore, .env.example, history, compiled assets        | Pass · Ignore rules, blank example secrets, history and asset pattern checks executed                                                  | Pattern scan only. A local one-byte check:db file is unrelated and excluded from the intended changes             |
| Placeholders, hardcoded records and skipped tests  | server, client/src, checks                                | Reviewed · Searched for TODOs, mock usage, fixtures, skips and focused tests                                                           | Static review found simulated records in tests, demo and seed data. Production UI uses /api/v1                    |
| README and demonstration                           | README.md, docs/demo.html                                 | Pass · Checked setup, API walkthrough, design and four captured React views. jsdom verified four steps and retained resolution history | Static demo with simulated responses                                                                              |
| Code0 experience and independent understanding     | README.md, docs/codezero-development-log.md               | Partial · Four activities describe rationale, checks and outcomes                                                                      | Owner confirmed local success. Specific independent checks and explanation remain for the owner                   |
| Public GitHub repository and submission link       | origin, code0/incidentflow-final                          | Blocked · Local tracking ref matches base commit. Anonymous GitHub lookup failed at DNS                                                | Local review changes are unpublished. Confirm anonymous access, default branch and submission deadline separately |

## Priority findings and fixes

- **Critical:** No confirmed critical defect in this review. This is not a clean vulnerability audit.
- **High:** Logout previously required active membership, preventing disabled users from destroying existing sessions. Logout now retains the origin and CSRF checks and destroys the session independently of membership. The regression test re-enables the account and checks the old session stays invalid. Live database verification, a reproducible clean install, registry audit and public access remain release or submission checks.
- **Medium:** Storage exceptions prevented creation. In-memory recovery now retains the key across retries. A rejected write after role demotion now switches the UI to read-only. Login and incident writes consistently require JSON. Previously a seed interruption could commit only part of a fixture. New fixture writes now share one transaction with all planned history. Pre-existing records are preserved.
- **Low:** Full final history pages offered a spurious Older action. The client now checks the last event version. Removed unused Tailwind tooling and jest-dom. The current UI uses plain CSS. Keep the MongoDB and Testing Library peer dependencies. Team-wide literal search and deep paging should be measured with representative data before adding indexes. Login throttling is process-local.

## Reproduce locally

Use a connected development machine and the reviewed files. Follow the README for Node and environment setup. Use an isolated development replica set, never production. Set NODE_ENV=development, APP_ORIGIN=http://localhost:3000, PORT=3000, a named incidentflow_demo database and a separate incidentflow_test database. Supply the two distinct demo passwords and session secret privately.

```sh
npm ci
npm ls mongodb mongoose connect-mongo minimatch
npm audit
npm audit --omit=dev
npm run lint
npm run format:check
npm run check:db
npm test
npm run build
npm run seed
npm run seed
npm start
```

Check each exit status. The full run should include 24 Node tests and 29 Vitest tests including the Atlas scenario. Check for skips. On a clean demo database verify eight incidents, unchanged IDs and unchanged history counts after reseeding.

In a second terminal check the SPA, unauthenticated API and public repository. Expected responses are 200 HTML, 401 JSON and a public GitHub repository with the intended default branch.

```sh
curl -i http://localhost:3000/incidents/new
curl -i http://localhost:3000/api/v1/auth/me
curl -fsS https://api.github.com/repos/dixitkeshav/Frigga_IncidentFlow_Assessment | jq '{private,default_branch,html_url}'
git status -sb
git ls-remote --symref origin HEAD
```

Follow the [manual verification steps](codezero-development-log.md#local-verification) and [API walkthrough](../README.md#api-walkthrough). Check real browser refresh, two-team authorization, two-tab conflicts, offline retries, narrow screens, keyboard navigation and TLS cookies. Open the final repository link signed out before submission.
