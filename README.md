# aniflow

Spot the gaps in your AniList library: pick a franchise and see **every anime
on a timeline**, in release order, with the ones you haven't watched outlined
in red.

The app talks to the public [AniList GraphQL API](https://graphql.anilist.co)
directly from the browser — no backend, no authentication.

[**Live demo →**](https://tanukijs.github.io/aniflow/)

![aniflow screenshot](./docs/screenshot.png)

## Features

- **Load any public profile** by AniList username. Every list is loaded, so each
  card shows its real status: watched, in progress, planned, dropped…
- **Complete franchises**: anime related to yours but missing from your lists
  are fetched automatically, following each storyline to its end.
- **Release timeline**: columns follow release dates, cards are numbered, and
  arrows point from the older anime to the newer one. Anything other than a
  plain sequel is labelled (prequel, side story, spin-off…).
- **Gap highlighting**: released anime you haven't started are outlined in red
  and counted in the franchise list.
- **Filter by list, relation, format and airing status**. Each switched-off
  filter shows how many anime it is hiding.
- **Resilient loading**: AniList rate limits are waited out, errors are shown,
  and an interrupted search resumes where it stopped.
- **Local cache** (IndexedDB), with an *Actualiser* button to refresh.

## Stack

- [React 19](https://react.dev) + [Vite 8](https://vitejs.dev) +
  [TypeScript](https://www.typescriptlang.org)
- [@xyflow/react](https://reactflow.dev) for graph rendering
- [Tailwind CSS v4](https://tailwindcss.com) for styling
- [graphql-request](https://github.com/jasonkuhrt/graphql-request) +
  [GraphQL Code Generator](https://the-guild.dev/graphql/codegen) to type
  the AniList schema

## Getting started

Prerequisites: Node 20 and Yarn 4 (pinned via [Volta](https://volta.sh) — see
the `"volta"` block in `package.json`).

```sh
yarn          # install dependencies
yarn dev      # start the Vite dev server
```

`src/graphql.ts` is not committed: run `yarn generate` once before the first
start. The app opens on `http://localhost:5173/aniflow/`. Enter an AniList
username, then hit **Charger**.

Tip: you can pre-fill the username via the URL: `?username=yourname`.

## Scripts

| Command            | Description                                                |
| ------------------ | ---------------------------------------------------------- |
| `yarn dev`         | Development server with HMR                                |
| `yarn build`       | Type-check + production build (output in `dist/`)          |
| `yarn preview`     | Serve the production build locally                         |
| `yarn type-check`  | `tsc --build --force` only                                 |
| `yarn lint`        | ESLint across the project (strict, type-checked)           |
| `yarn lint:fix`    | ESLint auto-fix                                            |
| `yarn format`      | Prettier write                                             |
| `yarn format:check`| Verify formatting without rewriting                        |
| `yarn generate`    | Regenerate `src/graphql.ts` from the live AniList schema   |

## Project layout

```
src/
├── App.tsx                 # root component: filters, franchise list
├── main.tsx                # React entry point
├── graphql.ts              # types generated from the AniList schema (do not edit)
├── types.ts                # domain types (Media, Library, Franchise, Link…)
├── hooks/
│   └── useLibrary.ts       # loading, expansion, progress and errors
├── components/
│   ├── FranchiseGraph.tsx  # xyflow view of one franchise
│   ├── AnimeNode.tsx       # anime card, year header, CoverImage
│   ├── RelationEdge.tsx    # link drawn along precomputed waypoints
│   └── ui.tsx              # UI primitives (Section, Chip, ChipGroup)
└── lib/
    ├── anilist.ts          # GraphQL queries, retries, rate limits
    ├── cache.ts            # IndexedDB cache
    ├── constants.ts        # node dimensions, filter values, labels
    ├── expand.ts           # fetches relations until franchises are complete
    └── graph/
        ├── traverse.ts     # filters: what is reached, missing or hidden
        ├── chronology.ts   # release order, links oriented older → newer
        ├── franchises.ts   # connected components, base picker, gaps
        └── layout.ts       # timeline columns, rows and link routing
```

## GraphQL type generation

`src/graphql.ts` is **generated** from the live AniList schema via
`yarn generate` (configured in `codegen.yml`). It is explicitly excluded from
ESLint and Prettier — do not edit it by hand.

## License

[MIT](./LICENSE)
