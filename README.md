# Study

A personal spaced repetition app for the material I teach from, starting with Motivational Interviewing and shoulder anatomy. Every card comes from my own notes. Anything my notes don't cover is marked `GAP` and kept out of reviews until I fill it in.

It runs in the browser, works offline, and installs on my phone from **https://ey3three.github.io/study/**.

## Run it on my laptop

You need [Node.js](https://nodejs.org) 22 or newer. The first time, install the dependencies:

```bash
npm install
```

Then start the app:

```bash
npm run dev
```

Open http://localhost:5173/study/. The app is also served on your Wi‑Fi address (shown in the terminal), so you can open it on your phone too, but only the GitHub Pages link can be installed.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests for scoring, scheduling, streak and merging |
| `npm run check-decks` | Checks every deck file for mistakes |
| `npm run build` | Checks the decks and builds the app into `dist/` |

## Install it on my phone

Open https://ey3three.github.io/study/ in Safari (iPhone) or Chrome (Android), then choose **Share → Add to Home Screen** (iPhone) or **Install app** (Android). It opens full screen and works offline.

Each push to `main` tests, builds and publishes the app. For the very first deploy, go to the repository's **Settings → Pages** and set **Source** to **GitHub Actions**.

## Add or edit a deck

Decks are JSON files in [`decks/`](decks). Every file there becomes a deck. After editing, run `npm run check-decks`.

```jsonc
{
  "id": "shoulder",                 // short, unique, never changes
  "title": "Shoulder anatomy",
  "source_url": "https://app.notion.com/p/…",   // the Notion page the deck comes from
  "concepts": [{ "id": "rotator-cuff", "label": "Rotator cuff" }],
  "cards": [
    {
      "id": "sh-001",               // unique in the deck; never reuse one, progress is saved under it
      "type": "mc",                 // multiple choice (the default when "type" is left out)
      "concept": "rotator-cuff",
      "source_url": "https://app.notion.com/p/…",  // shown as "From your notes in Notion" after answering
      "q": "Question",
      "o": ["Option A", "Option B", "Option C", "Option D"],
      "c": 0,                       // index of the right option, counting from 0
      "x": "Explanation shown after answering",
      "ok": "Line shown when I'm right",
      "no": "Line shown when I'm wrong"
    },
    {
      "id": "sh-002",
      "type": "flip",               // prompt on the front, answer on the back, I grade myself
      "concept": "rotator-cuff",
      "source_url": "https://app.notion.com/p/…",
      "front": "Prompt",
      "back": "Answer",
      "x": "Optional extra note"
    }
  ]
}
```

- **Only copy from my notes.** If a field's text isn't in my notes yet, write `"GAP"` as its value, or list the field in `"gaps": ["x"]`. The card then shows under *Needs your notes* on its deck page and stays out of reviews.
- `"to_confirm": ["concept"]` marks a value Claude filled in (never study content) for me to check. Delete the line once I've confirmed it.
- `x`, `ok`, `no` and `concept` are optional. Classify, rewrite and map cards come in later phases.
- Fixing a typo in a card keeps its progress. Changing a card's `id` starts it over.

## How scoring works

- **Scheduling** uses [FSRS](https://github.com/open-spaced-repetition/ts-fsrs). Each card comes back right before I'd likely forget it, aiming for 90% recall.
- **Multiple choice:** right counts as *Good* and wrong as *Again*. **Flip cards:** I grade myself *Again*, *Hard*, *Good* or *Easy*.
- **XP follows real recall.** A card I knew for sure earns about 1 XP. A hard card remembered after a long gap earns 15–25. A miss earns 1, so honest grading never costs me. A brand new card earns 5.
- **No farming.** Only due cards earn XP, at most once per card per day. *Practice anyway* (on a deck's page) drills any card at any time, but earns nothing and doesn't move the schedule.
- **Levels:** each deck levels up from its own XP.
- **Streak:** a day counts when I answer at least one card. One missed day a week is covered automatically by a freeze. Two missed days in a row, or a second miss in the same week, ends the streak.
- **Progress** compares this week's XP with last week's and shows my personal bests.

All of this is recalculated from a log of my answers, so nothing can drift out of step.

## Back up my progress

Progress is stored in the browser (IndexedDB), separately on each device.

- **Settings → Export backup** downloads `study-progress-<date>.json`.
- **Settings → Import backup** merges a backup into the device. Nothing is overwritten; answers already there are skipped.

## Sync laptop and phone

Sync keeps devices in step through one private GitHub Gist.

1. On GitHub, go to **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token**. Tick only **gist** and generate it.
2. In the app on each device, go to **Settings → Sync between devices**, paste the token and tap **Save token**.
3. Tap **Sync now** whenever you switch devices. Each device merges the other's answers, so nothing is lost even if both were used offline.

The token stays on the device. It's never in a backup file or in this repository.

## Project layout

```
decks/            deck files (my notes, as cards)
src/core/         pure logic: scheduling, scoring, streak, review log (tested)
src/store/        IndexedDB, backup files, Gist sync
src/cards/        one component per card type
src/screens/      Today, Decks, Progress, Settings, review session
tests/            Vitest tests
scripts/          deck checker
```

## Roadmap

1. ✅ Multiple choice and flip cards, FSRS, XP, levels, streak, daily review, backup, sync
2. Classify and rewrite cards, mastery stages (Study → Practice → Rehearse → Teach), daily quest, weekly boss round, badges
3. Map rebuild with the GRINDE review
4. Pull decks from Notion, so my Notion pages are the one source of truth
