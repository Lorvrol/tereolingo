# Te Reo Lingo — Learning Engine Rules

Dec 13, 2026 · @Benjamin Strickland

These rules decide what the app teaches next, when an item comes back for review, and when a lesson, unit or stage is passed. They sit beside the Doc, which covers how each exercise looks and is marked.

## At a glance

&#91;embedded content: card life cycle · 4 states, 1 loop back\]

A card moves from its teach card into its first lesson, then into review on dates set by FSRS. Mastery is a label, not an exit: a wrong answer sends any card back to short intervals.

## What gets scheduled

Every kupu, sentence, pattern and minimal pair is a **card** with its own review schedule. A card enters the schedule the first time it is graded in an exercise; the unscored teach card only introduces it.

Each graded exercise turns into one of three ratings for its target cards:

| Exercise result | Rating | Why |
| --- | --- | --- |
| Right first time in a recall exercise (Word tiles, Type it, Role-play, Speak and compare rated Close) | Good | The learner produced the te reo |
| Right first time in a recognition exercise (Listen and pick, Match pairs, Sound check, Fill the gap by choosing) on a card already reviewed once | Hard | Recognising is easier than recalling, so intervals grow more slowly |
| Right first time in a recognition exercise on a brand-new card | Good | The first meeting is always recognition |
| Wrong, including a macron error, or Speak and compare rated Not yet | Again | The card comes back soon |

- **One rating per card per day.** The first graded result of the day sets it; later results that day are logged but don't move the schedule. A wrong answer that is put right later in the same lesson stays Again.
- **No Easy rating.** The app never asks the learner to judge difficulty.
- A skipped speaking exercise rates nothing.
- Macron errors are counted separately on the card, so the review screen can show which words keep losing their macrons.

## Spaced repetition

The schedule uses FSRS through the `ts-fsrs` package (version 6, MIT licence), with its default parameters until there is enough history to personalise them.

| Setting | Value | Effect |
| --- | --- | --- |
| Target recall | 90% | A card is due when the chance of remembering it drops to 90% |
| Longest interval | 365 days | Nothing goes unseen for more than a year |
| Fuzz | On | Spreads reviews so cards learned together don't all fall due on one day |
| Same-day learning steps | Off | Short-term repetition happens inside the lesson (the mistake re-queue), so FSRS works in days |
| Personalised parameters | After about 1,000 reviews | The FSRS optimiser fits the schedule to the learner's own memory |

A card counts as **mastered** once its stability passes 21 days, meaning it would still be remembered three weeks after the last review. Mastery is shown on the path; it never takes a card out of review.

## Building a session

There are two kinds of session: a **lesson**, which teaches a lesson's new items with some review mixed in, and a **review session**, which only revisits due cards. Both run about 12 graded exercises, roughly 5–8 minutes.

### A lesson

1. Teach cards for the lesson's new items (3–5 items, as listed in the content sheet's Lessons tab).
2. About 9 exercises on those new items, following the six-step lesson flow in the Exercise Spec.
3. About 3 review exercises on due cards, mixed in after step 3 of the flow. Pick the most overdue first, preferring the current unit. With nothing due, use the unit's least stable cards.
4. Mistakes re-queue as the Exercise Spec says; the lesson ends when every exercise has been answered right once.

### A review session

- 12 exercises from due cards, lowest chance of recall first.
- At most 50 reviews a day. With more than 20 cards due, the home screen suggests a review session before the next lesson, but lessons stay open.

### Choosing the exercise type for a review

The type gets harder as the card gets stronger, within each stage's limits from the Exercise Spec (no Type it in Stage 1):

| Card stability | Exercise types used |
| --- | --- |
| Under 3 days | Listen and pick, Match pairs, Sound check |
| 3 to 21 days | Fill the gap, Word tiles, Role-play |
| Over 21 days | Type it, Speak and compare, Word tiles from audio |

### Daily goal

One lesson or one review session a day keeps the streak.

## Passing and unlocking

The path opens one step at a time: finishing a lesson opens the next lesson, and passing a unit's spoken checkpoint opens the next unit.

| Step | Passed when | Opens |
| --- | --- | --- |
| Lesson | Every exercise answered right once (mistakes re-queued) | The next lesson in the unit |
| Unit checkpoint | Available once all 6 lessons are done; passed with 5 of 6 prompts rated Close | The next unit |
| Stage | Every unit in it passed | The next stage |

- Finished lessons can be replayed at any time. A replay rates cards like any other session.
- **Unit strength** on the path is the average chance of recall across the unit's cards. Under 70%, the unit shows as needing practice, and tapping it starts a review session of that unit only.
- A failed checkpoint sends its Not yet items to early review and can be retried straight away.

## Patterns

A pattern card is reviewed through a sentence that uses it, never through the frame on its own. That way the learner practises the grammar in a sentence they haven't just seen.

1. When a pattern is due, pick a sentence tagged with that pattern which the learner has already met, avoiding the last 3 used for it.
2. Run Fill the gap on the sentence's pattern slot, or Word tiles at higher stability (see Building a session).
3. The rating goes to the pattern card. The sentence card gets only a "seen" mark unless it is also due.

The app never builds a new sentence by swapping words into a frame. Every sentence it shows comes from the content sheet, where it can be reviewed, in line with the Curriculum Plan's accuracy-first principle. Generated substitutions can be considered later, once slot lists have been reviewed.

## Motivation

The app keeps a streak and points but has no hearts or lives: with one learner and no competition, a mistake should cost a re-queue, not a locked lesson. This settles the hearts question left open in the Exercise Spec, unless Ben prefers otherwise.

| Feature | Rule |
| --- | --- |
| Streak | One finished lesson or review session in a day (NZ time) adds a day |
| Rest day | One missed day a week doesn't break the streak |
| Points | 10 for a lesson or review session, +5 if nothing was answered wrong |
| Tikanga units | Streak credit only, no points (Exercise Spec, Tikanga units) |
| Hearts, timers, leaderboards | None |

The home screen shows the streak, today's points and the number of cards due.

## Progress data

All progress lives in the browser's IndexedDB on the device, with no account or server. An export button saves everything as one JSON backup file, and an import button restores it, so progress survives a cleared browser or moves to another device.

| Store | One record per | Holds |
| --- | --- | --- |
| `cards` | Card | FSRS state (due, stability, difficulty, reps, lapses, last review), macron error count, mastered flag |
| `reviewLog` | Graded answer | Time, card id, exercise type, result category, rating, time taken in ms |
| `lessons` | Lesson | Completed date, times replayed |
| `units` | Unit | Checkpoint passed date and score |
| `recordings` | Card | First and latest Speak and compare recordings (audio blobs) |
| `meta` | — | Streak, rest-day use, points by day, settings, content version |

- `reviewLog` keeps every answer, because the FSRS optimiser needs that history.
- When the content files change, cards whose ids still exist keep their progress; cards for removed items are archived, not deleted.
- Recordings stay out of the JSON backup by default, to keep it small; a checkbox includes them.

## Open questions

- [ ] No hearts: agreed?
- [ ] Is one rest day a week right, or none?
- [ ] Is 50 reviews a day the right cap?
- [ ] Should a unit allow a test-out checkpoint for skipping ahead?
- [ ] Sync between phone and PC later, or is the JSON backup enough?
