# Dashboard v4 · player HUD · changelog

Only the presentation layer changed. `ml_engine.py`, the data files, the 12 trained models and every
metric are identical to v3 (5,953 reviews, 64.0% positive, Logistic Regression macro F1 0.824,
VADER 0.695, confusion 347 / 83 / 112 / 651).

Run from the `data` folder: `python dashboard_v4\app.py`

## Old page → new zone / card

| v3 page / element | v4 zone | v4 card |
|---|---|---|
| Overview: language swatches | ARENA | EN / FR / DE player cards (click to filter, Steam vs Ours gap bar) |
| Overview: KPI strip (processed, split) | ARENA | XP hero (5,953 / 8,521) + GG, KO, Win rate tiles |
| Overview: sentiment distribution | ARENA | Sentiment duel: Stacked, Dumbbell, Waffle |
| Sentiment: Steam sentiment by game | ARENA | Character select: 6 game cards, rank tiers, HP bar, crown on #1 |
| Sentiment: game vocabulary similarity | ARENA | Game twins: Heatmap, Network |
| Sentiment: most similar review pairs | ARENA | Twin reviews: rotating pair cards (pause on hover) |
| Overview + TF-IDF: top terms, distinctive words, counts | LAB | Word battle: Bars, Bubbles, Treemap, GG/KO toggle, TF-IDF / Distinctive / Count |
| Overview + TF-IDF: review length | LAB | Review length: Box, Violin, Histogram + Rage meter chip |
| Models: 4-model benchmark | LAB | Loadout: 4 model cards with stat bars, MVP crown, VADER as dashed NPC line; Radar overlay |
| Models: confusion matrix | LAB | Scoreboard with NB / LogReg / SVM / RF pills, numbers count up |
| Models: metric table | LAB | "Full stats" button → modal table |
| Models: wrong predictions | LAB | Misplays carousel |
| TF-IDF: length and playtime table | LAB | Rage meter chip and tooltips (median words per class) |
| Live Predictor | PLAY | Your review (dice = random real review), Match result (gauge + last 5 W/L), Model vote, Token push, Nearest reviews |
| Right inspector panel (always open) | Drawer | 360 px drawer: I key, HUD button, or click any review; Esc, ✕ or backdrop closes |
| Language segment + game dropdown | HUD | ALL / EN / FR / DE chips + 6 round game tokens + reset button (only when a filter is on) |
| (none) | HUD | Light/dark toggle (icon only), Offline · Ready status, shortcuts 1/2/3, I, T, Ctrl+Enter, Esc |

## Files

- `ui/styles.css`: rewritten. All colours are tokens in `:root` (data colours, same in both themes),
  `[data-theme="light"]` and `[data-theme="dark"]`. Radii only `--r-pill`, `--r-card` (16px), `--r-input` (10px).
- `ui/app.js`: rewritten. Charts read the CSS variables; on a theme change they are re-coloured with
  `Plotly.relayout` / `restyle` (no new data).
- `ui/icons.js`: new, Lucide-style line icons bundled locally.
- `ui/index.html`: new HUD, skeleton loading cards, drawer, modal, tooltip and toast layers.
- `app.py`: same models and bridge, plus `exportPng` (saves any card as a PNG on this computer) and
  `setBackground` (window colour follows the theme). The window is now responsive instead of zoomed.

## Token changes for WCAG AA

- Light `--text-muted` is `#5F6478` instead of `#6B7085`: the original gave 4.23:1 on `--surface-2`, below AA.
- Added `--accent-ink` (light `#6D28D9`, dark `#C4B5FD`) for accent-coloured icons next to text.
- Text never sits on the indigo FR colour (4.15:1 with dark text); language chips use a colour dot + neutral text.
- The PREDICT button uses white on `#8B5CF6` (4.23:1) at 19 px bold, which is AA large text (3:1).

Measured contrast (text / background): light text 16.7:1 on surface, muted 4.9:1 on surface and 5.1:1 on surface-2;
dark text 14.3:1, muted 6.4:1 on surface and 5.6:1 on surface-2; dark text on GG green 8.1:1, on KO red 5.0:1,
on game colours 4.7–9.4:1.

## v5 (fixes after review)

- Positive / Negative written out everywhere (GG / KO kept only as a short tag: "GG · POSITIVE", "KO · NEGATIVE").
- Player cards: added the positive / negative split of our sample with counts, so the card has no empty middle.
- Twin reviews: shared words are highlighted in both texts; each review shows game, hours played, words and helpful votes.
- Review length: the box plot is drawn from the real quartiles (median, middle 50%, typical range) and the axis ends above the
  whiskers, so the boxes are large and readable; very long outlier reviews are no longer drawn as dots. Violin and Histogram unchanged.
- Misplays: shows the game, "Misled by" words and "Ignored" words (true-sentiment words the model under-weighted).
- Match result: verdict on top, larger gauge, positive / negative probability bars with the 0.50 decision line.
- Model vote: majority summary and the mean P(positive) of the three models that give probabilities.
- Token push: totals of the pushes to positive and to negative and the net word push.
- Scoreboard headers: "Predicted negative / positive" and "Actual negative / positive".

## v6 (layout polish)

- Token push: words stay together at the top of the card instead of spreading out when a review is short; up to 10 words shown.
- Achievement pop-ups appear in the empty middle of the top bar, so they no longer cover the Token push totals or any card.
- Your review: the text box is shorter; the bottom row (Model vote, Token push, Nearest reviews) gets the extra height.
- Match result: gauge on the left, verdict and probability bars beside it, so there is no empty gap under the verdict.
