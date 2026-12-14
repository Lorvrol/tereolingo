# Te Reo Lingo: audio with ElevenLabs

Audio for every kupu, sentence and minimal-pair word is made once with the
ElevenLabs API and saved as MP3 files named by item id. The app never calls
ElevenLabs itself.

## One-time setup (Ben does this, not Claude)

1. In the ElevenLabs app (ElevenCreative), choose a voice from the **Voice Library**,
   not a Default voice: Default voices expire on 31 December 2026. Add it to
   My Voices and copy its **voice ID**.
2. Developers → API Keys → Create key, named `Te Reo Lingo`:
   - give it **Text to Speech** access only;
   - set a **credit quota** (for example 8,000) so it can't use the whole month's allowance.
3. In the project folder, copy `.env.example` to `.env` and type in the key and
   voice ID yourself. Never paste the key into a chat.
4. Make sure `.env` is listed in `.gitignore`. A key pushed to public GitHub is
   disabled automatically by ElevenLabs.

## Generating audio (Claude Code can run these)

```
python3 generate_audio_elevenlabs.py items.csv audio --dry-run     # what would be made, character count
python3 generate_audio_elevenlabs.py items.csv audio --only mp-    # minimal pairs first: listen before going on
python3 generate_audio_elevenlabs.py items.csv audio               # everything still missing
```

- Existing files are skipped, so re-running costs nothing for clips already made.
  `--force` regenerates.
- Every clip is logged in `audio/audio_log.csv` (id, text, model, voice), which feeds
  the `audio_source` field.
- If a word is mispronounced, put a respelling in the item's `say_as` column and
  regenerate just that id with `--only <id> --force`.
- Model: `eleven_v3` by default (it lists Māori). Override with `ELEVENLABS_MODEL`.

## Rules

- Free plan: about 10,000 credits a month, personal and non-commercial use only.
  If the app is ever shared, credit "elevenlabs.io".
- Every clip still needs a listen before `audio_ok` is set to true (Exercise Spec, Audio).
- `items.csv` is exported from the content sheet (ids and te reo text).
