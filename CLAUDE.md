# CLAUDE.md — aniflow

## Domain

The project serves a single use case: **spotting the gaps in an AniList
library**. The user has watched N anime; we want to know which franchises are
incomplete and in what order the missing entries should be watched.

Vocabulary:

- **Franchise** = a connected component of the AniList relation graph,
  restricted to the visible relations. Not a native AniList concept — it's our
  local grouping.
- **Franchise base** = the anime chosen to represent the franchise in the
  sidebar. Preference: format TV > Movie > ONA > OVA > Special, then the oldest.
  TV is preferred because it's almost always the main entry and the most
  recognizable one.
- **Seed** = a library anime the franchises are grown from. The "Mes listes"
  filter picks which lists provide seeds; every other list is still loaded, so
  the status shown on a card is always the real one.
- **Gap** = an anime to watch now: already released, and either absent from the
  library or only in Planning. An anime in progress, paused or dropped is not a
  gap, and neither is an announced one.
- **Storyline** = PREQUEL and SEQUEL. All other relations are "loose".

## Invariants to preserve

1. **Links are oriented older → newer, and the relation is told from the older
   one.** `lib/graph/chronology.ts` is the only place that decides the order;
   card numbers, columns and arrows all derive from it. A target released later
   but set earlier in the story is therefore a PREQUEL (Jujutsu Kaisen →
   Jujutsu Kaisen 0), never a SEQUEL.

2. **Filters are applied in ONE place: `traverse()` in
   `lib/graph/traverse.ts`.** `lib/expand.ts` fetches exactly what it reports as
   `missing` and the render draws exactly what it reports as `reached`. Don't
   add a filter elsewhere, or the two will drift apart (wasted network, or
   truncated franchises). Strict matching: an anime with no `format` or no
   `status` is **rejected**.

3. **One link per pair of anime.** AniList declares each relation from both
   ends; `linkByRelease` merges them. PREQUEL/SEQUEL and SIDE_STORY/PARENT are
   the same relation seen from each end, so they are also toggled together.

4. **A failed request is never cached nor mistaken for an empty answer.**
   `expandRelations` rejects instead of skipping a batch; what was fetched so
   far stays valid and "Reprendre" continues from there.

5. **The IndexedDB cache is versioned by `VERSION` in `lib/cache.ts`.** If the
   shape of `CachedLibrary` changes, bump it — otherwise existing users inherit
   a corrupt cache.

6. **Lines never run behind a card.** `lib/graph/layout.ts` only draws in the
   gutters between columns, the channels between rows, or along a stretch of row
   reserved for the link (`clearFrom`).

## Non-obvious decisions

- **Storylines are followed to their end, loose relations for 2 hops**
  (`MAX_LOOSE_HOPS`). Long franchises need up to 9 rounds of requests (Gintama,
  Monogatari); bounding them hides real gaps. Loose relations must be bounded:
  crossovers would chain unrelated franchises together.
- **Recaps are left out.** The target of a SUMMARY relation is dropped even when
  a later sequel lists it as PREQUEL, unless it is in the library or the
  "Résumé" filter is on.
- **Release order, not story order.** AniList's PREQUEL/SEQUEL data is too
  patchy and contradictory to sort a whole franchise by story.
- **The layout is ours, not dagre's.** dagre ranks by graph depth, which put a
  2025 movie in the same column as the 2020 series. Columns follow the release
  order; the longest TV storyline is drawn straight on the first row.
- **One franchise on screen at a time.** Stacking them all needed a 0.03 zoom.
- **Batches of 50 ids, chunks of 500 list entries**: limits imposed by the
  AniList endpoint. Not negotiable server-side.
- **Manga relations are dropped on arrival** (`lib/anilist.ts`): they can't be
  expanded by an anime query and would look like gaps.
- **`fitView` runs inside a `requestAnimationFrame`**: xyflow applies node
  positions asynchronously after the React render. Without the rAF, the fit is
  computed against the previous state and the view ends up off-center.

## Out of scope

- **No auth, no AniList mutations.** The app is read-only and public; do not
  add an OAuth flow without explicit sign-off.
- **No tests** — the tsconfig excludes `__tests__` but none exist. Don't invent
  a test framework; ask whether tests are expected for a given feature.

## AniList API

- GraphQL endpoint: `https://graphql.anilist.co` (defined in `lib/anilist.ts`).
- Docs: https://docs.anilist.co/ — guide, rate limits, list of media statuses.
- Interactive schema explorer (GraphiQL): https://anilist.co/graphiql — use it
  to verify field names before editing a query, then `yarn generate` to refresh
  the generated types.
- No auth needed for public lists; rate-limited (currently ~30 req/min), which
  is why expansion is batched. On a 429 we wait for `X-RateLimit-Reset`, then
  resume.

## Workflow

Before calling a task done, run `yarn type-check && yarn lint`. The lint runs
in `strict-type-checked` mode — it catches more silent regressions than `tsc`
alone.

`src/graphql.ts` is **generated** (`yarn generate`, from the live schema).
Never edit it by hand; it is excluded from ESLint and Prettier.
