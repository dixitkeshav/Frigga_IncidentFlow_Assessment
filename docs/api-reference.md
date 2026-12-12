# IncidentFlow API reference

Base path is `/api/v1`. All responses use JSON except the successful logout, which returns 204. Error responses contain `code`, `message`, `requestId`, and an optional `field`. The server returns 400 for malformed JSON, 401 for unauthenticated requests, 403 for denied actions or CSRF, 404 for absent or foreign incidents, 409 for conflicts, 413 for oversized JSON, 415 for unsupported request media, 422 for validation, 429 for login throttling, 503 for unavailable database, and 500 for unexpected errors.

A `GET /auth/csrf` creates a session-bound token. Every POST or PATCH requires the configured `Origin` and `X-CSRF-Token`. Body-bearing writes require `Content-Type: application/json`. Session cookies are sent automatically by the same-origin client.

| Method and path                   | Access              | Request                                                               | Successful response                                       |
| --------------------------------- | ------------------- | --------------------------------------------------------------------- | --------------------------------------------------------- |
| `GET /auth/csrf`                  | Public              | None                                                                  | 200 `{csrfToken}`                                         |
| `POST /auth/login`                | Public with CSRF    | `{email,password}`                                                    | 200 `{user,csrfToken}` with rotated session               |
| `GET /auth/me`                    | Active account      | None                                                                  | 200 user identity                                         |
| `POST /auth/logout`               | Session with CSRF   | None                                                                  | 204, session destroyed                                    |
| `GET /responders`                 | Active account      | None                                                                  | 200 active team responder IDs and names                   |
| `GET /incidents`                  | Active account      | Optional filters below                                                | 200 `{items,page,limit,total,active,byStatus,bySeverity}` |
| `POST /incidents`                 | Responder           | `Idempotency-Key` UUID and `{title,description,severity,assigneeId?}` | 201 incident, or 200 existing incident on matching retry  |
| `GET /incidents/:id`              | Active team account | None                                                                  | 200 incident with `allowedActions`                        |
| `GET /incidents/:id/events`       | Active team account | Optional `page`, `limit`                                              | 200 newest-first event array                              |
| `PATCH /incidents/:id`            | Responder           | `{expectedVersion,title?,description?,severity?,assigneeId?}`         | 200 updated incident                                      |
| `POST /incidents/:id/transitions` | Responder           | `{expectedVersion,target,reason?}`                                    | 200 updated incident                                      |

`GET /incidents` accepts `q` (literal search, up to 100 characters), `status`, `severity`, `assigneeId` (ID or `unassigned`), `sort` (`createdAt`, `updatedAt`, `severity`), `order` (`asc` or `desc`), `page` (1–10000), and `limit` (1–100). Defaults are newest creation first, page 1, limit 20. Event pagination uses the same page and limit bounds.

Titles are trimmed to 1–150 characters, descriptions to 5000, and reasons to 1000. Severity is `SEV1` through `SEV4`. Assignment accepts an active Responder on the same team or `null`. Unknown fields and protected IDs are rejected. A resolved incident cannot receive an ordinary edit. Invalid transitions return 409. Resolution and reopening without a nonblank reason return 422. A stale version or reused idempotency key with changed content returns 409. The JSON body limit is 64 KiB.
