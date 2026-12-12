# Final Delivery: post-deploy verification

These files were added **after** the `v1.3-final` tag was created and do not change the released version. The tag still points at `87702e07903e7504c8e478c64160afbbc0e58436`, the same commit these files verify against. The one code change in this PR (`deploy/smoke_test.py`, see "Code-lock exception" below) is to the smoke test script only; the app, the image and the deploy workflow are unchanged.

| Item | Value |
| --- | --- |
| Tag | `v1.3-final` |
| Commit SHA | `87702e07903e7504c8e478c64160afbbc0e58436` (PR #109 merge commit, `main`) |
| CI (`test-and-docker`) | Job `test / test-and-docker` (id `150156987811`), called via `workflow_call` inside the Deploy demo run below, `success`: backend 21 files 297 passed, frontend 6 files 76 passed |
| Deploy demo run id | `48834369568`, `success`, started 2026-12-12 00:16:21 +07, finished 00:21:04 +07; job `deploy` id `150158754651` |
| Cloud Run revision | `s65da36e2-00013-rkb`, deployed 2026-12-12 00:20:50 +07 |
| Traffic | 100% to `s65da36e2-00013-rkb` |
| Service URL | `https://s65da36e2-4d7hbszvwq-as.a.run.app` |
| Smoke result (CI, default mode) | **4/4 passed**, login skipped (CI sets no credentials) |
| Smoke result (`SMOKE_D2=1`, after fix) | **23/23 passed**, exit code 0, both accounts set, no skips |
| Smoke run time (`SMOKE_D2=1`) | 2026-12-12 13:10:52 +07 (the output file's own modification time; the script prints no timestamp) |

## Evidence

- `deploy-run-48834369568.txt`: excerpt of the Deploy demo run log (`gh run view 48834369568 --log`), the "Verify image, migrate and deploy" and "Smoke test public URL" steps. Removed: env blocks, the runner's credential file paths, Python tool paths and the GCP project number. `gcloud` was not available on the machine used, so there is no `cloudrun-revision-summary.json` this time; the revision name and the 100% traffic line come from this log.
- `smoke-output-d2-run2-before-fix.txt`: `SMOKE_D2=1` run 2, **16/23**, kept to show the failure the fix addresses (see below).
- `smoke-output-d2.txt`: `SMOKE_D2=1` run 3 after the fix, **23/23**.
- `smoke-output-default-after-fix.txt`: default mode (no `SMOKE_D2`, no credentials, the same mode `.github/workflows/deploy.yml` runs) with the fixed script at `91264f1`, run 2026-12-12 13:42:35 +07: **4/4**, exit code 0, login skipped. Shows the fix does not change the deploy pipeline's checks.
- Both smoke runs were started by asamapornch in their own terminal, typing both accounts' credentials at a hidden prompt (never seen by the assistant). All three smoke outputs and the deploy log were scanned before commit for `password`/`cookie`/`sid=`/`secret`/`token`/`bearer` and the project number; the only matches are the `SKIP login: SMOKE_EMAIL/SMOKE_PASSWORD not set` lines in the deploy log and the default-mode output, which hold no value.
- (Run 1 failed before any feature check because the production database had been paused by the course portal: `/ready` 503 after 20 attempts, login 500. Its output was discarded; the database was restarted from the portal and `/ready` returned 200 before run 2.)
- `screenshots/`: the live app as participant 1 after run 3, no credentials or cookies on screen:
  - `01-goals-list-l7-check.jpg`: the three goals on template 12 "L7-CHECK-1795726831": goal 12 (Lab 7 fixture, 2026-11-17 to 11-27), goal 13 (#101 run, ended 2026-12-11) and goal 14 (this run, revised to 2026-12-12 to 12-25).
  - `02-goal-14-after-smoke.jpg`: goal 14 with the F-06 revised target/end date, 1 of 1 days met, streak 1, week/month summary 1 recorded, 1 met.
  - `03-goal-12-lab7-summary.jpg` and `04-goal-12-lab7-history.jpg`: the Lab 7 fixture goal 12, still with its entries 2026-11-17/25/27, so data from before Sprint 2 survived this release.

## Code-lock exception: `deploy/smoke_test.py`

Run 2 scored 16/23. All seven FAILs had one cause in the script, not the app: `find_or_create_goal` reused goal 13, left over from the #101 run, after its end date (2026-12-11) had passed. An ended goal rejects today's entry (400) and any revision (409 "This goal has already ended and cannot be revised."), so `D2-ENTRY-TODAY`, the three `F06-REVISE*` checks, `F07-STREAKS`, `F08-SUMMARY` and `PERSIST-ACROSS-SESSION` failed together. The access-restriction checks (4/4), reminders, login and the Lab 7 persistence checks passed.

The fix reuses a leftover goal only if its effective `endDate` (as returned by `GET /goals`) is today (Asia/Bangkok) or later, in both the first lookup and the 409 race branch; otherwise it creates a fresh goal. The backend accepts the new goal because goal 13's dates do not overlap today. Default mode (no `SMOKE_D2`, which is what `.github/workflows/deploy.yml` runs) was re-run against production after the change: 4/4, unchanged (`smoke-output-default-after-fix.txt`). This change was made after the 12:00 code lock on 2026-12-12 and was approved by warunwora as an exception limited to this one file.

## Known leftover data from these runs

- Run 3 created goal **id 14** on template 12, owned by participant 1, revised to 2026-12-12 to 2026-12-25, with one entry (2026-12-12, value 100). Its reminder schedule was deleted by the same run (`F09-REMINDER-DELETE`/`F09-REMINDER-GONE`). The goal and entry stay in the database: no DELETE endpoint exists for goals/entries (Issue #99, same limitation as #101). A re-run before 2026-12-26 will reuse goal 14.
- Goal **13** (from #101) is unchanged by run 2: every write to it was rejected, and the only write that succeeded was its reminder, which the same run deleted again.
- The Lab 7 fixture (template 12, goal 12, entries 2026-11-17/25/27) was only read, never written.
