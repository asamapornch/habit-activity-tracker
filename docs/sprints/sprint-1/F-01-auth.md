# F-01 — Authentication and Roles (Engineering Contract)

| Item | Value |
| --- | --- |
| Feature ID | F-01 |
| Sprint | 1 |
| Linked requirements | FR-01, FR-02, NFR-01, NFR-02, NFR-05 (also supports BR-06, BR-08 by providing role and identity) |
| Depends on | Repository skeleton, database schema (`User`), seed script |
| Needed by | F-02, F-03, F-04, F-05 |
| Owner | Student 1 |
| Reviewer | Student 2 |
| Status | Implemented and merged into `sprint-1-staging` (PR #5, #9, #19). v1.5: AC-01.19 (UAT X-03, Issue #74) implemented in PR #104 |

## 1. Purpose

Let a seeded user log in with email and password, stay identified by a server-side session, log out,
and let the rest of the system know who the user is and which role they have. Provide the shared
middleware that protects every other endpoint.

## 2. Behaviour

1. **Login** validates the request body, finds the user by email, compares the password with the
   stored bcrypt hash, and on success **regenerates the session** (a new session id replaces any
   existing one, preventing session fixation) holding the user id and role. The response sets an
   HTTP-only, `SameSite=Lax` session cookie and returns the user's id, email and role. The session
   lasts **8 hours** (both the cookie's `maxAge` and the server-side store's TTL); it does not
   auto-renew on activity and is not extended by any other request.
2. **Failed login** (unknown email or wrong password) returns the same generic 401 for both cases so
   an attacker cannot tell which part was wrong. For an unknown email the server still performs a
   bcrypt comparison against a fixed dummy hash, so response time does not reveal which emails exist.
   (Verified by code review; timing is not asserted in tests because it would be flaky.)
3. **Logout** destroys the server-side session and clears the cookie. A request that later presents
   the old cookie is treated as not logged in.
4. **Current user** returns the identity of the session owner.
5. **`requireAuth`** rejects requests with no valid session (401).
6. **`requireRole(role)`** rejects an authenticated user whose role differs (403). An anonymous
   request to a role-guarded route is rejected by the authentication check first (401, not 403).

Out of scope: self-registration, password reset, account lockout, "remember me".

## 3. Interface specification

### 3.1 API

| Endpoint | Request body | Success | Errors |
| --- | --- | --- | --- |
| `POST /auth/login` | `{ "email": string, "password": string }` | `200 { "id": number, "email": string, "role": "MANAGER" or "PARTICIPANT" }` and sets session cookie | `400` missing or non-string fields; `401` wrong credentials |
| `POST /auth/logout` | none | `200 { "message": "logged out" }` and clears cookie | `401` no valid session |
| `GET /auth/me` | none | `200 { "id", "email", "role" }` | `401` no valid session |

Error body for every error: `{ "error": { "code": "<CODE>", "message": "<text>" } }` with codes
`VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `UNAUTHENTICATED`, `FORBIDDEN`, `INTERNAL_ERROR`. This
applies even when the request body is malformed JSON (`400 VALIDATION_ERROR`) or an unexpected
error occurs while handling the request (`500 INTERNAL_ERROR`) — the client always gets the
standard error body, never a stack trace or an HTML error page.

The response never contains `passwordHash`.

### 3.2 Data

Table `User` (already created by the initial migration): `id`, `email` (unique), `passwordHash`,
`role`. The seed script creates one Manager and two Participants for manual use; their passwords come from
environment variables (`SEED_*`), never from source code. Automated tests do not depend on the seed.

### 3.3 UI

A login screen with email and password fields and a submit button. On `401` it shows the server's
message; on success it shows the signed-in email and role and a Logout button. On page load, while
`GET /auth/me` is pending, a loading message is shown instead of the form or the signed-in view; if
that request fails outright (e.g. the backend is unreachable), an error message is shown instead of
an endless loading state. The submit button is disabled while a login request is in flight. The UI
is a convenience only; the API enforces access (NFR-02).

## 4. Acceptance criteria

| ID | Criterion | Requirement |
| --- | --- | --- |
| AC-01.1 | Logging in with a correct email and password returns 200 with id, email and role, and sets a session cookie with `HttpOnly` and `SameSite=Lax`. | FR-01 |
| AC-01.2 | Logging in with a wrong password, or with an unknown email, returns 401 with the same generic error code and message in both cases. | FR-01, NFR-05 |
| AC-01.3 | After logout, `GET /auth/me` using the same cookie returns 401. | FR-02 |
| AC-01.4 | Calling a protected endpoint with no session returns 401. | NFR-02 |
| AC-01.5 | A Participant calling an endpoint guarded by `requireRole("MANAGER")` receives 403, and a Manager receives access. | NFR-02 |
| AC-01.6 | The stored `passwordHash` is not equal to the plaintext password and verifies with bcrypt. | NFR-01 |
| AC-01.7 | Logging in with a missing `email` or `password`, or non-string values, returns 400 and does not crash the server. | NFR-05 |
| AC-01.8 | `GET /auth/me` while logged in returns the same id, email and role as the login response, and no `passwordHash`. | FR-02 |
| AC-01.9 | An anonymous request to a `requireRole("MANAGER")` route returns 401 (not 403). | NFR-02 |
| AC-01.10 | Logging in again while presenting an existing session cookie issues a new session id, and the old cookie no longer authenticates. | NFR-02 |
| AC-01.11 | A malformed JSON request body (e.g. `{bad`) returns `400 VALIDATION_ERROR`, and an unexpected server error returns `500 INTERNAL_ERROR`; both use the standard `{ "error": { "code", "message" } }` body with no stack trace or HTML. | NFR-05 |
| AC-01.19 (v1.5) | A login `email` that contains a NUL character (`\u0000`) returns `401 INVALID_CREDENTIALS` with the same message as a wrong password, not `500`; the email never reaches the database query. | NFR-05 (UAT X-03, Issue #74) |
| AC-01.12 | The login form renders email and password fields and a submit button. | FR-01 |
| AC-01.13 | A `401` from the server shows the server's message verbatim (no UI paraphrasing). | NFR-05 |
| AC-01.14 | A successful login shows the signed-in email, role and a Logout button. | FR-01, FR-02 |
| AC-01.15 | Logout calls `POST /auth/logout` and returns to the login form. | FR-02 |
| AC-01.16 | On page load, `GET /auth/me` decides whether the form or the signed-in view is shown. | FR-02 |
| AC-01.17 | While that request is pending, a loading message is shown; if it fails (e.g. the backend is unreachable), an error message is shown instead of an endless loading state. | NFR-05 |
| AC-01.18 | The submit button is disabled while a login request is in flight. | NFR-05 |

## 5. Software test specification (STS)

### 5.1 Backend tests

All tests are API-level (Vitest + Supertest) in `backend/tests/auth.test.ts`. A throwaway
route guarded by `requireAuth`, one guarded by `requireRole("MANAGER")`, and one that calls
`next(err)` with a plain `Error` (to exercise the `INTERNAL_ERROR` path) are registered inside the
test file to exercise the middleware before F-02 exists. The shared test setup (`backend/tests/setup.ts`) resets the test database before every test, so
**each test creates its own users in `beforeEach`** (a Manager and a Participant, with passwords hashed
using bcrypt) instead of relying on the seed script. The seed script itself is checked separately by the
`SEED_*` configuration rule (NFR-03). Tests run against the test database only.

| Test ID | Covers | Input | Expected result |
| --- | --- | --- | --- |
| TEST-01.1 | AC-01.1 | `POST /auth/login` with the manager created in `beforeEach` | 200; body has `id`, `email`, `role = MANAGER`; `Set-Cookie` present and contains `HttpOnly` and `SameSite=Lax` |
| TEST-01.2a | AC-01.2 | login with correct email, wrong password | 401, code `INVALID_CREDENTIALS` |
| TEST-01.2b | AC-01.2 | login with unknown email | 401, same code and message as TEST-01.2a |
| TEST-01.3 | AC-01.3 | login and capture the `Set-Cookie` value from the response; `POST /auth/logout`; replay the exact captured login cookie (not whatever the test client's cookie jar currently holds) on `GET /auth/me` | logout 200; `/auth/me` with the replayed cookie is 401 |
| TEST-01.4 | AC-01.4 | request the `requireAuth` test route with no cookie | 401, code `UNAUTHENTICATED` |
| TEST-01.5a | AC-01.5 | log in as a Participant, call the manager-only test route | 403, code `FORBIDDEN` |
| TEST-01.5b | AC-01.5 | log in as the Manager, call the manager-only test route | 200 |
| TEST-01.6 | AC-01.6 | read the test user's `passwordHash` from the test database | differs from the plaintext; bcrypt compare returns true |
| TEST-01.7a | AC-01.7 | `POST /auth/login` with `{}` | 400, code `VALIDATION_ERROR` |
| TEST-01.7b | AC-01.7 | `POST /auth/login` with `{ "email": 123, "password": null }` | 400; server still answers a later request |
| TEST-01.8 | AC-01.8 | login, then `GET /auth/me` | 200; id, email, role equal the login response; no `passwordHash` key |
| TEST-01.9 | AC-01.9 | request the manager-only test route with no cookie | 401, code `UNAUTHENTICATED` |
| TEST-01.10 | AC-01.10 | login (cookie A), login again presenting cookie A (cookie B), then `GET /auth/me` with A and with B | cookie B differs from A; `/auth/me` with A is 401; with B is 200 |
| TEST-01.11 | AC-01.11 | (a) `POST /auth/login` with the raw malformed JSON body `{bad`; (b) request the throwaway error-handler test route, which calls `next(err)` with a plain `Error` | (a) 400, code `VALIDATION_ERROR`; (b) 500, code `INTERNAL_ERROR`; both bodies are `{ "error": { "code", "message" } }` with no stack trace or HTML |
| TEST-01.19 | AC-01.19 | `POST /auth/login` with email `"test-manager\u0000@example.com"` and the correct Manager password | 401, code `INVALID_CREDENTIALS`, same message as TEST-01.2a; the server still answers a later valid login with 200 |

### 5.2 Frontend tests

Component tests (Vitest + React Testing Library) in `frontend/src/App.test.tsx`, with `fetch`
mocked per test.

| Test ID | Covers | Input | Expected result |
| --- | --- | --- | --- |
| TEST-01.12 | AC-01.12 | render the app with `GET /auth/me` mocked to 401 | an email field, a password field and a submit button are present |
| TEST-01.13 | AC-01.13 | mock `POST /auth/login` to 401 with a given `error.message`; submit the form | that exact message text is shown |
| TEST-01.14 | AC-01.14 | mock `POST /auth/login` to 200 with `id`/`email`/`role`; submit the form | the signed-in email and role are shown; a Logout button is present |
| TEST-01.15 | AC-01.15 | from the signed-in view, click Logout | `POST /auth/logout` is called; the view returns to the login form |
| TEST-01.16 | AC-01.16 | (a) mock `GET /auth/me` to 401 on page load; (b) mock it to 200 | (a) the login form is shown; (b) the signed-in view is shown directly, without the form ever appearing |
| TEST-01.17 | AC-01.17 | (a) `GET /auth/me` left pending (unresolved); (b) `GET /auth/me` rejected (network failure) | (a) a loading message is shown before the form or signed-in view appears; (b) an error message is shown, not an endless loading state |
| TEST-01.18 | AC-01.18 | mock `POST /auth/login` with a delayed 200 response; submit the form | the submit button is disabled while the request is in flight |

## 6. Definition of done

- [x] This contract is committed before any implementation code (separate earlier commit).
- [x] Tests TEST-01.* are committed and fail first (red), with the failing output saved.
- [x] Implementation makes all TEST-01.* pass (green), with the passing output saved.
- [x] `npm test` in `backend/` passes from a clean checkout.
- [x] No secrets are committed; seeded passwords come from environment variables.
- [x] Pull request into `sprint-1-staging` is linked to this contract and its Issue, and is
      reviewed and approved by the other student with comments describing what was checked.
- [x] Failed or skipped tests, if any, are listed in the evidence report.
- [x] Code review confirms the dummy bcrypt comparison for unknown emails.

## 7. Version history

| Version | Date | Change | Reason |
| --- | --- | --- | --- |
| 1.0 | 2026-11-06 | Initial contract | Written before implementation |
| 1.1 | 2026-11-06 | Tests create their own users instead of using the seed; added AC-01.9, AC-01.10 and cookie-flag check; session regeneration and dummy-hash behaviour added | PR review: reset-per-test setup would delete seeded users; hardening suggestions |
| 1.2 | 2026-11-06 | Added AC-01.11/TEST-01.11 (malformed JSON and unexpected errors use the standard error body with an `INTERNAL_ERROR` code); clarified TEST-01.3 to capture and replay the exact login cookie; stated the 8-hour session lifetime (cookie `maxAge` and store TTL) | PR #9 review |
| 1.3 | 2026-11-07 | Added AC-01.12 to AC-01.18 and TEST-01.12 to TEST-01.18 (§5.2, frontend component tests): form fields/button, verbatim 401 message, signed-in view, logout, GET /auth/me on load, loading/error states, disabled submit button while in flight | login-screen PR review |
| 1.4 | 2026-11-07 | Status set to implemented; Definition of done checked against the merged PRs and saved evidence (no change to behaviour, AC or tests) | Part B/D, Sprint 1 close-out |
| 1.5 | 2026-12-11 | AC-01.19 and TEST-01.19: a NUL character in the login email returns 401 `INVALID_CREDENTIALS` instead of 500. No other AC or test changed | UAT finding X-03, Issue #74 (triage plan, 2026-11-27) |
