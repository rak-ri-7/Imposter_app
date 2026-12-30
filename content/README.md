# 🌐 Online question bank

The games ship with a big built-in bank, so they always work offline.
The files in this folder are the **online** bank: whatever you put here
reaches every phone the next time the app opens, with no app update.

| File | Game | What you can add |
|---|---|---|
| `quiz.json` | Quiz Board | questions |
| `mtf.json` | Match the Following | situations and draw prompts |
| `timer.json` | Stop the Timer | facts and riddles (answers are seconds, 3 to 30) |
| `imposter.json` | Imposter | words, for the India and Worldwide sets |
| `bomb.json` | Pass the Bomb | instructions |

Each file can:
- **add** new items: give each one a new, unique `id` (start online ones with
  `on-` so they never clash with built-in ones, e.g. `on-q0001`);
- **fix** a built-in item: use its existing `id` and the new version replaces it;
- **retire** built-in items: list their ids in `"retire"` (Imposter and the
  Stop the Timer facts use the word / label instead of an id).

## Publish

```
npm run content:publish     # checks everything, writes the files
npm run content:deploy      # …and uploads them (same as running firebase deploy --only hosting in hosting/)
```

To withdraw everything you've added for a game, empty its lists and publish
again (phones go back to the built-in bank). Removing a pack's entry from the
manifest has the same effect.

`content:publish` runs exactly the same checks as the app. If anything is
wrong it lists the problems and publishes nothing. Phones pick up the new
version the next time the app is opened (a pack that fails to download is
retried on the following start).

## Examples

### quiz.json
```json
{
  "add": [
    {
      "id": "on-q0001",
      "category": "india",
      "difficulty": "hard",
      "level": 6,
      "prompt": "Near which city was India's only Formula One Grand Prix track built, in 2011?",
      "correctPool": ["Greater Noida"],
      "wrongPool": ["Chennai", "Hyderabad", "Gurugram", "Pune", "Bengaluru"]
    }
  ],
  "retire": ["q123"]
}
```
- `category`: language, logic (shown as Riddles & Puzzles), everyday (shown as
  Things Around Us), pop-culture, movies, anime, arts, literature, geography,
  india, history, science, technology, women, animals, food, sport, football,
  nature
- `difficulty`: easy, medium or hard. Hard questions can have `"level": 5`
  (second-top row) or `6` (top row: the hardest).
- at least 1 right answer and 3 wrong ones. Give 5 wrong ones: the screen
  shows 3 at a time, and each time a group gets the same question again it
  shows the next 3 in a fixed order per question, so the wrong answers rotate.
- A new category needs an app update first: phones on older versions reject
  categories they don't know, so add it in the app's bank, then use this file.

### mtf.json
```json
{
  "situations": [
    {
      "id": "on-m001",
      "spice": 2,
      "text": "Your friend asks to borrow your car for a 'quick' trip. You…",
      "presets": ["Hand over the keys", "Drive them myself", "Say it's at the service centre", "Ask for petrol money"]
    }
  ],
  "draw": [
    { "id": "on-d001", "spice": 1, "text": "Draw your dream breakfast" }
  ],
  "retire": []
}
```
- `spice`: 1 wholesome · 2 cheeky · 3 no filter. Add `"tricky": true` for a
  wholesome dilemma (it then appears in the 🧠 Tricky deck).
- exactly 4 presets, each up to 50 characters. Draw prompts have no presets.

### timer.json
```json
{
  "facts": [ { "label": "players in a kabaddi team on the mat", "value": 7 } ],
  "riddles": [ { "id": "on-r001", "d": "medium", "q": "How many sides do 3 triangles have in total?", "a": 9 } ],
  "retire": []
}
```
- facts become "How many …?" questions (and get mixed into sums).
- riddle answers must be whole numbers from 3 to 30 (they're seconds).

### imposter.json
```json
{
  "india": [ { "word": "Onam Sadya", "category": "Food", "hint": "served on a banana leaf" } ],
  "world": [ { "word": "Escalator", "category": "Things", "hint": "stairs that do the work" } ],
  "retire": ["Jet Lag"]
}
```
- a hint must never contain the word or part of it.

### bomb.json
```json
{
  "add": [
    { "id": "on-b001", "text": "Pass to the person who'd survive longest without their phone", "category": "judgement", "kind": "vote" }
  ],
  "retire": []
}
```
- `category`: observation, social, judgement, memory, chaos
- optional: `kind` (vote, race, choice, dare, confess, story, taste,
  wholesome, revenge), `spice` (cheeky, savage), `needs` (knows, close,
  names, notCouples), `tastes`.
- only use the [TOKENS] the game already has (the check will tell you).
