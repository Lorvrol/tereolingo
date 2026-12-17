#!/usr/bin/env python3
"""Generate te reo audio for Te Reo Lingo with the ElevenLabs API.

Usage (from the project folder):
    python3 tools/generate_audio_elevenlabs.py tools/items.csv public/audio --dry-run       # count characters, call nothing
    python3 tools/generate_audio_elevenlabs.py tools/items.csv public/audio --only mp-      # minimal pairs only
    python3 tools/generate_audio_elevenlabs.py tools/items.csv public/audio                 # everything not yet generated
    python3 tools/generate_audio_elevenlabs.py tools/items.csv public/audio --only k-to --force   # redo one clip

items.csv columns: id, text, and optionally say_as. say_as replaces what the voice
reads (for example a respelling) without changing the text the learner sees.

Settings come from environment variables, or from a .env file in the current folder:
    ELEVENLABS_API_KEY   your key (keep it out of git)
    ELEVENLABS_VOICE_ID  the voice to use, copied from My Voices in the ElevenLabs app
    ELEVENLABS_MODEL     optional, default eleven_v4 (lists Māori and accepts language_code=mi)

Existing files are skipped, so re-running only fills gaps and spends no credits on
clips you already have. Use --force to regenerate. Standard library only.
"""
import argparse
import csv
import json
import os
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

DEFAULT_MODEL = "eleven_v4"
OUTPUT_FORMAT = "mp3_44100_128"  # the API's default, available on the free plan


def load_dotenv(path: Path) -> None:
    """Read KEY=VALUE lines into os.environ without overriding what is already set."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def as_prompt(text: str) -> str:
    """The text as the voice gets it: a capital first letter and closing punctuation.

    eleven_v4 spells some lower-case single words out letter by letter (kōrua came out
    as "K-O-R-U-A"); "Kōrua." is read as a word. The words themselves never change,
    and the log keeps the text as written.
    """
    text = text.strip()
    if text[:1].islower():
        text = text[:1].upper() + text[1:]
    if text and text[-1] not in ".?!…":
        text += "."
    return text


def tts(base_url, api_key, voice_id, model, text, language_code):
    """Return MP3 bytes for one piece of text. Raises urllib.error.HTTPError on failure."""
    body = {"text": text, "model_id": model}
    if language_code:
        body["language_code"] = language_code
    request = urllib.request.Request(
        f"{base_url}/v1/text-to-speech/{voice_id}?output_format={OUTPUT_FORMAT}",
        data=json.dumps(body).encode("utf-8"),
        headers={"xi-api-key": api_key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("items_csv")
    parser.add_argument("out_dir")
    parser.add_argument("--only", action="append", default=[], metavar="ID_OR_PREFIX",
                        help="only this id, or ids starting with this prefix if no id matches "
                             "exactly (repeatable), e.g. --only mp- or --only k-to")
    parser.add_argument("--force", action="store_true", help="regenerate files that already exist")
    parser.add_argument("--dry-run", action="store_true", help="list what would be generated and the character count")
    parser.add_argument("--no-language-code", action="store_true", help="don't send language_code=mi")
    args = parser.parse_args()

    load_dotenv(Path.cwd() / ".env")
    api_key = os.environ.get("ELEVENLABS_API_KEY", "")
    voice_id = os.environ.get("ELEVENLABS_VOICE_ID", "")
    model = os.environ.get("ELEVENLABS_MODEL", DEFAULT_MODEL)
    base_url = os.environ.get("ELEVENLABS_BASE_URL", "https://api.elevenlabs.io").rstrip("/")

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    with open(args.items_csv, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    # An --only value that is a whole id means just that id (so --only k-to doesn't also
    # regenerate k-toku and k-tona); anything else is a prefix, like --only mp-.
    all_ids = {row["id"].strip() for row in rows}

    def wanted(item_id):
        return any(item_id == p if p in all_ids else item_id.startswith(p) for p in args.only)

    todo = []
    for row in rows:
        item_id = row["id"].strip()
        if args.only and not wanted(item_id):
            continue
        target = out / f"{item_id}.mp3"
        if target.exists() and not args.force:
            continue
        spoken = unicodedata.normalize("NFC", (row.get("say_as") or "").strip() or row["text"].strip())
        todo.append((item_id, spoken, target))

    chars = sum(len(s) for _, s, _ in todo)
    print(f"{len(todo)} clips to generate, {chars} characters (model {model}).")
    if args.dry_run or not todo:
        for item_id, spoken, _ in todo:
            print(f"  {item_id}: {spoken}")
        return 0

    if not api_key or not voice_id:
        print("Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID (in .env or the environment) first.")
        return 2

    language_code = None if args.no_language_code else "mi"
    log_path = out / "audio_log.csv"
    new_log = not log_path.exists()
    with open(log_path, "a", newline="", encoding="utf-8") as log_file:
        log = csv.writer(log_file)
        if new_log:
            log.writerow(["id", "spoken_text", "audio_source", "model", "voice_id", "file"])
        for item_id, spoken, target in todo:
            for attempt in range(6):
                try:
                    audio = tts(base_url, api_key, voice_id, model, as_prompt(spoken), language_code)
                    break
                except urllib.error.HTTPError as err:
                    detail = err.read().decode("utf-8", "replace")
                    if err.code in (400, 422) and language_code and "language" in detail.lower():
                        print("  The model rejected language_code; continuing without it.")
                        language_code = None
                        continue
                    if err.code == 429 and attempt < 5:
                        wait = 2 ** attempt
                        print(f"  Rate limited; waiting {wait}s.")
                        time.sleep(wait)
                        continue
                    print(f"Stopped at {item_id}: HTTP {err.code}\n{detail}")
                    if err.code == 401:
                        print("Check the key, its Text to Speech permission and its credit quota.")
                    return 1
                except urllib.error.URLError as err:
                    if attempt < 5:
                        time.sleep(2 ** attempt)
                        continue
                    print(f"Stopped at {item_id}: {err.reason}")
                    return 1
            target.write_bytes(audio)
            log.writerow([item_id, spoken, "elevenlabs", model, voice_id, target.name])
            log_file.flush()
            print(f"  {item_id}: {spoken}")
    print(f"Done. Files are in {out}; details in {log_path.name}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
