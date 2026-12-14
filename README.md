# Te Reo Lingo

A personal, offline web app for learning te reo Māori. The build brief is in
[CLAUDE.md](CLAUDE.md); the decisions it relies on are in [docs/](docs/).

## Commands

```bash
npm install              # once, after cloning
npm run dev              # run the app at http://localhost:5173
npm test                 # run the tests
npm run import-content   # re-read content/te-reo-lingo-content.xlsx
```

## Content

The content sheet is the source of truth. After downloading a new copy into
`content/te-reo-lingo-content.xlsx`, run `npm run import-content`. It checks the sheet
and writes `public/content/*.json` (what the app reads) and `tools/items.csv` (what the
audio generator reads). If the sheet has errors, it lists them with row numbers and
writes nothing. Warnings are things to look at that don't stop the import.

Never edit `public/content/` by hand: the next import overwrites it.
