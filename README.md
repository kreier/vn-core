# vn-core

Smartphone-first offline Progressive Web App (PWA) to train the **5,000 most common Vietnamese words**.

Live hosting targets:
- **Firebase Hosting (Spark plan):** https://vn-core.web.app
- **GitHub Pages:** automated via [`.github/workflows/pages.yml`](.github/workflows/pages.yml)

## Features

- **5,000 real Vietnamese words** ranked by frequency (including 2,800+ multi-syllable compounds), with English meanings, fuller definitions, Hà Nội IPA pronunciations, minimal-pair diacritic distractors, and **3,580 real example sentences**.
- **100% offline-first PWA:** Service Worker precaches the app shell, fonts (`Be Vietnam Pro`), and dictionary (`public/data/words.json`, ~360 KB gzipped).
- **Offline progress database (IndexedDB):** Tracks per-word spaced repetition mastery (levels 0–5), daily logs, streaks, XP, accuracy, and preferences right on the user's device, with persistent storage request + JSON Export/Import backup.
- **3 test modes** (+ Mixed rotation):
  - **Meaning & Definition**
  - **Spelling & Diacritics** (minimal-pair tones & vowel marks)
  - **Example Sentences** (fill-in-the-blank in context)
- **3 difficulty levels:**
  - **Level 1 (Pick):** Multiple-choice recognition
  - **Level 2 (Build):** Reverse prompts, minimal-pair context choices & syllable diacritic picker
  - **Level 3 (Write):** Full Vietnamese typing with exact diacritics, character-by-character diff feedback, built-in diacritic quick-bar, optional Telex assist (`aa→â`, `aw→ă`, `s/f/r/x/j` tones), and old/new tone placement equivalence (`hòa` == `hoà`).
- **Streaks & Rank Progression:** Daily streak flame, session hot streak bonus XP, 7-day activity chart, XP rank levels (*Người mới* → *Bậc thầy*), and mastery breakdown across 4 frequency tiers.

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

## Deployment

### Firebase Hosting (Spark Plan)
```bash
npm run build
firebase deploy --only hosting
```

### GitHub Pages
Pushes to `main` trigger [`.github/workflows/pages.yml`](.github/workflows/pages.yml) using the latest official GitHub Actions (`actions/checkout@v7`, `actions/setup-node@v7`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`) with `VITE_BASE_PATH=/vn-core/`.

## Rebuilding the Dataset

```bash
python3 scripts/build_dataset.py --data-dir /path/to/raw/data
```

Raw inputs:
- `vn_word_frequencies.tsv` from [tabidots/vn-freqs](https://github.com/tabidots/vn-freqs) (Leipzig Corpora & OpenSubtitles2016)
- `kaikki.org-dictionary-Vietnamese.jsonl` from [Kaikki.org / English Wiktionary](https://kaikki.org/dictionary/Vietnamese/index.html) (**CC BY-SA 4.0**)
- `vie-eng.zip` from [ManyThings.org / Tatoeba](https://www.manythings.org/anki/) (**CC BY 2.0 FR**)
