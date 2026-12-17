# Te Reo Lingo: build brief

Te Reo Lingo is a personal, Duolingo-style web app for one learner (Ben) to learn te reo Māori. It runs on his phone and PC, works offline, and has no accounts or server. It is personal and non-commercial.

## Where the decisions live

Read these before writing code. They are the source of truth; this file only says how to build.

| File | What it decides |
| --- | --- |
| `docs/curriculum-plan.md` | Course structure (4 stages, 40 units), grammar order, macrons, audio policy, tikanga rules, content statuses |
| `docs/exercise-spec.md` | Lesson flow, the nine exercise types, answer checking, wrong options and tiles, checkpoints, audio rules, data fields |
| `docs/learning-engine-rules.md` | Spaced repetition (FSRS), session building, passing and unlocking, motivation, progress data |
| `docs/mockups/*.dc.html` | Screen designs: layout, colours, copy. Design-canvas markup for reference only, not runnable |

Live, editable versions (Ben may update them; ask him for a fresh export if something looks out of date):
- Curriculum Plan: https://claude.ai/artifact/5vfktwyHswjhQXuN5w63GP
- Exercise Spec: https://claude.ai/artifact/WpStx53uQ5cwh61SbZ7MFm
- Learning Engine Rules: https://claude.ai/artifact/K6Me9rBDsBaHB2cmSGvE8T
- Screen mockups: https://claude.ai/artifact/KsW25BD6MkDstJwkLDPUHN
- Content sheet: https://claude.ai/artifact/3142YHixSNowji73hgemz6

## Rules that matter most

1. **Never write te reo yourself.** Every word of te reo in the app comes from the content files. If a feature seems to need new te reo (a label, an example, a hint), ask Ben; don't invent it, and don't "fix" content. Flag suspected errors to Ben instead.
2. **Macrons are part of spelling.** Keep all text in Unicode NFC. Never strip or "normalise away" macrons except in the checker's macron-error test (Exercise Spec, Shared rules).
3. **Secrets:** `.env` holds the ElevenLabs key. Never open, print, log or commit it. `.gitignore` must list it.
4. **Accuracy over volume:** the production build shows only items with status Reviewed or Verified; a dev mode shows Draft items too.

## Stack

- Vite + React + TypeScript, built as a PWA (`vite-plugin-pwa`): installable, works offline.
- Storage: IndexedDB (via `idb` or Dexie), stores as in Learning Engine Rules, Progress data. JSON backup export/import.
- Scheduling: `ts-fsrs` (v6), settings as in Learning Engine Rules.
- Tests: Vitest. The answer checker and the scheduler need thorough unit tests.
- No backend, no analytics, no external calls at runtime. Fonts: Space Grotesk (headings) and Inter (text), bundled locally so they work offline.

## Content pipeline

- Ben downloads the content sheet as `content/te-reo-lingo-content.xlsx` (the sheet's own download). Tabs: Sentences, Kupu, Minimal pairs, Exchanges, Lessons, Units, Sets and lists.
- Write `scripts/import-content.ts`: read the workbook and write the JSON files named in the Exercise Spec (Data) to `public/content/`. Split ` | `-separated cells (alternatives) and comma lists (kupu, reply ids). Validate: unique ids, every referenced id exists, every lesson's items exist, macrons in NFC. Fail loudly with row numbers.
- The same script writes `tools/items.csv` (id, text, say_as) for the audio generator.

## Audio

- Generated with ElevenLabs, model `eleven_v4` with `language_code=mi` (chosen over `eleven_v3`, which doesn't support Māori, after Ben compared the minimal pairs), using Ben's own designed voices (designed voices work through the API on the free plan; library voices don't):
  - Te Reo Lingo – Tāne (main): `3ze1IEpE11guyLxCAShw`
  - Te Reo Lingo – Wahine (second speaker in exchanges): `MDhy6lbN5UQsuFI7BgCH`
- Ben sets up the key once with `npx -y @elevenlabs/cli@latest onboard init` (it writes `.env`). Then add `ELEVENLABS_VOICE_ID=3ze1IEpE11guyLxCAShw` to `.env`.
- Generate with `tools/generate_audio_elevenlabs.py` (see `tools/AUDIO_SETUP.md`): minimal pairs first (`--only mp-`), let Ben listen, then the rest. It skips existing files, so re-runs are cheap. Output to `public/audio/<id>.mp3`.
- Free plan: about 10,000 credits a month, roughly 1 credit per character. Run `--dry-run` first and tell Ben the character count before a big batch.
- Rules for `audio_ok`, fallbacks and slow replay: Exercise Spec, Audio.

## Look

Match the mockups. Tokens: primary green `#0E7C66` (dark `#0A5E4D`, tint `#E3F2EE`), ground `#F6F7F5`, surface `#FFFFFF`, ink `#16211D`, muted `#5B6762`, borders `#E2E7E4` / `#CFD7D3`, warm `#9A4508` on `#FDF1E4` (streak, needs practice), error `#B42318` on `#FDECEA`, macron highlight `#FBD38D`. Phone-first (390 px wide), touch targets at least 44 px, real buttons and labels, text contrast at least 4.5:1.

## Version 1 scope

In: home path, lesson player, feedback panel, lesson summary, review session, spoken checkpoints (with listener mode), glossary (simple list with audio), settings (dev mode toggle, backup export/import).

Exercise types in v1: teach card, Sound check, Listen and pick (with read-and-pick fallback), Match pairs, Fill the gap (choosing), Word tiles, Role-play (choose the reply), Speak and compare. Type it and Dialogue listening come later (Stages 2 and 3).

Not in v1: accounts, sync, speech recognition, Stage 2+ exercise types, pepeha builder.

## Build order

Build in milestones. Stop after each so Ben can try it, and keep each one runnable (`npm run dev`).

1. Scaffold, content import with validation, the answer checker with full tests (macrons, NFC, aa→ā with the exception list, ahau/au, English leniency).
2. Lesson player with Word tiles, Listen and pick (read-and-pick until audio exists), Match pairs and Fill the gap; feedback panel; mistake re-queue. Hard-wire lesson 1.3.1 to try it.
3. Audio: generate minimal pairs, then all; playback with 0.75× slow replay; `audio_ok` fallbacks.
4. Lessons from data: assembly per Learning Engine Rules, teach cards, lesson summary.
5. FSRS scheduling, review session, home path with unit strength, unlocking, streak and points.
6. Sound check, Speak and compare (MediaRecorder, recordings in IndexedDB), Role-play, spoken checkpoints.
7. PWA install and offline, backup export/import, glossary, settings. Then help Ben put it on a free static host so it opens on his phone.

## Open decisions

The open questions at the end of the Learning Engine Rules (hearts, rest day, review cap, test-out, sync) use the defaults written there until Ben says otherwise. Ask him before building anything that depends on a different answer.
