# Uspevatel App

Personal productivity app (GTD-based) with health tracking, travel planning, sports logging, nutrition tracking, money/payments, AI assistance and document management.

## Tech Stack

- **Mobile:** React Native 0.83 + Expo 55, TypeScript
- **Desktop:** Tauri v2 (Rust) + React + Vite — STALE: stuck at schema v20, mobile is far ahead; do not assume it runs against current DBs
- **State:** Zustand stores (mobile), React Context (desktop)
- **DB:** SQLite (expo-sqlite), SCHEMA_VERSION=52
- **Navigation:** React Navigation. Bottom tabs: In / Day / Routine / 🎙 (voice command FAB, not a screen) / Control (merged Control+Later+Maybe with segment chips, `LaterScreen.tsx`) / Check / All
- **AI:** Ollama Cloud via `src/services/ollamaClient.ts`. Text default `glm-5.2`, vision `gemma4` (`DEFAULT_MODEL`/`VISION_MODEL`). `getOllamaModel()` auto-heals retired/paid saved models → default. `ollamaChatJson` has a 120s abort timeout. Features: workout planner, day-calorie recount (`aiSportService.estimateDayKcal`: feeds the day's sets with weight/reps/tonnage, body weight, cardio and the formula's own number, gets back a total + per-exercise breakdown; cached in `settings` under `aiKcal:<date>` and only recomputed on an explicit tap, never on render — the formula in `utils/calories.ts` stays the app's default and is shown next to it), lab-test advisor, lab report photo parser, travel doc photo parser, food photo recognition (vision + glm-5.2 + qwen3.5, median per КБЖУ value; a photo the vision model flags as a nutrition label returns verbatim — averaging printed macros with text-model guesses corrupts them). `ollamaChatJson` takes `retries` and re-asks with a firmer JSON nudge on a prose reply; text-only lookups are pinned to glm-5.2/qwen3.5 because a saved vision model answers them with prose, diet menu generation, voice command router (`voiceCommandService.ts`: intent JSON via gemma4 → food/task/sport/water/weight/note; unknown → inbox task), dictated-text proofread (`PolishTextButton`, gemma4)
- **Voice:** offline dictation via whisper.rn (`src/services/whisperService.ts`): PCM mic stream (@fugood/react-native-audio-pcm-stream, re-`init()` before EVERY start — native releases recorder on stop) → WAV → whisper.cpp, model ggml-base-q5_1 (~59MB) downloaded on first use to documents/whisper/. System SpeechRecognizer is dead on ColorOS (no default service, error 5/10, RECOGNIZE_SPEECH not exported) — don't retry that path. `VoiceInputButton` (day notes, QuickAddBar), `VoiceCommandButton` (tab bar FAB)
- **Secrets:** bot token and AI keys live in Android Keystore (`expo-secure-store`, `src/services/secrets.ts`), NOT in the settings table
- **Notifications:** `expo-notifications` (daily/weekly/task/flight/payment reminders) in `src/utils/notifications.ts`; `expo-audio` for the in-screen rest-timer beep (`assets/beep.wav`) plus a scheduled `rest-timer` notification so it still fires when the screen is left or the app is backgrounded
- **Telegram:** Bot API integration for adding tasks/flights/health/docs via commands; trusted-chat allowlist (first seen chat)

## Project Structure

```
App.tsx                  # Entry point, loads all stores in parallel
src/
  screens/               # App screens; big ones are split into subdirs
    health/              # HealthScreen modules (Metrics/Doctors/Contacts/Archive/AiAdvisor)
    planner/             # PlannerTab modules (FlightForm/Calendar/History/Import)
    nutrition/           # NutritionScreen sub-tabs (MenuPlan, ShoppingList)
    money/               # MoneyScreen sub-tab (UpcomingPayments)
    WorkoutPlanScreen.tsx# Date-based workout planning (Sport -> План tab)
    NutritionScreen.tsx  # Питание: tabs Дневник/Меню/Покупки; rings, diets, food scan/search
    MoneyScreen.tsx      # Деньги: tabs Счета/Платежи (accounts + recurring payments)
    DayReviewScreen.tsx  # Обзор дня: sleep/ratings/sport/food(kcal+БЖУ+fasting window)/goals
  store/                 # Zustand stores (20+)
  db/
    database.ts          # SQLite schema, migrations (v0-v51), queries
    muscleMap.ts         # 15 muscle groups, 7 style profiles, exercise -> muscle map + points scale
    migrate.ts           # AsyncStorage -> SQLite one-time migration
    seed.ts              # Preset data (exercises)
    healthPresets.ts     # Health metric presets
    foodCatalog.ts       # Bundled offline food catalog seed (~110 RU+USDA, per-100g macros)
  services/
    ollamaClient.ts      # Shared Ollama Cloud client (models, key, JSON extraction, timeout, legacy-model heal)
    aiPlannerService.ts  # AI workout plan (history, recovery, priorities, sleep, goal, programs)
    aiSportService.ts    # AI recount of a day's kcal from the logged sets (second opinion vs the formula)
    aiHealthService.ts   # Lab-test advisor + lab report photo parser (vision)
    aiTravelService.ts   # Ticket/booking photo parser (vision), incl. hotel address
    aiNutritionService.ts# Food photo/name recognition + diet menu generation (with ingredients)
    foodDatabase.ts      # Food search: offline food_catalog + Open Food Facts (online, no key)
    secrets.ts           # SecureStore-backed secrets with lazy migration from settings
    telegramService.ts   # Telegram Bot API wrapper (fetch, sendMessage)
    telegramParser.ts    # /task, /flight, /hotel, /doc, /health, /ref commands
  components/            # Reusable UI components (ZoomableImage, TelegramSync, ProgressRing, ...)
  types/index.ts         # TypeScript types and constants
  navigation/index.tsx   # Tab + stack navigation config
  utils/
    date.ts              # toDateStr/todayStr/shiftDateStr/WEEKDAYS_* (local-tz, use these!)
    workoutParser.ts     # Free-text workout parsing ("Жим 70х8") — pure, unit-testable
    calories.ts          # kcal formulas (physics-based for lifted weight, MET-based otherwise)
    points.ts            # Training points per (exercise, muscle) — pure, unit-tested
    nutrition.ts         # Per-100g macro math (kcal/protein/fat/carbs) — pure, unit-tested
    diets.ts             # Diet presets (macro split %) → gram goals from kcal
    notifications.ts     # expo-notifications schedulers (daily/weekly/task/flight/payment)
scripts/
  db-pull.sh             # Pull live SQLite from phone via adb run-as (WAL-aware)
  db-push.sh             # Push modified DB back (integrity check + force-stop)
desktop/                 # Tauri app — outdated, see Tech Stack note
android/                 # Android native build (com.uspevatel.app; versionCode in app.json + build.gradle)
modules/expo-file-copy/  # Custom Expo module
```

## Key Domain Concepts

- **Task categories (GTD):** IN (inbox) -> DAY / LATER / CONTROL / MAYBE. Priority: super/high/normal/low
- **Recurring tasks:** Days of week as array `[1,3,5]` = Mon/Wed/Fri
- **Projects:** Uppercase names, `isCurrent` flag for active projects
- **Health:** Flexible metrics with multi-source reference ranges (WHO, MZ_RF, USPSTF, JP, CN, EU); per-person via `person_id`
- **Sport/Exercise:** Weight types (0=bodyweight, 10=dumbbells, 100=barbell), calories per rep, priority 1-10 (higher = prefer in plans), workout programs (programs -> days -> day_exercises). Sport entry types include `walk` (steps; 1000 ≈ 0.42 kcal/kg). Gym kcal amortized ×3 (`SESSION_REST_AMORTIZATION` in utils/calories.ts — covers rest between sets); casual daily counters are NOT amortized. Cardio kcal shown in DayReview rows (orange, right)
- **Workout plan:** `workout_plan` table — exercises per date with optional targets (sets/reps/weight); done-state derived from workout_logs for that date
- **Muscle groups and styles:** 15 groups (`muscles`) × 7 profiles (`training_profiles`), priorities 1-10 in `profile_priorities`, per-exercise marking in `exercise_muscles` with `role` = primary/secondary. v52 added `hip_flexors` = Сгибатели бедра — assist-only: nothing in the catalogue trains it directly, so the "every muscle is primary somewhere" test exempts it via `ASSIST_ONLY`. `back` stays one bucket (mid-back + traps + erectors); splitting it was tried and reverted — the extra groups lengthened the strip without changing a planning decision. `REMARK_ON_V52` lists the exercises whose roles moved in v52 (Лодочка core→back, Становая тяга hamstrings→glutes, …) — the migration deletes their rows so `syncExerciseMuscles` rewrites them; nothing else is touched. Vocabulary, the priority matrix and the name-keyed exercise map live in `src/db/muscleMap.ts`; the map is keyed by exercise NAME because the two phones' autoincrement ids diverged. `syncExerciseMuscles()` runs on every launch but skips any exercise that already has a marking, so a hand fix is never overwritten. Active style is the `trainingProfile` setting. **Points (v52):** every `exercise_muscles` row carries `points` 1-5 — how much of a set that muscle actually banks (the stimulus-to-fatigue idea). `POINTS_WEIGHT` maps them to a share of a set: 5→1.0, 4→0.75, 3→0.5, 2→0.3, 1→0.15. Defaults are primary 5 / secondary 3, which reproduce the old `PRIMARY_WEIGHT`/`SECONDARY_WEIGHT` exactly, so the v52 upgrade moves no existing volume number; the curated per-pair overrides live in `EXERCISE_MUSCLES[...].points` and are applied to existing DBs once, inside the v52 migration only. Editable per exercise in `ExerciseDetailScreen` (`setExerciseMuscles`). **The set is the accounting unit** — 5 and 30 reps grow a muscle about equally near failure, so per-rep would reward long plank sets over heavy squats; the `pointsUnit` setting ('set' default / 'rep', where 10 reps = 1 set) makes it the user's call. Points math is `src/utils/points.ts` (pure, unit-tested); the exercise card, Sport→Статистика, DayReview and the planner score all read it. Daily counters (Спорт → 🔥) score too, via `DAILY_COUNTER_MUSCLES` — `sport_entries` has no `exercise_id` to join `exercise_muscles` to, so the four strength types carry a static marking and their day-total reps convert at 10 reps = 1 set (same in both units, since a counter has no sets to multiply). Cardio types are deliberately absent and earn nothing. They land in `PointsSummary.byCounter`, not `byExercise`. Weekly volume and days-since live in `src/utils/muscleVolume.ts` (pure, unit-tested); the plan screen strip and the AI planner both read it. The old freeform `exercises.tag` is untouched and still drives the existing chip filters — it now carries the *kind* axis (`Кардио`, `Разминка`, `Растяжка`) plus legacy muscle words
- **Exercise images:** files in `files/exercise_images/<id>.<ext>`, relative path stored in `exercises.image_data`; GIFs supported (expo.gif.enabled)
- **Travel:** `flights` table holds three kinds — `flight` / `hotel` / `event`; multi-traveler support via M2M table; hotels and events carry `address` for Google Maps deep link. Reminders: flights get an automatic 3h-before-departure one, but `reminder_at` (explicit ISO datetime, set in FlightForm for events) wins when present
- **Documents:** Name + sorted images, attachments system for any entity
- **Nutrition:** `nutrition_entries` (diary, per-100g macros + portion), `nutrition_plan` (editable day menu with `ingredients` JSON), `food_catalog` (offline product DB: ~100 seeded + 13k RU products imported per-device from OFF, source `data/off-ru-foods.zip`). Catalog search is in-memory (`foodDatabase.ts` cache) — SQLite lower()/LIKE is ASCII-only and breaks Cyrillic case matching. Online search: FatSecret (OAuth2 keys in SecureStore, IP-whitelisted at platform.fatsecret.com, badge FS) + Open Food Facts. "Чем добрать" suggestions run ONLY on button press (beam search blocks JS thread; per-food meta precomputed — ICU calls out of hot loops, was 7.9s on Hermes). Diary long-press: copy entry to today. Daily goals + diet split in settings (`nutritionGoal*`, `nutritionDiet`). Shopping list aggregates plan ingredients across days; bought state in `shoppingChecked` setting (shoppingStore). Fasting window = last meal today → first meal next day
- **Money:** `accounts` + `transactions` (Счета), `recurring_payments` (Платежи tab): due date, recurrence once/weekly/monthly/quarterly/semiannual/yearly, optional linked account, 3-day/1-day reminders; currencies RUB/EUR/USD($)/USDT(₮)
- **AI settings (settings table):** ollamaModel, aiSex, aiGoal, aiBirthYear, aiRestrictions; keys are in SecureStore

## Store Pattern (Zustand)

All stores follow the same pattern:
- `loaded` guard prevents duplicate loads
- `load()` reads from SQLite on app start
- Mutations: optimistic state update, then async DB write (fire-and-forget)
- IDs: `Crypto.randomUUID()` (exerciseStore uses integer autoincrement PKs and writes DB-first)
- Images stored as BLOBs or relative file paths, resolved to file URIs at runtime

## Telegram Commands

- `/task [project:XXX] subject[, deadline]` - create task (optional photo)
- `/flight route, date [time][, arrive_date]` - add flight (optional price: `150EUR`)
- `/hotel city, name, check-in, check-out` - add hotel booking
- `/doc name` - create document (photo or PDF attachment)
- `/health` (multiline) - `name, value[, unit, refMin, refMax]` bulk import
- `/ref source:XXX` (multiline) - import reference ranges
- `/plan [сегодня|завтра|вчера|DD.MM|YYYY-MM-DD]` - bot replies with workout plan for the date (sent on next sync)
- Only the trusted chat is processed (`tgAllowedChatId` setting, auto-set to first chat seen)

## Build & Run

```bash
npm start          # Expo dev server
npm run android    # Run on Android
npm run web        # Web version
cd android && ./gradlew assembleRelease   # Release APK (what actually ships to phones)
adb shell am force-stop com.uspevatel.app # ALWAYS before db-pull.sh — see note below
scripts/db-pull.sh [out.db]               # Pull live DB from connected phone
scripts/db-push.sh [in.db]                # Push DB back (force-stops the app)
```

## Important Notes

- UI strings are in Russian
- Android: `com.uspevatel.app`; with `USPEVATEL_RELEASE_*` credentials release is production-signed and non-debuggable. Without them (personal devices) release falls back to debug-keystore signing and stays debuggable so `scripts/db-pull.sh`/`db-push.sh` (`run-as`) keep working. Plain `assembleDebug` does NOT embed the JS bundle (needs Metro) — ship `assembleRelease`.
- DB migrations are incremental (v0→v51); real failures propagate (schema_version only advances on success), duplicate-column re-runs are ignored
- `tsc --noEmit` is clean — keep it that way
- Two phones run this app (owner + family member); data is per-device, no sync between them. DB changes via scripts must respect whichever phone is connected
- **`db-pull.sh` needs the app force-stopped first.** The main `uspevatel.db` file can be days old — everything recent sits in a multi-MB `-wal`. The script pulls and checkpoints the WAL, but against a *running* app that snapshot is torn: a pull right after launching a fresh build reported the pre-migration `schema_version` and no new columns, while the real DB had already migrated. `adb shell am force-stop com.uspevatel.app`, then pull
- Google Sheets sync is dead (removed v8.12); folder sync is disabled in current builds
