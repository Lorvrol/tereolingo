# Te Reo Lingo — Exercise Spec

Dec 10, 2026 · @Benjamin Strickland

This spec sets out how each exercise type in the Doc gets its content, builds its options, checks answers and gives feedback, so the lesson player can be built without guesswork.

## Lesson flow

Each lesson walks through the six steps of the Te Whanake drill sequence, and each step draws on a fixed set of exercise types. New items are introduced on an unscored **teach card** (te reo, English, audio, one-line note) before they appear in any exercise.

| Step | Purpose | Exercise types used | Default count in a 12-exercise lesson |
| --- | --- | --- | --- |
| 1. Hear and repeat | Meet the new pattern | Teach card, then Speak and compare | 1–2 teach cards + 1 |
| 2. Recognise | Link sound and meaning | Listen and pick, Match pairs, Sound check | 2 |
| 3. Substitute | Swap one slot in the pattern | Fill the gap | 2 |
| 4. Build | Put the sentence together | Word tiles | 2 |
| 5. Chain | Two or three lines in a row | Role-play (choose the reply), Dialogue listening | 1–2 |
| 6. Use | Produce it without support | Type it, Speak and compare | 1–2 |
| Review | Due items from earlier units | Any type the item has already met | 2–3, mixed in |

- A lesson never shows an item in a harder type before it has passed an easier one: recognise before build, build before type.
- **Change from the Curriculum Plan:** Role-play starts in Stage 1 as *choose the reply*, because Units 1.2 and 1.3 are exchanges (*Ko wai tō ingoa? → Ko Hēmi tōku ingoa.*). The spoken and open versions stay in Stages 3–4.
- The counts are a starting template; the engine rules can tune them after the first units are in use.

## Shared rules

Every typed or chosen answer goes through the same checker, so all exercise types mark the same way. Te reo answers are marked strictly; English answers are marked leniently, because they test understanding rather than English.

### Before comparing

1. Convert the input to Unicode NFC, so a macron typed as a combining mark (a + ̄) matches a precomposed ā.
2. Trim and collapse spaces; ignore case; ignore commas and the final . ? or !; treat a hyphen and a space as the same.
3. Convert doubled vowels to macrons word by word (aa → ā), **except** words on the double-vowel list, such as *whakaahua* and *ātaahua*. The list lives in the content files, not the code.
4. Apply the equivalence list: *ahau* and *au* match each other unless a sentence opts out. Other alternatives are listed on the sentence itself.

### Modern and short forms

Modern forms and common short forms are taught and accepted, even where Te Aka marks them as modern or non-standard (Ben, 10 Dec 2026). The full form stays the main answer where Te Aka gives one, and the short form is listed as an alternative: *Ka kite anō au i a koe* is the answer, *Ka kite anō* also counts. *Pō mārie* is taught as it is.

### Result categories

| Result | When | Counts as | Feedback |
| --- | --- | --- | --- |
| Correct | Matches the main answer | Right | Green; plays the audio |
| Correct, other form | Matches a listed alternative | Right | Green, plus "Also: \<main answer>" |
| Macron error | Matches once macrons are ignored, but they are wrong | **Wrong** | "Check the macrons"; the wrong vowels are highlighted |
| Wrong | Anything else | Wrong | Correct answer with the differences highlighted, audio, meaning |

Macron errors are logged separately so review can show whether macrons or words are the weak point.

### English answers

- Accept the sentence's listed English alternatives, and treat contractions as their full forms (*I'm* = *I am*).
- Allow one typo in English words of five or more letters. Te reo gets no typo allowance.

### Every feedback panel

Shows the result, the correct answer, an audio button, the English meaning and a **Report a problem** link that sends the item back to draft (Curriculum Plan, Content sourcing and verification). The learner taps Continue; nothing advances on a timer.

### Mistakes

- A wrong item comes back later in the same lesson, at least three exercises on, in an easier or equal type. It returns at most twice; after a third miss it is flagged for early review instead of looping.
- Each exercise names its **target items** (a pattern, a sentence, or a kupu). Only targets are graded for spaced repetition; the other words in the sentence are logged as seen.

## Wrong options and tiles

Wrong options teach only if they are close enough to tempt. The player builds them from **contrast sets** in the content files, never at random from the whole course.

### Rules for every multiple-choice option

1. Draw only from items the learner has already met: the current unit or earlier. Sound check is the one exception.
2. Take from the answer's contrast set first, then from the same category (greeting, particle, pronoun, number, place, kupu topic).
3. Never offer a correct answer as a wrong one: check every option against the main answer, its alternatives and the equivalence list (never *au* when the answer is *ahau*).
4. At most one **macron twin** per question: the answer with one macron added or removed (*tēnā koe* → *tena koe*).
5. Three options in Stage 1, four from Stage 2. Shuffle positions every time.

### Contrast sets for Units 1.1–1.3

| Set | Members | Tests |
| --- | --- | --- |
| greet-number | Tēnā koe · Tēnā kōrua · Tēnā koutou | Greeting one, two or three-plus people |
| farewell-who | Haere rā · E noho rā | Who is leaving and who is staying |
| pronoun-sg | ahau / au · koe · ia | I, you, he/she |
| possessive-sg | tōku · tō · tōna | My, your, his/her (as fixed chunks for now) |
| identify | Ko · Nō | Naming versus origin (once 1.4 is reached) |
| minimal-pairs | each 1.1 pair | Short versus long vowels |

The working list is the Sets and lists tab of the content sheet, which also has greet-time (*Mōrena* · *Ata mārie* · *Pō mārie*). Where this table and the sheet differ, the sheet wins.

### Word tiles

- Tiles are the sentence split on spaces, with punctuation removed and shown in lower case except proper nouns. The assembled sentence is capitalised and punctuated for display.
- Words that must stay together are one tile: place names (*Tāmaki Makaurau*) and anything the content marks as a chunk.
- Add wrong tiles from the contrast set: two in Stage 1, three to four later. One may be a macron twin.
- The assembled sentence goes through the shared checker, so a listed alternative order also counts.

## The nine exercise types

Each type below lists what the screen shows, what the learner does, what gets graded and what content it needs. Every audio button also has a slow replay at 0.75× speed.

| Type | Stages | Graded target | Needs |
| --- | --- | --- | --- |
| Sound check | 1, then review | Minimal pair | Audio for both words |
| Listen and pick | 1–4 | Sentence | Audio, English |
| Match pairs | 1–2 | Kupu | English or picture |
| Fill the gap | 1–4 | Pattern | Slot marked in the sentence |
| Word tiles | 1–4 | Sentence and pattern | Chunks, alternatives |
| Type it | 2–4 | Sentence | Alternatives |
| Speak and compare | 1–4 | Sentence | Audio |
| Role-play | 1–4 | Reply sentence | Exchange pairs |
| Dialogue listening | 3–4 | Dialogue | Dialogue record |

### 1. Sound check

- **Shows:** the audio plays on load; two spellings from a minimal pair (*keke* / *kēkē*).
- **Does:** taps the spelling that was said.
- **Variant — same or different:** two words play one after the other; the learner says whether they were the same word.
- **Note:** this type depends entirely on the audio getting vowel length right (see Audio).

### 2. Listen and pick

- **Shows:** a play button and no te reo text; three or four English meanings, or pictures where the item has one.
- **Does:** picks the meaning.
- **Variant — read and pick:** te reo text instead of audio. The player uses this automatically when an item's audio is marked not usable.

### 3. Match pairs

- **Shows:** four pairs in Stage 1, five in Stage 2; te reo on the left (tap to hear), English or pictures on the right.
- **Does:** taps a te reo word, then its partner.
- **Checks:** a wrong match flashes and both cards stay. A kupu matched wrongly at first counts as wrong for that kupu.

### 4. Fill the gap

- **Shows:** the English meaning, then the te reo sentence with its pattern slot blanked: *Greetings to you two* → *Tēnā \_\_\_*, answer *kōrua*.
- **Does:** picks the missing word from the contrast set; from Stage 2 it may type it instead.
- **Graded:** the pattern, not the whole sentence.

### 5. Word tiles

- **Main direction:** English prompt → build the te reo sentence.
- **Variants:** te reo audio → build te reo (listening dictation); te reo text → build the English (early Stage 1 only).
- **Checks:** the assembled sentence through the shared checker.

### 6. Type it

- **Shows:** an English prompt (or audio from Stage 3), a text box and the ā ē ī ō ū row above the keyboard.
- **Does:** types the te reo sentence.
- **Checks:** shared checker, macrons strict. Stage 1 uses Word tiles in this slot instead.

### 7. Speak and compare

- **Shows:** te reo text, English and the model audio.
- **Does:** records up to 10 seconds, then hears the model and their own recording back to back, then rates it **Close** or **Not yet**.
- **Graded:** Close counts as right, Not yet as wrong. The rating is the learner's own, so it is worth being honest.
- **Can't speak now:** a skip button grades nothing and moves speaking items to the next session.
- **Recordings:** stored on the device only. The first and latest recording of each item are kept, so the learner can hear their progress.

### 8. Role-play

- **Stages 1–2 — choose the reply:** a character says a line (audio and text); the learner picks the right reply from three. Wrong replies come from other exchanges in the unit or the contrast set (*Tēnā koutou* to one person).
- **Stages 3–4:** the learner types or says the reply instead.

### 9. Dialogue listening

- **Shows:** a 4–8 line conversation played line by line with the transcript hidden, then two or three Listen and pick questions about it.
- **Spec deferred:** dialogue records are first needed in Stage 3; their format is in Data below, the screen detail can wait.

## Spoken checkpoints

A unit is passed when the learner rates at least 5 of 6 checkpoint prompts as Close. Without automatic speech scoring, the checkpoint relies on honest self-rating, with an option to have a listener mark it instead.

1. The checkpoint gives 6 prompts drawn from the unit's can-do goal, shown as a situation in English with no te reo visible ("Greet two people").
2. The learner says the answer and records it.
3. The model text and audio are revealed; the learner plays both recordings and rates Close or Not yet.
4. 5 or more Close: the unit is passed and the next unit unlocks. Fewer: Not yet items go to early review, and the checkpoint can be retried straight away with fresh prompts.

- **Listener mode:** a toggle hands the marking to someone else. The learner speaks without seeing the model, and the listener taps Pass or Not yet for each prompt.
- **Prompt examples for Stage 1:** 1.1 reads minimal pairs aloud (the one checkpoint that shows te reo, because it tests sounds); 1.2 greets one, two and many people and farewells someone leaving and someone staying; 1.3 asks and answers names.
- Checkpoint prompts are content: each unit file lists them, with the sentence ids that count as correct answers.

## Audio

Audio is generated with ElevenLabs on the free plan, using the `eleven_v3` model, which lists Māori among its languages. The reviewer listens to each clip before it is used. espeak-ng was tried on 10 Dec 2026 and rejected as too robotic. Recordings by a person replace generated clips whenever possible; until a speaker is found, this replaces the Curriculum Plan's rule of fluent-speaker recordings only.

| Option | Cost | Status |
| --- | --- | --- |
| ElevenLabs free plan, `eleven_v3` ([languages](https://elevenlabs.io/docs/help-center/other/what-languages-do-you-support)) | Free, 10,000 credits a month ([pricing](https://www.elevenlabs.io/pricing)) | **Default.** Non-commercial use only; credit elevenlabs.io if the app is ever shared ([terms](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform)) |
| Papa Reo, Te Hiku Media | Access by token, on application | Apply once the app works ([Kaitiakitanga Licence](https://github.com/TeHikuMedia/Kaitiakitanga-License/blob/tumu/papareo_api.md)) |
| A person recording | — | Replaces generated audio whenever possible |
| espeak-ng Māori voice | Free, offline | Rejected on 10 Dec 2026: too robotic |

### Rules

1. Audio is made once by `generate_audio_elevenlabs.py`, run in Claude Code on Ben's computer, not live in the app: one MP3 per item, named by its id. It skips files that already exist, so a re-run spends no credits on clips already made.
2. **Voice:** designed voices of Ben's own, which the API can use on the free plan: Te Reo Lingo – Tāne (male, main voice, ID 3ze1IEpE11guyLxCAShw) and Te Reo Lingo – Wahine (female, ID MDhy6lbN5UQsuFI7BgCH), both saved 13 Dec 2026. The main voice is, set as `ELEVENLABS_VOICE_ID`. Not a Default voice: ElevenLabs retires those on 31 Dec 2026 ([notice](https://elevenlabs.io/docs/help-center/product/voice-customization/my-voices/how-do-i-access-eleven-labs-default-voices)).
3. **API key:** kept only in the project's `.env` file, which git ignores. The key is limited to Text to Speech and given a credit quota. It never goes into a chat or a commit.
4. Every item records where its audio came from: `audio_source` is `elevenlabs`, `papareo` or `human`. The script logs the model and voice of each clip in `audio/audio_log.csv`.
5. Every clip gets `audio_ok` (true or false) after the reviewer listens. When it is false: Listen and pick switches to read and pick, Sound check skips the item, and Speak and compare shows text only.
6. Sound check uses a minimal pair only when **both** clips are approved. Generate and check the Unit 1.1 pairs first: if long vowels are not audibly long, Sound check stays off until better audio exists.
7. When the voice says a word wrongly, the item's `say_as` field gives the generator a respelling, and only that id is regenerated (`--only <id> --force`). The text the learner sees never changes.
8. Slow replay uses the browser's playback rate (0.75×) with pitch kept, so no second file is needed.

## Tikanga units

Units marked `"tikanga": true` (karakia, pepeha, pōwhiri) run in a plain mode: they teach and practise but never score as a game.

| Player feature | Ordinary unit | Tikanga unit |
| --- | --- | --- |
| Points and streak credit | Yes | Streak credit only |
| Timers, hearts, leaderboards | As set by the engine rules | Never |
| Celebration sounds and animations | Yes | Plain completion screen |
| Exercise types | All | Teach card, Listen and pick, Speak and compare; pepeha frames may also use Fill the gap and Word tiles |
| Karakia text | — | Never cut into tiles or gaps; heard, read and spoken whole |

- **Culture notes** open each unit as a card and stay in the glossary. They can be checked with plain recognition questions (who says *Haere rā*?), never trick questions.
- **Pepeha (Unit 1.9)** needs its own builder screen, where the learner enters their own maunga, awa and so on, with the non-whakapapa form from the Curriculum Plan. It is outside Units 1.1–1.3 and will be specified with that unit.

## Data

The exercises above need a few fields beyond the Curriculum Plan's records, and five small new files. Content is written and reviewed in the [content sheet](https://claude.ai/artifact/3142YHixSNowji73hgemz6), one tab per file; a build script turns the sheet's export into the JSON the app reads.

### Sentence record, with the new fields

```json
{
  "id": "s-1.3-001",
  "unit": "1.3",
  "maori": "Ko Hēmi tōku ingoa.",
  "english": "My name is Hēmi.",
  "pattern": "ko-identify",
  "kupu": ["ko", "tōku", "ingoa"],
  "gaps": ["tōku"],
  "alternatives": [],
  "english_alternatives": ["I'm called Hēmi."],
  "chunks": [],
  "contrast_set": "possessive-sg",
  "say_as": null,
  "audio": "audio/s-1.3-001.mp3",
  "audio_source": "espeak",
  "audio_ok": false,
  "status": "draft",
  "reviewed_by": null,
  "dialect_note": null,
  "note": "tōku taught as a fixed phrase until Unit 2.8"
}
```

| New field | Used by |
| --- | --- |
| `gaps` | Fill the gap: words that may be blanked |
| `alternatives`, `english_alternatives` | Shared checker |
| `chunks` | Word tiles: words kept as one tile |
| `contrast_set` | Wrong options and wrong tiles |
| `say_as`, `audio_source`, `audio_ok` | Audio |
| `note` | Teach card and feedback panel |

Kupu records take the same audio, status and alternative fields, plus `topic` (for Match pairs) and `image` (optional).

### New files

| File | Holds |
| --- | --- |
| `content/minimal_pairs.json` | Unit 1.1 pairs: both words, both meanings, audio for each |
| `content/exchanges.json` | Role-play: a prompt sentence id and the reply sentence ids that answer it |
| `content/contrast_sets.json` | The sets in Wrong options and tiles |
| `content/lists.json` | The equivalence list (*ahau* = *au*) and the double-vowel list |
| `content/dialogues.json` | Stage 3 onward: speakers, lines as sentence ids, questions |

### Unit and lesson records

- The unit record gains `culture_note` and `checkpoint_prompts`, each prompt with its English situation and the sentence ids that count as correct.
- A lesson record lists only its `new_items`. The player builds the exercises from those items using the lesson-flow template, so lessons never hand-author individual exercises.

## Open questions

- [ ] Long vowels: tested by Ben on 13 Dec 2026 in the ElevenLabs app, voice Kylee (New Zealand accent, voice ID pcKdPWtbF6bM9o7NHjCI), language set to Māori. The minimal pairs came through well.
- [ ] Kylee is a Voice Library voice, and library voices can't be used through the API on the free plan ([ElevenLabs](https://elevenlabs.io/docs/eleven-creative/quickstart.md)). Decided 13 Dec 2026: two designed voices instead (see Audio, rule 2), using 2 of the 3 free custom slots.
- [ ] Should a typed answer that means the same thing in different words count, such as *Ko Hēmi ahau* for "My name is Hēmi"? Current rule: only if the sentence lists it as an alternative.
- [ ] Hearts or no hearts in ordinary units? To be decided in the engine rules.
- [ ] Pictures for Match pairs and Listen and pick: free icons, own photos, or none in version 1?
- [ ] Papa Reo: apply for access once the app works? Access is granted to uses that fit tikanga Māori and Māori data-sovereignty principles ([licence](https://github.com/TeHikuMedia/Kaitiakitanga-License/blob/tumu/papareo_api.md)).

## Sources

- Te Reo Lingo — Curriculum Plan (lesson flow, exercise list, data layout)
- [ElevenLabs pricing](https://www.elevenlabs.io/pricing) and [publishing terms for free-plan content](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform)
- [Te Hiku Media: Papa Reo API Kaitiakitanga Licence](https://github.com/TeHikuMedia/Kaitiakitanga-License/blob/tumu/papareo_api.md)
- espeak-ng 1.51 Māori voice, tested on 10 Dec 2026 by generating pronunciations for minimal pairs and greetings
