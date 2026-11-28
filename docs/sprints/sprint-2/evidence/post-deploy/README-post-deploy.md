# Deliverable 2 — post-deploy verification

These files were added **after** the `v1.2-d2` tag was created and do not change the submitted version — the tag still points at `63dbbacfd1dfec1f895cad2977fa490d903395fc`, the same commit these files verify against. This README and the two raw outputs alongside it are a record of what was checked post-deploy, not part of the release candidate itself.

| Item | Value |
| --- | --- |
| Tag | `v1.2-d2` |
| Commit SHA | `63dbbacfd1dfec1f895cad2977fa490d903395fc` (PR #98 merge commit, `main`) |
| CI (`test-and-docker`) | No separate CI run exists against `63dbbac` itself — it ran as the `test / test-and-docker` job (id `140965939993`) called via `workflow_call` inside the Deploy demo run below, 2026-11-28 18:37:34–18:40:36 +07, `success`. (Pre-merge, the same code was checked twice as PR #98's own status checks: runs `46140347303` and `46140343172`, both `test-and-docker` / `SUCCESS`, against the pre-merge `sprint-1-staging` head.) |
| Deploy demo run id | `46140763546`, `success`, started 2026-11-28 18:37:32 +07 |
| Cloud Run revision | `s65da36e2-00012-vxf`, created 2026-11-28 18:42:06 +07 |
| Traffic | 100% to `s65da36e2-00012-vxf` |
| Service URL | `https://s65da36e2-4d7hbszvwq-as.a.run.app` |
| Smoke result | **23/23 passed**, exit code 0 (`SMOKE_D2=1`, both accounts set — full coverage, no skips) |
| Smoke run time | 2026-11-28 20:57:01 +07 (the output file's own modification time — the script itself prints no timestamp) |

## Evidence

- `cloudrun-revision-summary.json` — a **reduced** version of `gcloud run services describe s65da36e2`'s read-only output: service name, region, project id, latest ready revision, traffic split, revision creation times, image reference, and the ready/traffic status of recent revisions only. The full raw output was scanned and found to contain service-account identities (creator/deployer/runtime), Secret Manager secret *names* (not values — `DATABASE_URL`/`ADMIN_PASSWORD`/`SESSION_SECRET` are each a `secretKeyRef`, no plaintext secret value appears anywhere in it), and the numeric GCP project number — none of that is reproduced here. The full raw output exists only on the author's own machine, not in this repo.
- `smoke-output.txt` — the real `deploy/smoke_test.py` run against the live URL above, run by asamapornch in their own terminal (credentials never seen by the assistant); scanned for secrets before being copied here (none found: no `password`/`cookie`/`sid=`/`secret`/`token`/`bearer` strings).

## Known leftover data from this run

`D2-GOAL-CREATE` created a new goal, **id 13**, on template id 12 ("L7-CHECK-1795726831"), owned by participant 1, with one entry (2026-11-28, value 100) and a reminder schedule that the same run's `F09-REMINDER-DELETE`/`F09-REMINDER-GONE` checks already deleted. The goal and its one entry are left in the database — no DELETE endpoint exists for goals/entries (same limitation documented in `deploy/smoke_test.py`'s own header and Issue #99); re-running the smoke test with `SMOKE_D2=1` will reuse goal 13 rather than create another one.

The pre-existing Lab 7 fixture (template id 12, goal id 12, entries 2026-11-17/25/27) was also re-verified in this run (`PERSIST-LAB7-GOAL`/`PERSIST-LAB7-ENTRIES`, both PASS) and is unchanged by it — this run only reads that goal, never writes to it.
