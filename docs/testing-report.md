# Testing and debugging report

## Method and environment

Verification uses Node 22, npm, Vitest, Node's test runner, Supertest, React Testing Library, and a dedicated Atlas `incidentflow_test` database. Rule tests need no database. HTTP and service tests use controlled doubles. The API suite uses a real MongoDB replica set with transactions and removes its own team fixtures. The database check verifies indexes, commit, and intentional rollback in a temporary probe database. The demo seed runs only against an explicitly named development database.

## Verified results

On 12 December 2026, `npm run check:db` passed index, rollback, and commit verification. `npm test` passed 24 Node rules tests and 29 Vitest tests in four files, including the live Atlas API suite. No tests failed or skipped. `npm run lint`, `npm run format:check`, and `npm run build` passed. The build transformed 46 modules. Full and production-only `npm audit` reported zero vulnerabilities after the compatible Mongoose and MongoDB driver upgrades. The original DNS and authentication failures were resolved before this run.

The live API test covers role and team boundaries, CSRF, login, creation, matching and conflicting duplicate requests, assignment, concurrent edits, version conflicts, transition reasons, audit history, and rollback after forced event failures. Three `internal_error` log entries in that test are expected from those forced failures. The other suites cover validation boundaries, session rotation and logout, service behavior, frontend retry and navigation, and malformed requests. `npm run seed` was run twice successfully in the demo database during earlier verification. The seed preserves existing passwords and incidents.

## Bugs addressed

The project now uses a named database in each URI and compatible MongoDB driver dependencies. The probe database name fits Atlas limits and its temporary collections are cleaned up. Logout destroys a session even after account revocation. Incident writes consistently require JSON. The creation form keeps its idempotency key when browser storage fails. Role revocation updates the client. Seed fixture creation and planned transitions share a transaction. Timeline paging avoids offering an empty next page. Successful team assignment is asserted in the Atlas test.

## Remaining manual checks

No genuine screenshots of the live app were available during the final review. The three repository screenshots show CodeZero's workspace, chat/plan, and task views. Browser verification of mobile widths, screen-reader behavior, production HTTPS cookies behind a real proxy, and a hosted deployment remains open. The offline demo uses simulated API responses and is labeled accordingly. The public repository is the delivery artifact, with no hosted URL claimed.
