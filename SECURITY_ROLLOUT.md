# AptiAnimate release checklist

Do this in an isolated staging project first. Keep the two application revisions and the database migration set together. No Git push or hosted migration is part of the local tests.

## Supabase AI Assistant prompt

Attach the complete files from supabase/migrations/005_release_access.sql, 006_assessments.sql, 007_practice.sql and 008_battles.sql. Include the backend coding-pilot.sql and coding-pilot-verify.sql privately if using hosted coding. Supply 001–004 as comparison material if the staging baseline is unknown.

```text
Work only on AptiAnimate staging project ref <STAGING_REF>. Confirm the actual ref first. If you cannot verify it, cannot read every supplied file, or find a production project, stop. Never print personal records, credentials, tokens, submitted code or answer keys.

First perform a read-only preflight. Compare the installed schema with migrations 001 through 004 and the attached release files. List missing prerequisites, custom grants, column grants, permissive policies, functions, triggers, views or constraints that conflict with these changes. Check profile role values user/admin/super_admin, a working recovery super_admin, badges JSON array format, and the current system_settings owner update policy. Check friendly_matches permits 8-character join codes, empty question_ids, JSON paper_config, completed_at and waiting/waiting_global/playing/completed states. Inspect realtime.messages, match_results if present, and any other consumers of public Realtime. Check dependencies and locking for changing mock_tests.score to numeric. Count eligible published assessment_questions by section using the exact query in 006. Require at least 15 each in quantitative, logical, verbal and technical with correct_answer matching option text. Report active legacy assessments and matches. Check the hosted coding schema and compare its installed version with coding-pilot.sql. Return blockers and wait for confirmation of a tested backup and a quiet window. Do not replay baseline files on an existing project.

After I confirm staging only, run the exact reviewed files 005, 006, 007, 008 in order. If a file is truncated, any prerequisite is missing or a transaction fails, stop and report the last successful file. Do not invent replacement SQL, delete records, reset tables, disable RLS or broaden grants. For an explicitly approved missing or outdated hosted coding schema, apply the reviewed backend coding-pilot.sql, then run coding-pilot-verify.sql. Leave unrelated services unchanged.

Check effective PUBLIC, anon, authenticated and service_role privileges including old function overloads and column grants. Confirm app_private and coding_pilot are outside exposed schemas. Confirm only the authorized backend role among API roles can execute account_enabled, reserve_ai_usage and coding_pilot_action. Check fixed search paths on privileged functions. Verify self-only learner writes, restricted profile columns, super_admin-only settings, audited suspension and deletion requests, no client writes to marks or rewards, no direct access to assessment answer keys and no old grading RPCs available to clients. Review Storage avatar writes for owner folder only, permitted raster MIME types and a size cap. Report missing Storage protections separately.

In rolled-back transactions with synthetic users and real role contexts, verify own vs other-user access, suspension and restore, duplicate and expired mock submissions, participant-only battles, grading, daily challenge idempotence and quota caps. Verify the hosted coding pilot retains the same questions, deadline and best score on resume and isolates accounts. Separate untested dashboard, browser and network checks. Return project ref, file status, pass/fail/untested table, blockers and rollback dependencies. Leave production, OAuth, billing and dashboard settings untouched.
```

If the assistant cannot execute full files, use the staging SQL Editor for each complete file after preflight. Never paste server keys into chat. The frontend battle key snapshot is linked to the public practice bank. Keep it synchronized when IDs or answers change.

## Before pushing either branch

1. Record current deployed Git SHAs, DB migration history, OAuth and Realtime settings, and environment variable names. Back up schema, data, grants, functions and policies securely. Test restore separately. Plan separately for Storage objects and Auth settings.
2. Confirm the backend repository is private and Render retains access before including private test cases. Check prior public history for exposed material. Replace exposed test cases and rotate exposed secrets at their providers. Review git status and the staged diff in each repo. Exclude .env files, exports, temporary scripts, PDF, scratch data and customer records. Use separate preview branches with automatic production deployment disabled.
3. Use a dedicated staging Supabase project and Google OAuth client or explicitly approved preview origins. Configure authorized JavaScript origins, redirects, Supabase Google provider and site URL. Protect privileged accounts with MFA. Check Storage avatar ownership. Check all Realtime consumers before disabling Allow public access in staging and testing private channels.
4. Set frontend VITE_API_URL to the HTTPS backend origin only, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_GOOGLE_CLIENT_ID and VITE_CODING_PROVIDER=onlinecompiler. Never put a provider secret or service role key in VITE variables.
5. On the backend use NODE_ENV=production, FRONTEND_ORIGIN and PREVIEW_ORIGINS with exact HTTPS origins, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the same staging project, GEMINI_API_KEY, CODING_PROVIDER=onlinecompiler, ONLINECOMPILER_API_KEY and CODING_PILOT_EMAILS. Inspect the built-in aptianimate.vercel.app origin before connecting a staging backend. Start with AI_PAUSED=true and CODING_PAUSED=true. Set AI_DAILY_REQUESTS, CODING_DAILY_CASES and CODING_USER_DAILY_CASES conservatively. Disable overages at the providers where possible and verify actual allowances before unpausing. AI reservations reset at midnight IST and coding cases use UTC. An interview can make multiple model calls. Pausing grading does not stop previously dispatched jobs.
6. Drain legacy meetings for 24 hours after stopping new starts and finish active mocks and battles before cutover. Existing unowned interviews cannot be reassigned. Protect INTERVIEW_SESSION_DIR from public access and use a single backend instance for local-file meeting state. Assign an operator to process app_private.deletion_requests and verify actual deletion across Auth, Storage and application records. Requests alone do not erase data.

## Preview acceptance before main

- Test a guest, two learners, a suspended account, an admin and the super_admin. Check Google onboarding, profile edits, avatar upload, private bookmarks, daily credit, leaderboard, sign-out and account switch in one tab. Test the fifth distinct daily answer and repeat submission. Confirm a deterministic lesson still works with generation paused.
- Verify a signed-in interview in voice and typed modes, reload, transcript, report and deletion. Another account must not access it. Test paused and enabled AI. Review provider usage and browser CSP reports before tightening CSP.
- Refresh a standard mock and complete it. One correct and one wrong with the rest skipped should score 0.75. Test a two-profile friend room and global match, progress, score, rematch, reconnect and a third account outside the match.
- On /tcs-nqt/coding and /infosys-mock/coding rotate three invited accounts through Python/Java/C++ then Java/C++/Python. Check an uninvited account separately. Verify 3–4 unique problems, public samples, hidden grade, best score retention, expiry, refresh and cross-account separation. Expect 30 or 40 available marks. Monitor provider billing before increasing traffic.
- If a mandatory check fails, pause new paid work and hold the release. The SQL files commit independently. Restore the coordinated prior schema and grants in a separate environment first and reconcile any new records. Revert both apps and corresponding configuration together with the compatible database. Do not undo permissions piecemeal or overwrite newer data.

## Local regression commands

Frontend with dependencies installed in both sibling checkouts, in PowerShell

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run lint
$env:PGLITE_PATH=(Resolve-Path ../aptitude-animate-backend/node_modules/@electric-sql/pglite).Path
node --test --test-isolation=none supabase/verify-release.cjs
```

Backend in a fresh terminal in the backend root

```powershell
node --test --test-isolation=none hostedCoding.test.cjs infosysCoding.test.cjs meetings.test.cjs visualLessons.test.cjs
node --test --test-isolation=none access.test.cjs
```

