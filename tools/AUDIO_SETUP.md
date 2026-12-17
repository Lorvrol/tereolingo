# Te Reo Lingo: audio with ElevenLabs

Audio for every kupu, sentence and minimal-pair word is made once with the
ElevenLabs API and saved as MP3 files named by item id. The app never calls
ElevenLabs itself.

## One-time setup (Ben does this)

1. In the project folder run `npx -y @elevenlabs/cli@latest onboard init`.
   It opens a browser page to approve an API key and saves it to `.env`.
   (Or create a key by hand under Developers → API Keys, Text to Speech only,
   with a credit quota, and type it into `.env` after `ELEVENLABS_API_KEY=`.)
2. Add the main voice to `.env`:
   `ELEVENLABS_VOICE_ID=3ze1IEpE11guyLxCAShw` (Te Reo Lingo – Tāne).
   The second voice, Te Reo Lingo – Wahine, is `MDhy6lbN5UQsuFI7BgCH`.
   Both are Ben's own designed voices, so the API can use them on the free plan.
3. Make sure `.env` is in `.gitignore`. Never paste the key into a chat.

## Generating audio (Claude Code can run these)

```
python3 tools/generate_audio_elevenlabs.py tools/items.csv public/audio --dry-run   # what would be made, character count
python3 tools/generate_audio_elevenlabs.py tools/items.csv public/audio --only mp-  # minimal pairs first: listen before going on
python3 tools/generate_audio_elevenlabs.py tools/items.csv public/audio             # everything still missing
```

- `tools/items.csv` (id, text, say_as) is written by the content import script.
- Existing files are skipped, so re-running costs nothing for clips already made.
  `--force` regenerates.
- Every clip is logged in `public/audio/audio_log.csv` (id, text, model, voice).
- If a word is mispronounced, put a respelling in the item's `say_as` column and
  regenerate just that id with `--only <id> --force`. A whole id matches only
  that item (`--only k-to` won't also make `k-toku`); anything else is a prefix
  (`--only mp-`, `--only s-1.3-`). `--only` can be given more than once.
- After a batch, run `npm run import-content` so the app sees the new clips, then
  open **Audio check** in the app to listen and approve them.
- The script sends each text with a capital first letter and closing punctuation
  (`kōrua` goes as `Kōrua.`): eleven_v4 spells some lower-case words out letter by
  letter. The words never change, and the log keeps the text as written. `ōku` was
  still spelled out, so its clip was made from `Ōku!`; a Say as respelling would replace it.
- Model: `eleven_v4` by default: it lists Māori and accepts `language_code=mi`. `eleven_v3`
  does neither (it read the minimal pairs like English). Override with `ELEVENLABS_MODEL`.
- To voice a second speaker, run again with `ELEVENLABS_VOICE_ID` set to the Wahine
  voice and a different output folder.

## Rules

- Free plan: about 10,000 credits a month, roughly 1 credit per character;
  personal, non-commercial use only. If the app is ever shared, credit "elevenlabs.io".
- Every clip still needs a listen before `audio_ok` is set to true (Exercise Spec, Audio).
