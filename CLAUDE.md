# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A practice planner for soccer coaches: teams, each with session plans that put drills in order and its own drill library, plus a built-in library of drill ideas. Coaches log in with Supabase Auth (email + password). The user is learning while Claude builds. Work in batches of small, per-step commits, then walk through the code and ask check questions. New terms go in `learning/`, one file per step (index in `learning/README.md`).

## Stack

- **Backend:** FastAPI + SQLAlchemy 2.0 + Pydantic, in `backend/`. Python >= 3.13, managed with uv. Tests use pytest. No linter.
- **Frontend:** React 19 + TypeScript + Vite, in `frontend/`. Lint with oxlint (`npm run lint`). No frontend tests yet.
- **Storage:** Supabase Postgres when `backend/.env` sets `DATABASE_URL` (template: `backend/.env.example`; `.env` is gitignored and holds the password). Without it, local SQLite (`backend/planner.db`, gitignored). Driver: psycopg 3; `normalize_url` in `database.py` turns Supabase's `postgresql://` into `postgresql+psycopg://`. Tables are created and changed only by Alembic migrations (`backend/migrations/`), never at startup. Tests still use `create_all` on their in-memory database, for speed.

## Backend layout

- `app/settings.py`: loads `backend/.env` and holds every setting: `DATABASE_URL` (+ `normalize_url`), `FRONTEND_ORIGINS` (from `FRONTEND_ORIGIN`, comma-separated), `SUPABASE_URL`.
- `app/database.py`: engine, `Base`, `get_db`, and the `DbSession` type for endpoints.
- `app/auth.py`: `get_current_user` verifies the Supabase access token (`Authorization: Bearer`) against the project's public JWKS keys (ES256; asymmetric algorithms only; audience `authenticated`, issuer `<SUPABASE_URL>/auth/v1`). `CurrentUser` is the endpoint shortcut. `User.name` comes from the token's `user_metadata.full_name` (Google, or our sign-up form), else the start of the email. No secret is needed in the backend.
- `app/models.py`: SQLAlchemy tables plus the domain rules: `Drill`, `Team`, `TeamMember` (a team's staff: `head_coach` or `coach`, with name and email copied from the login), `SessionPlan`, `SessionDrill` (an ordered link table, repeats allowed), and the tag lists `AGE_GROUPS` and `GOALS` (also in `schemas.py` as `Literal`s and in `frontend/src/tags.ts`; keep all three in sync). Rules raise custom exceptions and know nothing about HTTP.
- `app/schemas.py`: Pydantic request and response shapes, kept separate from the models.
- `app/routers/`: `drills.py` (`/drills/{id}` read/edit/archive, plus `/drill-ideas`), `session_plans.py`, `teams.py` (also `/teams/{id}/drills`, `/teams/{id}/drill-suggestions`, `/teams/{id}/members/{user_id}`, `/teams/{id}/invite-link`), `invites.py` (`/invites/{token}` preview and `/accept`). They turn model exceptions into HTTP errors (403/404/409/422).
- The drill ideas (24, written from U.S. Soccer's game formats and moments of the game) are data inside the migration `dabd8f706a33_team_drills_tags_and_drill_ideas.py`. To change them, add a new migration.
- `migrations/`: Alembic. `env.py` reads `DATABASE_URL` and `Base.metadata`; one file per change in `versions/`. Every new table must get `ENABLE ROW LEVEL SECURITY` on Postgres (see the RLS migration): otherwise Supabase's public Data API can read and write it.
- `tests/conftest.py`: the `client` fixture gives each test a fresh in-memory database by overriding `get_db`, and fakes the login as `ALICE`; `login_as(BOB)` switches users. `add_idea(name, age_groups, goals)` inserts a drill idea (tests skip migrations, so they have none). `tests/test_auth.py` tests the real token check with a locally generated ES256 key.
- `tests/test_migrations.py`: fails if a model changes without a matching migration.

## Frontend layout

- `src/api.ts`: the only place that calls the backend. Its types mirror the Pydantic schemas in `backend/app/schemas.py`, so keep them in sync by hand. `VITE_API_URL` overrides the API address (default `http://127.0.0.1:8000`).
- `src/App.tsx`: toast and auth providers, the login gate (`LoggedInOnly`: login page until there's a session), team provider (keyed by user id), the shell (`components/Sidebar`: on phones (<800px) a sticky top bar with a menu button opens the sidebar as a slide-in drawer; on desktop a 248px left sidebar with the teams, "New team" (`/teams?new` opens the create window), Drill ideas, the user's name and log out), and React Router routes: `/teams`, `/teams/:teamId` (Sessions tab), `/teams/:teamId/drills` (Drills tab), `/teams/:teamId/staff` (Staff tab), `/teams/:teamId/sessions/:planId`, `/ideas`, `/join/:token` (invite link) (`/` redirects to `/teams`).
- `src/pages/`: `TeamsPage` (team cards: open, edit, delete), `TeamPage` (breadcrumb, team header with age group and staff names, "Invite coach" and "New session" (`?new` opens the create window, from any tab), tabs with counts) showing `TeamStaff` (staff list, remove/leave, the head coach's invite link panel), `TeamSessions` (a "Next practice" panel with a goal-colored bar, then Upcoming/Past as tables, stacked into cards below 800px) or `TeamDrills` (the team's drills: card grid, search, archive with undo, create/edit in modals), `PlanPage` (breadcrumb, meta row, save status, Edit details, Preview (`SessionPreview`: the session sheet on screen, Summary or Full, with Save full PDF), a More actions menu holding Export PDF and Delete, drill editor; Export PDF prints a hidden `PrintSheet` through the browser's print dialog, with `@media print` rules in `index.css`), `IdeasPage` (drill ideas: search, age group and goal filters, "Add to team" on each card, read-only detail modal), `JoinPage` (accept an invite).
- `src/components/`: `SlotEditor` (a plan's drills; an "Edit drill" link in an opened row or picker item edits the team's own drills in a modal; drag to reorder with dnd-kit, −/+ minute steppers, autosave after 600 ms, flushes pending changes on unmount; below 800px the picker opens from an "Add drills" button as a full-screen window, and adding doesn't focus the new row), `DrillPicker` (click-to-add panel with a Team drills / Drill ideas switch: Used before and the team's drills, or ideas suggested for the team's age group, which are copied into the team when added; search + goal filter), `Timeline` (bar of drill minutes in goal colors vs session length, with 15-minute ticks on the plan page), `SaveStatus`, `Sidebar`, `GoalDot` (goal-colored square and label), `SearchInput`, `Modal` (native `<dialog>`), `Toast`, `DrillForm`, `PlanForm` and `TeamForm` (create and edit), `TeamProvider` (loads the coach's teams once), `DrillTags` (tag chips), `TagPicker` (toggle chips in `DrillForm`).
- `src/supabase.ts`: the Supabase client, used only for login (needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the gitignored `frontend/.env.local`). `src/authContext.ts`: `useSession()`; `components/AuthProvider.tsx` follows `onAuthStateChange`. `pages/LoginPage.tsx`: Log in / Sign up tabs (sign-up asks for a name, sent as `full_name`; login and email confirmation return to the current URL so `/join/...` survives), "Continue with Google" (`signInWithOAuth`, needs the Google provider enabled in Supabase), and email + password (sign-up asks for the password twice; email confirmation is on, so it shows "check your email").
- `src/api.ts` sends `Authorization: Bearer <access token>` on every call, and logs out on a 401.
- `src/toast.ts`: `useToast()` hook and context. `src/teamContext.ts`: `useTeams()`. `src/tags.ts`: age group and goal values, labels, `isForAllAges`. `src/colors.ts`: a drill's color comes from its first goal tag (`GOAL_COLORS`). `src/format.ts`: display helpers. `src/useIsPhone.ts`: true below 800px, the same width as the phone rules in `index.css`.
- `src/index.css`: all styles, a calm product-tool look: warm off-white light theme, Inter (Google Fonts, loaded in `index.html`), no shadows, 6px/10px radii, one green accent used only for primary buttons, links and the saved check. Design tokens are CSS variables on `:root`. Icons are `lucide-react` (sized in CSS, no emoji).
- The UI labels drill `objective` and plan `focus` as "Goal". The user chose to keep the field names and only relabel them.
- The backend's CORS allows only the addresses in `FRONTEND_ORIGIN` (default `http://localhost:5173`), so open the app at `localhost`, not `127.0.0.1`.

## Domain rules

- **Drills belong to a team** (`team_id`) and stay with it when their coach leaves. Only that team's plans can newly add them, and only its staff can edit or archive them (403 for anyone else). A drill with `team_id = NULL` is a **drill idea**: nobody can edit it (403).
- **Master library:** every drill a coach makes is automatically shared, read-only, with all logged-in coaches (`GET /drill-library`: ideas plus all non-archived team drills; `GET /drills/{id}` works for any drill). No private option yet, so drill text is visible to every coach. To use someone else's drill or an idea, a coach copies it into their team: `POST /teams/{id}/drills/from-library/{drill_id}` (409 if it's already that team's). A copied coach drill keeps the original credit; a copied idea is credited to the coach who added it. The session's Add drills panel has a "Team drills" view ("Used before" and the team's library) and a "Drill ideas" view (up to 8 suggestions for the team's age group; adding one copies it into the team first).
- **Auto logout:** `AuthProvider` signs out after 24 hours without a click, tap, key press or scroll (clock in localStorage `drillflow:last-active`, shared by tabs). Client-side only.
- **Made by:** a team drill stores who created it (`created_by`, plus copies of the coach's name and the team's name: `created_by_name`, `created_by_team_name`). Set once at creation, never changed by edits, never sent by the client. The UI shows "Made by <coach> · <team>" (`DrillOrigin`), or "Made by DrillFlow" for ideas.
- **Tags:** `age_groups` (U.S. Soccer formats: `u6-u8` 4v4, `u9-u10` 7v7, `u11-u12` 9v9, `u13+` 11v11) and `goals` (`warm-up`, `possession`, `attacking`, `finishing`, `defending`, `transition`), stored as JSON lists. Filtering happens in the browser.
- **Suggestions** (`/teams/{id}/drill-suggestions`): `used_before` = drills in the team's plans, most used first (top 10); `recommended` = up to 8 unused ideas for the team's age group, every-age fundamentals first (no age group: fundamentals only).
- A team is a name ("U12 Eagles 2027") and an age group (required for new teams; NULL for older ones). No seasons and no links between teams: a new year is simply a new, unrelated team (the user chose this; keep teams simple).
- **Staff:** a team has members. Whoever creates it is the `head_coach`; people who join by invite are `coach`es. Any staff member can use the team's plans and drills; non-staff get 404. Only the head coach edits or deletes the team, manages the invite link and removes coaches (403 for coaches). A coach can leave; the only head coach can't (409).
- **Invite link:** one per team (`teams.invite_token`, 128 random bits, compared with `secrets.compare_digest`), valid 7 days (`invite_expires_at`, naive UTC). A new link or turning it off revokes the old one. Anyone logged in who opens `/join/<token>` can join as a coach; joining twice changes nothing. A team with plans can't be deleted (409); deleting a team deletes its drills.
- A session plan belongs to a team (`team_id`, required) and is owned through it.
- Every endpoint except `/health` and `/version` needs a login (401 otherwise). Someone else's team or plan is a 404, never a 403.
- Drills are archived, never deleted (except with their team). Archived drills are hidden from `GET /teams/{id}/drills` unless `?include_archived=true`. Editing a drill changes it in every plan that uses it.
- A session plan's `end_time` must be after `start_time`. `duration_minutes` is calculated, never stored.
- `PUT /session-plans/{id}/drills` replaces the ordered list with `{drill_id, minutes}` entries. An archived drill or another team's drill can't be newly added, but one already in the plan can stay.
- Minutes belong to the slot (`SessionDrill.minutes`), never to the drill: the same drill can run 15 min in one plan and 20 in another. Minutes must be > 0, with no upper limit. `planned_minutes` (sum of slots) may differ from `duration_minutes`; the UI warns when over but never blocks.

## Commands

CI (`.github/workflows/ci.yml`, GitHub Actions) runs on every push to `main` and every pull request: backend `uv sync --frozen` + `uv run pytest`, frontend `npm ci` + `npm run lint` + `npm run build`. It needs no secrets. Keep it green.

Hosting (both redeploy on every push to `main`): the backend is on Render, set up by `render.yaml`. It runs on the free plan in the virginia region. The build runs `uv sync --frozen --no-dev` and then `alembic upgrade head`, because free services have no pre-deploy command. The start command is `fastapi run`, and the health check is `/health`. Its secrets are set in the Render dashboard. The frontend is on Vercel, with root directory `frontend`. Its `VITE_*` variables are set in the Vercel dashboard and are baked in at build time, so change them, then redeploy. `frontend/vercel.json` rewrites every path to `index.html`. The live address is `https://www.drillflowsoccer.com` (the bare domain redirects to `www`). It must be in Render's `FRONTEND_ORIGIN`, and in Supabase Auth → URL Configuration as the Site URL, with `https://www.drillflowsoccer.com/**` as a Redirect URL.

Frontend (from `frontend/`): `npm run dev`, then open http://localhost:5173 (the backend must be running too). `npm run build` type-checks and builds.

Backend (from `backend/`):

- Run tests: `uv run pytest`. One file: `uv run pytest tests/test_drills.py`. One test: `uv run pytest tests/test_drills.py::test_create_drill`.
- Run the server: `uv run fastapi dev app/main.py`, then open http://127.0.0.1:8000/docs
- Add a dependency: `uv add <package>` (dev: `uv add --dev <package>`)
- Apply migrations: `uv run alembic upgrade head`. Do this before the first server run and after pulling new migrations.
- After changing a model: `uv run alembic revision --autogenerate -m "<what changed>"`, read the generated file, then `upgrade head`.

## Current status

Backend: v1 plus drill search, Alembic, CORS, per-slot minutes, logins and teams, team drill libraries, tags and drill ideas, team staff and invite links, with 122 tests passing. Runs on Supabase Postgres (free tier, us-east-1) through the **session pooler** (`aws-0-us-east-1.pooler.supabase.com:5432`). The direct `db.<ref>.supabase.co` host is IPv6-only and unreachable from the user's network. Frontend: teams (with Sessions, Drills and Staff tabs), invite links, session plans, drill ideas, login. No frontend tests yet.

The user often runs their own dev servers on 8000 and 5173 against the real `planner.db`. Verify on other ports with a scratch `DATABASE_URL`.

Users and auth (Supabase login, hosting) and shared teams with invite links are done; their tickets were removed. Google login is optional and not set up. Planned work is in `tickets/` (index in `tickets/README.md`): 001 drill diagram editor, 004 practice schedules and calendar.