# Rebuild plan: nutrition-app → personal food + activity tracker

_Approved 2026-12-12 with scope changes (v2). Phase 1 in progress._

## 0. Status

- **Archive:** tag `nutri-v1-archive` and branch `archive/nutri-v1` on `db6a9c2`, both pushed to GitHub.
- **Git remote:** the embedded token was removed from `origin`. Credentials now come from the GitHub CLI (`/opt/homebrew/bin/gh`).
- **Read-only archives:** the Notion workspace and the Turso database are **never** modified or deleted.
- **Note:** this repo was Express + Turso + Notion on Railway, not Supabase/Vercel. The audit below describes the v1 app as it was.

## Decisions (v2)

| Topic | Decision |
|---|---|
| Backend | Supabase (Postgres + Auth + Storage) |
| Server-side code | Supabase Edge Functions |
| Notion | **Dropped entirely.** No integration, no import. |
| Recipes, planner, grocery list | **Dropped.** Not in the new schema, not migrated. |
| Targets | Dated rows: saving inserts a new row, so past days keep their old targets |
| Logged macros | Copied onto each log row at log time (editing a food never rewrites history) |
| AI | AI extracts and interprets; **code calculates**; nothing is logged without your confirmation. Provider is **swappable via env vars** (`AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, optional `AI_BASE_URL`): starts on **Groq free tier** with its vision model; OpenAI-compatible endpoints and Anthropic also supported (`supabase/functions/_shared/ai.ts`) |
| Open Food Facts first | Product lookups (barcode, name search, OFF links, shop pages with a barcode in their data) go to Open Food Facts; AI is only called for label photos without a known barcode, other links, and chat |
| Food data (free) | Barcode scan + name search via Open Food Facts (open data, ODbL), called from the browser; your own saved foods are always searched first |
| Auth | Magic link, single user for now; every table has `user_id` + RLS for multi-user later |

## 1. Backend audit

### Stack
- `index.js`: an Express server that serves `/api/*` and, in production, the built client from `client/dist`.
- `db/database.js`: a `@libsql/client` connection to Turso (`TURSO_DATABASE_URL`), falling back to the local file `data/nutrition.db`.
- **Schema lives in code**, not migrations: `initDb()` runs `CREATE TABLE IF NOT EXISTS …` plus two `ALTER TABLE … ADD COLUMN` calls wrapped in try/catch at every boot.
- `services/notion.js` syncs recipes from the Notion database `e12624a6…`. It parses macros from page properties and ingredients from the page body, including nested callouts.
- `services/planner.js` is a **rule-based** weekly generator, not AI. Per-slot kcal/protein targets, daily 1480 kcal ±100, protein ≥ 108 g, max 3 protein types per week, each recipe max once per week.
- `server/` is an **old, stale duplicate** of the backend. It's missing 3 routes and its other files differ. Only the `Dockerfile` points at it; Railway uses the root `index.js`.

### Tables (SQLite/libsql)
| Table | Columns | Relationships |
|---|---|---|
| `recipes` | `id` TEXT PK (Notion page id), `name`, `type`, `calories`, `protein`, `carbs`, `fat` (per serving), `ingredients` (newline text), `tags`, `protein_type`, `nutritionist_approved` INT, `notion_url`, `description`, `notion_last_edited`, `synced_at` | n/a |
| `meal_plans` | `id`, `week_start`, `day_index` 0–6, `meal_slot`, `recipe_id` | FK → `recipes.id`; UNIQUE(week, day, slot) |
| `meal_confirmations` | `id`, `week_start`, `day_index`, `meal_slot`, `confirmed`, `confirmed_at` | Matches `meal_plans` only by (week, day, slot), with no FK |
| `unplanned_meals` | `id`, `week_start`, `day_index`, `name`, `calories`, `protein`, `carbs`, `fat`, `notes`, `created_at` | n/a |
| `grocery_checks` | `id`, `week_start`, `item_key`, `checked` | UNIQUE(week, item) |

- **RLS policies:** none. SQLite has no RLS.
- **Edge / serverless functions:** none. Everything runs as Express routes.
- **`user_id`:** **not used anywhere.** The app is single-user with no auth, and the API is public and unauthenticated (`cors()` open to all origins).
- **Dates** are stored as `week_start` + `day_index`, not as real dates, which makes per-day queries and charts awkward.
- **Targets are hard-coded** in 5+ places (server planner, `Today.jsx`, `Planner.jsx`, `Metrics.jsx`).

### API endpoints
`GET /sync-recipes`, `GET /recipes`, `GET /recipes/:id` · `POST /plan/generate`, `POST /plan/save`, `GET /plan/:weekStart`, `POST /plan/swap`, `PUT /plan/:weekStart/:dayIndex/:slot` · `GET /grocery/:weekStart`, `POST /grocery/:weekStart/check` · `GET|POST /confirm/…` · `GET /unplanned/:weekStart/:dayIndex`, `POST /unplanned` · `GET /metrics/weekly` · `GET /health`

## 2. Frontend audit

Vite + React 18 + react-router 6 + Tailwind 3 (no theme customisation) + recharts. Plain JSX with no TypeScript. About 1,850 lines total.

| Screen | What it does |
|---|---|
| `Today.jsx` (515) | Today's planned slots, a tap circle to confirm a meal as eaten, swap a meal, add an unplanned meal (`AddMealSheet`), macro bars |
| `Planner.jsx` (574) | Weekly grid, generate/save/swap, `CalBar` day totals |
| `Metrics.jsx` (255) | Weekly kcal + protein bar charts (recharts) with target reference lines |
| `Grocery.jsx` (242) | Grouped grocery list with quantities and checkboxes |
| `Home.jsx` (163) | Recipe browser + Notion sync button |
| `Nav.jsx` | Bottom tab bar (Today / Plan / Metrics / Grocery) |

**Worth keeping:**
- The Vite + Tailwind setup and the mobile-first patterns: bottom nav, full-screen sheet (`FullPage`, `AddMealSheet`), safe tap-highlight CSS.
- `MacroBar` / `CalBar` as the starting point for the progress UI.
- The recharts setup and tooltips in `Metrics.jsx`, for the trends screen.
- The Notion ingredient parser in `services/notion.js`, if Notion stays (it took several iterations to get right).

**Not reusable:** there's no Supabase client, no design tokens (colours are hard-coded hex values and Tailwind defaults), and no API client layer (raw `fetch` in components).

---

---

## 3. Backend: Supabase

Postgres with append-only migrations (`supabase/migrations/`, never edit an existing one). Auth provides `auth.uid()` for RLS. Storage will hold label photos (phase 3). Edge Functions hold every secret.

### What happens to v1 tables
| v1 table | Decision |
|---|---|
| `recipes` | **Dropped.** Not recreated. Read only by the optional history import (below) to copy macros. |
| `meal_plans` | Dropped. Read only by the optional history import. |
| `meal_confirmations` | Optional import: confirmed meals → `food_logs` (source `import`) |
| `unplanned_meals` | Optional import → `food_logs` (source `import`) |
| `grocery_checks` | **Dropped**, not migrated |

The Turso database stays untouched. Any import only **reads** from it.

### New schema (every table: `user_id uuid not null` → `auth.users`, RLS `user_id = auth.uid()`)
| Table | Phase | Key columns |
|---|---|---|
| `profiles` | 1 | `user_id` PK, `display_name`, `diet` ('pescatarian'), `timezone` ('Europe/Madrid'), `locale`. Created automatically on sign-up. |
| `daily_targets` | 1 | `effective_from` date, `kcal`, `protein_g`, `carbs_g`, `fat_g`, `created_at`. Insert-only in the UI. The target for day D is the newest row with `effective_from ≤ D`. |
| `foods` | 1 | `name`, `brand?`, per 100 g `kcal_100g`, `protein_100g`, `carbs_100g`, `fat_100g` (+ optional `fiber_100g`, `sugar_100g`, `salt_100g`), `default_grams`, `source`, `source_url?`, `label_image_path?`, `verified`, `use_count`, `last_used_at` |
| `food_logs` | 1 | `log_date`, `meal` (breakfast · morning_snack · lunch · dessert · afternoon_snack · dinner), `food_id?`, `label`, `grams`, per-100 g snapshot, **calculated** `kcal`, `protein_g`, `carbs_g`, `fat_g`, `source`, `note` |
| `chat_messages` | 4 | `conversation_id`, `role`, `content` jsonb, `proposed_log` jsonb, `food_log_id?` |
| `garmin_daily` | 5 | PK (`user_id`, `date`), `total_kcal`, `active_kcal`, `bmr_kcal`, `steps`, `raw` jsonb |
| `garmin_activities` | 5 | `garmin_activity_id` unique, `start_time`, `activity_type`, `duration_s`, `distance_m`, `kcal`, `avg_hr`, `raw` jsonb |

Each table is added by its own migration in the phase that needs it.

## 4. Folder structure (new code next to the old; v1 code stays until the new app replaces it)

```
nutrition-app/
├─ web/                      # Vite + React + TypeScript + Tailwind
│  └─ src/
│     ├─ app/                # App shell, auth gate, bottom nav
│     ├─ features/
│     │  ├─ auth/            # magic-link login
│     │  ├─ log/             # TodayPage, MacroRings, MealSection, LogSheet
│     │  ├─ targets/         # TargetsPage
│     │  ├─ chat/            # phase 4
│     │  ├─ activity/        # phase 5
│     │  └─ trends/          # phase 6
│     ├─ components/ui/      # Ring, Sheet, NumberField, …
│     └─ lib/                # supabase.ts, nutrition.ts (the maths), dates.ts, types.ts
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/
│  └─ functions/             # phase 3+: extract-nutrition, ai-chat, garmin-sync, _shared/
├─ scripts/                  # optional one-off read-only Turso import
└─ docs/rebuild-plan.md
```

## 5. Secrets / env vars

| Where | Variable | Phase |
|---|---|---|
| `web/.env.local` (public by design, protected by RLS) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | 1 |
| Edge function secrets | `AI_PROVIDER` (default `groq`), `AI_MODEL` (default per provider), `AI_API_KEY`, optional `AI_BASE_URL` | 3–4 |
| `web/.env.local` | `VITE_ENABLE_AI_IMPORT=true` shows label-photo / link buttons; `VITE_FUNCTIONS_URL` only for a locally running function | 3 |
| Edge function secrets | `GARMIN_API_KEY` (Garmin Connect personal API key; expires, renew in Garmin Connect), `GARMIN_OWNER_EMAIL` (only this app account may sync), optional `AI_CHAT_MODEL` | 4 |
| Local only, optional import | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (read-only use) | 2 |

## 6. Build order

1. **Manual log + rings.** Supabase schema + RLS, magic-link login, Targets screen (dated rows), Today screen with kcal + macro rings and logs grouped by 6 meals, manual log (search your foods first, or enter a new one per 100 g + grams), edit/delete entries.
2. **Optional history import.** A read-only script copying v1 unplanned meals + confirmed planned meals into `food_logs` (macros copied, source `import`). It's simple, so it's kept, but skip it if you don't want old data.
3. **Smart input (free version, done).** Barcode scan (camera, photo or typed number) and name search via Open Food Facts → you review → saved to `foods` with its barcode → logged at your portion. A re-scan finds your saved food without a network call. Label photos and links (`supabase/functions/extract-nutrition`) use the AI only when Open Food Facts can't answer: a photo's barcode is tried first, and links to OFF or to shop pages with a barcode are answered by OFF.
4. **AI chat + Garmin (built 2026-12-12).** "Ask" sheet (`supabase/functions/ask`): the AI turns a message into intent + foods + grams as validated JSON; the app matches saved foods → Open Food Facts (branded products) → AI estimate (marked), computes macros, grams-for-a-goal and what's left, and logs only on tap. Garmin (`supabase/functions/garmin-sync`) uses Garmin's official **Personal API** (read-only, personal key → 24 h token): daily resting/active/total kcal, steps and workouts into `daily_activity` / `activities`, synced on app open (max every 15 min) or by tap. Burned is shown for information; the nutritionist's targets are not adjusted.
5. *(merged into 4)*
   - **Per-meal targets (2026-12-12):** optional `daily_target_meals` rows attached to each dated daily target (same append-only history). Today shows "x left / x over" and a bar per meal; Targets has a "Targets per meal" grid with "Use as daily" (sum of meals).
6. **Trends.** Weekly/monthly charts.

## 7. Open questions

1. ~~Garmin access~~: resolved: official Personal API key.
2. **Hosting** (before deploy): static frontend on Vercel, or keep Railway?
3. **History import** (phase 2): do you want it, or start fresh?
4. ~~Barcode lookup via Open Food Facts~~: done in phase 3.
