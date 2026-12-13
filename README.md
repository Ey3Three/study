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

## Edit cards in Notion

Cards live in the Notion database [Study Cards](https://app.notion.com/p/42eda0eb6b0e8192a4f4cc6acac9bedb), one row per card. The files in `decks/` are now generated from it, so edit cards in Notion, not in the JSON.

| Property | Used for |
|---|---|
| Prompt | The question (multiple choice), front (flip), quote (classify), directive cue (rewrite) or title (map) |
| Card ID | The card's permanent id. **Never change it**: your progress is tied to it. Leave it empty on a new card and the pull gives it one from the page id. |
| Deck, Type, Concept | Which deck, which kind of card, which concept |
| Order | Position in the deck |
| Answer | Back (flip), right category (classify), my example (rewrite) |
| Options, Correct option | One option per line, and the number of the right one (1 = first). Classify cards list their categories here. |
| Explanation, Right line, Wrong line | Shown after answering |
| Task | The rewrite card's label |
| Source | The Notion page the card comes from |
| Drive source | The Google Doc in my Drive library that backs the card. The answer side links to it |
| Cited as | How I cite that source out loud ("Jason Module 3, rotator cuff"). Shown with the link, so I practice naming the source along with the answer |
| In my words | My own version of the answer. The app shows it first, with the source's wording and citation under it, and every card links to its own row here so I can rewrite it whenever it stops sounding like me. The nightly study loop never writes in it; it checks my words against the Drive source and opens a GAP note if they claim more than the source says |
| Info type | Procedural, Analogous, Conceptual, Evidence or Reference (PACER). The card shows the type, and the answer side asks the question that fits it. The nightly loop fills it on new cards and on cards where it's empty; I can change it any time |
| To confirm | What I still need to check (concept, task, groups) |
| Status | **Paused** keeps a row out of the app without deleting it |

- An empty required field becomes **GAP**, and the card waits in "Needs your notes" until I fill it.
- A map card keeps its keywords, groups and links as JSON in a code block in the page body.
- A new Concept option works straight away, but add it to [`notion.config.json`](notion.config.json) so its id stays fixed if I rename it.

**Pulling.** The **Pull decks from Notion** action runs every day, and on demand from **Actions → Pull decks from Notion → Run workflow**. It reads the database, checks every card, and if anything changed it runs the tests, commits the decks and deploys the app. If a row is broken (say, two cards share a Card ID) it stops, changes nothing, and the run's log says which row to fix.

**One-time setup.**
1. In Notion, go to **Settings → Connections → Develop or manage integrations → New integration**. Make it an internal integration in this workspace and give it **Read content** only.
2. Open the Study Cards database, then **••• → Connections → Connect to** and choose the integration.
3. Copy the integration's secret. In this repo on GitHub, go to **Settings → Secrets and variables → Actions → New repository secret**, name it `NOTION_TOKEN`, and paste it.
4. Run the action once from the Actions tab.

To pull on my laptop instead: `NOTION_TOKEN=… npm run notion:pull` (add `-- --dry-run` to see what would change without writing).

## Deck file format

The files in [`decks/`](decks) are what the app reads. Every file there becomes a deck. They're written by the Notion pull, but the format is below in case I need to edit one by hand. After editing, run `npm run check-decks`.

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
    },
    {
      "id": "mi-018",
      "type": "rewrite",            // rewrite a cue, then compare with my notes' version and grade myself
      "concept": "evocative-cueing",
      "task": "Evocative cue",      // what to rewrite it as
      "directive": "The cue to rewrite",
      "example": "My version from my notes",
      "x": "Optional note shown with the answer"
    },
    {
      "id": "mi-011",
      "type": "classify",           // tap the category a quote belongs to
      "concept": "darn",
      "quote": "A quote from my notes",
      "categories": ["Desire", "Ability", "Reason", "Need"],
      "answer": "Desire",           // must match one of the categories exactly
      "x": "Explanation shown after answering"
    }
  ]
}
```

- **Only copy from my notes.** If a field's text isn't in my notes yet, write `"GAP"` as its value, or list the field in `"gaps": ["x"]`. The card then shows under *Needs your notes* on its deck page and stays out of reviews.
- `"to_confirm": ["concept"]` marks a value Claude filled in (never study content) for me to check. Delete the line once I've confirmed it.
- `x`, `ok`, `no` and `concept` are optional.
- **Map cards** (`"type": "map"`) hold a mind map: `keywords` (each with words `l`, an optional detail `s`, `core` for the backbone, and its `x`/`y` position on a 1000 × 840 canvas), `groups` (a name and the keyword ids in it) and `edges` (`f` and `t` keyword ids, an optional label `l`, and `k` of `core` or `leader`). The MI map (`mi-map`) is copied from my *MI Study Map and Flashcards* artifact.
- **Give every card a concept.** New cards unlock one concept at a time (see *How I learn with it*). A card with no concept is always open.
- `npm run check-decks` also warns when an answer is a list of more than 4 items (sh-010 lists 6) and when two cards ask the same thing. Lists that long are hard to recall in one go, so consider splitting them in your notes.
- Fixing a typo in a card keeps its progress. Changing a card's `id` starts it over.

## How I learn with it

The method comes from my [Study → Create → Teach → Audit](https://app.notion.com/p/381da0eb6b0e81bdb5ebf8d048133d3d) page and the study videos: learn it first, retrieve it with effort, and let teaching show what I really know.

### The daily plan (about 30 minutes)

Today is a four-step route, checked off as I go. Recall and reviews are the daily minimum; a day counts toward my streak only when both are done. The *How to study* page on Today gives the method and where each line comes from.

1. **Recall (10 min, required).** A brain dump on today's concept: one of my focus concepts first, otherwise a concept whose last dump was 1, 7 or 30 days ago (my loop's step 7 spacing). After checking it against the cards, I mark whether it came out connected or as a list.
2. **Patch the holes (10 min).** The cards my dump missed, each with its link to my notes. Done when I tick *Patched*, or by itself when the dump covered everything.
3. **Reviews (required).** Today's due cards in bursts of 5. Done when nothing is due, or after 50 reviews on a backlog day.
4. **Close (2 min).** One cue, one question, and one thing to change tomorrow, with a copy button for the topic page in Notion.

- **Focus.** On a concept's page, *Make this a focus* with one line on why it matters now (a class, a carousel, a student's question). At most 2 at once. **New cards come only from focus concepts**; other concepts keep their started cards in reviews but add no new ones. *Stop focusing* undoes it.
- **Commitment.** One line at the top of Today, in my words: when and where I study.
- **Calendar.** *Days you showed up* (Today and Progress) shows 12 weeks: full plan, minimum, some work, none, or freeze. Tap a day to see its steps.
- **Scorecard.** The weekly review opens with this week's days met, brain dumps (and how many came out connected), weekly-list cards handled, each focus concept's stage and why, and the question: keep or change my focus?

### Everything else

- **Study a concept before drilling it.** A concept's new cards stay locked until I open it (Decks → deck → concept), study it from my notes, and tap *I've studied it*. I can read its cards with their answers first. A concept I'd already started is unlocked automatically.
- **Answer before I reveal.** On flip cards I type a few words, or tick *I said it out loud*, before *Show answer* works. What I typed sits next to the real answer. Settings can turn this off.
- **Brain dump, then mirror.** On a concept's page, *Start a brain dump*: I explain everything I know from memory (typed or dictated), then tick each card my dump covered.
  - The cards I missed become a practice set.
  - *Copy with my mirror grading prompt* copies the dump with my notebook prompt, so I can check it against my sources.
  - Every dump is kept, so I can reread how my explanation grew.
- **Hooks.** After answering any card I can add my own hook: an image, a link to something I know, a cue I'd say in class. It shows on the answer side from then on.
- **Mastery uses the stages from my study loop:**
  - **New:** not studied yet.
  - **Rookie:** studied, so its cards are in my reviews.
  - **Ranger:** a clean brain dump (it covered every card), and every card holds for a week or more (FSRS memory stability of at least 7 days).
  - **Retired:** I marked that it showed up in class without planning it (my Saturday audit). Its cards keep coming back, further apart.
- **New cards come in a different order each day,** and reviews are shuffled, so I learn the card, not its neighbors.
- **Keep the load sustainable.**
  - *The week ahead* on Today shows the reviews already scheduled for the next 7 days.
  - When today's new cards would push that week past my weekly limit (150 by default, set in Settings), they're held back. *Add new anyway* overrides that.
  - FSRS fuzz spreads cards learned together over a few days, so they don't all come back at once.
- **Map rebuild** (the MI map card), in four steps:
  1. **Group:** from memory, I tap each keyword and then the group it belongs to.
  2. **Link:** I draw every link I remember, with how or why they connect.
  3. **Compare:** my rebuild is laid over my reference map.
     - Recalled links show solid and missed ones dashed. Links I drew that aren't on the map show dotted.
     - Keywords I put in the wrong group get a dashed outline.
     - It counts keywords in the right group and links recalled, including links I drew the wrong way round.
  4. **GRINDE check, then grade:** I tick the GRINDE items my rebuild got right (Grouping, Relational, Interconnected, Non-verbal, Directional, Emphasized), then grade myself *Again* to *Easy*, which schedules the next rebuild. My whole attempt is saved with the answer.
- **Weekly review** (on Today, highlighted on Sundays):
  - **Go deeper:** cards I missed 3 reviews in a row. I add a hook, rewrite or split them in my notes, or let them go.
  - **Ready to upgrade:** cards I recalled 3 reviews in a row. I write a harder card that uses them; it goes into *Your cards*.
  - **Consolidate:** concepts I reviewed this week without a brain dump since Monday.
  - **Preview:** the next concept waiting in each deck.
  - A card I've handled drops off until a new run of misses or recalls starts.
- **Your cards** is a deck of cards I write myself (from the weekly review, or *Write your own card* on Decks). They're reviewed like flip cards, and I can edit or remove them.
- **Today's plan, with my guide.** My avatar on Today lays out the day from my own answers: due cards first, then a drill of my weakest cards (missed in the last two weeks, or below 80% recall; practice, no XP), then my weakest concept to explain from memory, then new cards or the next concept to study. His pose follows the day, and tapping him runs him through all five poses.
- **One or two concepts at a time.** A concept counts as in progress from *I've studied it* until every card holds for a week. When I'm at my limit (2 by default, set in Settings, 0 turns it off), a new concept's page tells me to preview it and wait, with *Add its cards anyway* if I want it now. The daily plan turns its next-concept step into a preview.
- **Preview before study.** Skim the next concept's cards with answers and my notes for five to ten minutes, no recall, so the real study has a frame to land in.
- **Judge everything.** After a brain dump, and on every concept page, I rate the concept 1 to 10 for how much it matters to my teaching. The rating shows on the concept list, and the plan weights my weakest concept by it.
- **PACER on every card.** Each card carries its type of information, and the answer side asks the matching question: Procedural, try it in class and note it in the audit; Analogous, where the analogy holds and breaks; Conceptual, where it sits on the map; Evidence, which concept it backs; Reference, plain recall.
- **Quick 5** runs the 5 most overdue cards when I only have a minute.
- **Suspend** a card I don't need (from the review screen). Bring it back from its deck page.
- **Leeches:** a card forgotten 8 or more times is tagged as a leech. It stays in my reviews, flagged as worth rewriting in my notes.

## How scoring works

- **Scheduling** uses [FSRS](https://github.com/open-spaced-repetition/ts-fsrs). Each card comes back right before I'd likely forget it, aiming for 90% recall.
- **Multiple choice and classify:** right counts as *Good* and wrong as *Again*. **Flip cards:** I grade myself *Again*, *Hard*, *Good* or *Easy*.
- **XP follows real recall.** A card I knew for sure earns about 1 XP. A hard card remembered after a long gap earns 15–25. A miss earns 1, so honest grading never costs me. A brand new card earns 5.
- **No farming.** Only due cards earn XP, at most once per card per day. *Practice anyway* (on a deck's page) drills any card at any time, but earns nothing and doesn't move the schedule.
- **Levels:** each deck levels up from its own XP.
- **Streak:** from Dec 10 2026, a day counts when the daily minimum is done (recall and reviews). Earlier days count with the old rule, one answered card, so an older streak carries over. One missed day a week is covered automatically by a freeze. Two missed days in a row, or a second miss in the same week, ends the streak.
- **Progress** compares this week's XP with last week's, shows the calendar of days I showed up, my personal bests, and badges.
- **Badges are milestones only:**
  - 7- and 30-day streaks.
  - 100 and 1,000 scheduled reviews.
  - My first concept at ranger, and a whole deck at ranger.
  - My first concept retired.
  - My first brain dump, and my first one that covers every card in a concept.
  - My first card of my own.

All of this is recalculated from one log: my answers, my marks (studied, retired, suspended, focus, plan steps), my brain dumps, hooks, whys, closes and commitment, and the cards I wrote. So nothing can drift out of step, and all of it syncs and backs up the same way.

## Back up my progress

Progress is stored in the browser (IndexedDB), separately on each device.

- **Settings → Export backup** downloads `study-progress-<date>.json`.
- **Settings → Import backup** merges a backup into the device. Nothing is overwritten; answers already there are skipped.

## Sync laptop and phone

Sync keeps devices in step through one private GitHub Gist.

1. On GitHub, go to **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token**. Tick only **gist** and generate it.
2. In the app on each device, go to **Settings → Sync between devices**, paste the token and tap **Save token**.
3. The app then syncs on its own each time it opens or comes back on screen (at most every 5 minutes). **Sync now** still runs it by hand. Each device merges the other's answers, so nothing is lost even if both were used offline.

The token stays on the device. It's never in a backup file or in this repository.

## Project layout

```
decks/            deck files (my notes, as cards)
src/core/         pure logic: scheduling, scoring, streak, review log (tested)
src/store/        IndexedDB, backup files, Gist sync
src/cards/        one component per card type
src/screens/      Today, Decks, Progress, Settings, review session
tests/            Vitest tests
scripts/          deck checker, Notion pull
notion.config.json  which Notion decks and concepts map to which deck files
```

## Roadmap

1. ✅ Multiple choice and flip cards, FSRS, XP, levels, streak, daily review, backup, sync
2. ✅ Study a concept before its cards unlock, answer before reveal, classify cards, mastery stages (rookie, ranger, retired), the week ahead and a weekly limit, Quick 5, suspend, leeches, study calendar, badges
3. ✅ Brain dump and mirror per concept, weekly review (go deeper, upgrade, consolidate, preview), hooks, my own cards, rewrite cards
4. ✅ Map rebuild with the GRINDE review
5. ✅ Pull decks from Notion, so my Notion pages are the one source of truth
