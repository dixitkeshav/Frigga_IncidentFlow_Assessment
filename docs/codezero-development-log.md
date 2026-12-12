# IncidentFlow development log

## Final review

See the [verification matrix](verification.md) for the latest test counts, remaining risks and local reproduction commands. The following four activities describe work assisted by Code0 in VS Code. The project owner reported a working local run after Activity 4. The specific checks below are reproducible engineering evidence. No individual manual steps are attributed to the owner without confirmation.

## Activity 1 — planning

Code0 helped narrow the problem to team incident triage with an auditable status history. The approved plan used one Express application and a same-origin React client. A single database transaction can therefore update the incident and record its history. The alternative of separate services would introduce coordination work for this small workflow.

Review evidence: the user approved the plan. The application boundary can be checked in `server/app.js` and `server/index.js`. The former composes routes without opening a port, and the latter waits for database readiness. The final review exercised the built HTML and API routes in-process.

## Activity 2 — API and MongoDB integration

Code0 helped implement team-scoped queries, session and CSRF middleware, the transition graph and versioned writes. The client supplies the version it saw. A conditional update checks that version again so a competing edit cannot silently overwrite a change. The creation key handles the separate case where the browser lost the response to a successful POST.

Review evidence: the rules suite exercises all 16 status pairs. The service suite checks the team and version predicate and the transaction session passed to audit writes. The live concurrency and rollback scenario remains dependent on Atlas. See the matrix for its actual outcome.

## Verification history — 12 December 2026

The separate CodeZero run below records what could be reproduced during Activity 4.

The updated dependency tree passes `npm ls mongodb mongoose connect-mongo`. Lint, formatting and the production build passed. Deployment has not started and requires separate approval.

## Activity 3 — React frontend

Code0 helped connect the dashboard and forms to the actual API. The [offline demo](demo.html) captures the rendered interface from the responder workflow test with simulated responses.

The working tree on `code0/incidentflow-final` contains the Vite/React client, shared API and UI helpers, session restoration, sign-in, dashboard, filters, creation, editing, detail, transitions and paged history. The client uses the same-origin Express API. Express serves the production build and SPA deep links separately from API errors.

The original client suite passed 7 tests using simulated API responses. The backend rule suite passed 21 tests. Lint, formatting and the Vite build passed. In-process Express checks with a temporary memory session store returned HTML for four application routes and JSON for the session, CSRF and unknown API routes. The Atlas test failed during DNS lookup. These checks did not establish a working live database or hosted application.

## Activity 4 — testing and debugging

Code0 helped reproduce malformed requests, session failures and retry errors. Regression tests checked the before-and-after behavior. The original counts below are retained for traceability.

### Evidence and workflow trace

The original CodeZero graph lookup had no indexed match. The workflow trace used the working tree. The implementation was subsequently committed at `fc1af72`. Final review changes are local until committed and pushed.

| Workflow            | React and API contract                                                                                                                                                                                 | Express and persistence                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Startup and session | App.jsx restores GET /auth/me. api.js requests GET /auth/csrf, supplies the token on writes, expects {user, csrfToken} at login and 204 on logout.                                                     | server/index.js validates config, connects and checks indexes and transactional reads before listening. app.js mounts middleware under /api/v1. session.js uses connect-mongo. csrf.js checks origin and token. auth/routes.js throttles login. controller.js validates, regenerates and saves the session. service.js checks scrypt against User. access.js reloads the active user by ID and team. |
| Browse              | Dashboard.jsx sends URL filters to GET /incidents and maps items, total, active, byStatus, bySeverity, page and limit. GET /responders returns active responder names and IDs.                         | incidents/routes.js authenticates. controller.js calls validation.js and query.js. Team scope and literal search precede sorting and aggregation on Incident. Only items are paginated.                                                                                                                                                                                                              |
| Create              | Form.jsx posts title, description, severity and nullable assigneeId with Idempotency-Key. It retains the pending draft per team and user for retries.                                                  | The responder guard precedes controller validation. service.js checks the assignee and normalized hash, writes Incident and Event together, and looks up duplicate-key winners outside the failed transaction. New creates return 201, matching retries 200, conflicting retries 409.                                                                                                                |
| Edit and transition | Form.jsx sends changed fields plus expectedVersion by PATCH. Detail.jsx reads allowedActions, submits target, reason and expectedVersion to POST /incidents/:id/transitions and reloads after success. | service.js checks team, version, assignments and resolved locks. transitions.js enforces allowed edges and reasons. The update predicate includes team, ID and version. Event is inserted in the same transaction. Reopening clears resolvedAt while history preserves its previous value.                                                                                                           |
| Detail and activity | Detail.jsx consumes one document and the array from GET /incidents/:id/events.                                                                                                                         | Team-scoped lookup precedes history. Event results are newest first. Incident has a unique team/reporter/key index and Event a unique incident/version index. errors.js returns a safe code, message, optional field and request ID.                                                                                                                                                                 |

### Defects and changes

- `client/src/App.jsx` and `client/src/incidents/Form.jsx` now remove the current user's pending draft after explicit logout and validate recovered data before rendering. Previously a malformed object could crash the form and a signed-out user's draft stayed in tab storage. Network failures still preserve the retry key.
- `server/app.js` rejects insecure production requests before session handling. A misconfigured TLS proxy could otherwise return a token without delivering its Secure session cookie. `server/auth/controller.js` distinguishes unsupported login content types (415) from invalid JSON (400) and invalid fields (422).
- `server/incidents/validation.js` now requires a scalar UUID with a valid version and variant. The original grouping-only expression accepted all-zero values and coerced arrays.
- `client/src/incidents/Dashboard.jsx` now exposes the API's ascending update sort. `client/src/styles.css` allows narrow search and summary containers to shrink and wrap. The layout was reviewed in source. Headless Chrome exited before visual checks could run.

### CodeZero verification record

| Suite                               | Result                     | Scope                                                                                                                                                                                                                                                                  |
| ----------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| checks/rules.test.js                | 24 passed                  | All status pairs, reasons, timestamps, CSRF, configuration, validation boundaries and diagnostics                                                                                                                                                                      |
| client/src/tests/App.test.jsx       | 12 passed                  | React and jsdom with simulated fetch. Includes keyboard focus, pagination, loading, cancelled requests, logout cleanup, damaged drafts and lost-response recovery                                                                                                      |
| server/tests/http.test.js           | 6 passed                   | Real Express parsing, routing, session regeneration, cookie flags, logout, CSRF, membership, Viewer restrictions and errors. Uses synthetic sockets, memory sessions and model doubles                                                                                 |
| server/tests/service.test.js        | 4 passed                   | Query shape, version and team predicates, audit failure propagation, duplicate-key replay and losing write race with model doubles                                                                                                                                     |
| server/tests/api.test.js            | 1 failed before assertions | Atlas SRV lookup returned ECONNREFUSED. Expanded real integration scenario covers indexes, cross-team reads and writes, duplicate creation, concurrent edits and transitions, rollback on create/edit/transition, reason requirements, reopen history and role changes |
| Lint, Prettier and production build | Passed                     | Vite transformed 46 modules. No deployment performed                                                                                                                                                                                                                   |
| Database probe and startup          | Failed                     | DNS refusal before connection, including outside the sandbox. No demo seeding performed                                                                                                                                                                                |

The CodeZero run recorded 46 passes and one DNS failure before the Atlas assertions ran. Added 18 independently counted tests and extended the existing integration scenario. Double-based tests do not prove MongoDB isolation, durable cookies, transaction rollback or concurrency. Real browser reflow, assistive technology, TLS termination and hosted behavior remain unverified.

### Dependency review and follow-up

The earlier tree paired connect-mongo 5.1.0 with an unsupported root driver 7.10.0. Mongoose 8.24.13 separately loaded driver 6.20.0. Cached advisory data associated three critical entries with the driver and its dependents.

The current `package.json`, lockfile and installed tree agree. connect-mongo 6.0.0 uses mongodb 7.10.0, and Mongoose 9.13.4 uses mongodb 7.9.1. The earlier peer conflict is resolved. Both installed drivers are outside the affected ranges in the reviewed [SRV validation](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c), [timeout](https://github.com/advisories/GHSA-77w5-j825-v4qm) and [OIDC](https://github.com/advisories/GHSA-c5cf-gf4q-92vj) advisories.

Both npm audit commands returned ENOTFOUND for registry.npmjs.org in CodeZero. A current vulnerability count remains unconfirmed here. The lockfile still includes minimatch 3.1.5 through development tooling. The [published glob advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) lists versions from 7.0.0 to below 11.0.1, excluding this installed version.

- Login throttling is per process. A multi-instance rollout needs a shared limit. Production must use one HTTPS origin with a verified trusted proxy hop count and a transaction-capable MongoDB deployment.

### Local verification

Use Node 22.13+ on the 22.x line or Node 24. Use a development replica set with an explicit incidentflow_demo database and a separate incidentflow_test database. Configure .env from .env.example with distinct demo passwords and a random session secret. Keep credentials private. The database probe builds indexes and creates and removes temporary collections in an isolated probe database. The integration test creates and cleans up its own team fixtures.

To reproduce the checks on a connected machine, install the locked versions and inspect both the full and production dependency trees.

```sh
npm ci
npm ls mongodb mongoose connect-mongo
npm audit
npm audit --omit=dev
```

Review any audit findings before release. Check all nested driver versions. Run these checks locally with the dedicated test URI present. A skipped Atlas scenario is not a pass.

```sh
npm run lint
npm run format:check
npm run check:db
npm test
npm run build
npm run seed
npm run seed
npm start
```

Use NODE_ENV=development, APP_ORIGIN=http://localhost:3000 and PORT=3000 for the local build. On a fresh demo database confirm both seed runs retain eight incident IDs and unchanged history counts. Follow the README curl walkthrough.

1. In separate browser profiles, sign in as Viewer and Responder. Reload a protected URL, sign out and verify the old session cannot retrieve data. Check missing or stale CSRF and foreign origins return 403. Verify Viewer writes return 403 and foreign incident IDs return 404 with independent test teams.
2. Filter and page, check counts remain stable, navigate Back and reload a detail URL. Create an incident and retry an interrupted submission. Confirm a single incident and creation event. Race edits from two tabs. Expect one successful update, one conflict and a single audit event for the winning version.
3. Investigate, monitor, resolve and reopen. Confirm missing reasons fail, resolved edits are locked, history is newest first and prior resolution data survives. Check error, loading and empty states with network throttling.
4. At 320, 390, 768 and 1280 CSS pixels, test long titles, 200% zoom, keyboard-only navigation, focus visibility, form labels, screen-reader announcements and no horizontal overflow. Check the skip link and disabled submit controls.
5. Before release verify TLS, Secure and HttpOnly cookies, SameSite=Lax, the actual proxy path and session persistence across restart in an approved environment. No deployment is authorized by this log.

## Final standalone Codex review

The final verification and release work was performed with standalone Codex after the four CodeZero activities above. This work includes the compatible MongoDB dependency update, targeted logout, storage, validation, seed, and timeline fixes, final documentation, CI setup, and GitHub delivery. It is not attributed to CodeZero. The original CodeZero conversation history was not fully accessible from the repository. The available planning files, task notes, development records, and three genuine screenshots support the four activities described above. The screenshots are linked from the README. Historical DNS failures in the earlier activity record remain there as historical evidence. Current Atlas results are recorded in [testing-report.md](testing-report.md).
