import { useMemo, useState } from 'react'

import { CoverImage } from './components/AnimeNode'
import { FranchiseGraph } from './components/FranchiseGraph'
import { Chip, ChipGroup, Section } from './components/ui'
import { MediaFormat, MediaListStatus, MediaRelation, MediaStatus } from './graphql'
import { useLibrary } from './hooks/useLibrary'
import {
  ANIME_FORMATS,
  FORMAT_LABELS,
  LIST_STATUS_LABELS,
  LIST_STATUSES,
  MEDIA_STATUSES,
  RELATION_GROUPS,
  RELATION_LABELS,
  STATUS_LABELS,
  toggleAll,
} from './lib/constants'
import { buildFranchises } from './lib/graph/franchises'
import { traverse } from './lib/graph/traverse'
import type { Visibility } from './types'

const DEFAULT_LISTS = [
  MediaListStatus.Completed,
  MediaListStatus.Current,
  MediaListStatus.Repeating,
  MediaListStatus.Paused,
]

const DEFAULT_VISIBILITY: Visibility = {
  relation: [MediaRelation.Prequel, MediaRelation.Sequel],
  format: [
    MediaFormat.Tv,
    MediaFormat.Movie,
    MediaFormat.Ova,
    MediaFormat.Ona,
    MediaFormat.Special,
    MediaFormat.TvShort,
  ],
  status: [MediaStatus.Finished, MediaStatus.Releasing],
}

const dateTimeFormat = new Intl.DateTimeFormat('fr', { dateStyle: 'medium', timeStyle: 'short' })
const timeFormat = new Intl.DateTimeFormat('fr', { timeStyle: 'medium' })

const relationGroupLabel = (group: MediaRelation[]) =>
  group.includes(MediaRelation.Sequel) ? 'Suites et préquelles' : RELATION_LABELS[group[0]]

export default function App() {
  const [username, setUsername] = useState(
    () => new URLSearchParams(window.location.search).get('username') ?? '',
  )
  const [lists, setLists] = useState(DEFAULT_LISTS)
  const [visibility, setVisibility] = useState(DEFAULT_VISIBILITY)
  const [hideComplete, setHideComplete] = useState(true)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const { library, sources, isLoading, progress, waitingUntil, error, load, retry } = useLibrary(
    lists,
    visibility,
  )

  const { franchises, hidden } = useMemo(() => {
    if (!sources) return { franchises: [], hidden: undefined }
    const traversal = traverse(sources, visibility)
    return {
      franchises: buildFranchises(traversal.reached, sources.library, visibility.relation),
      hidden: traversal.hidden,
    }
  }, [sources, visibility])

  const listed = hideComplete ? franchises.filter((f) => f.gapCount > 0) : franchises
  // The base of a franchise can change as it grows, so look the selection up
  // among all of its anime.
  const selected =
    listed.find((f) => f.entries.some((entry) => entry.media.id === selectedId)) ??
    (listed.length > 0 ? listed[0] : undefined)

  const trimmedUsername = username.trim()
  const canLoad = trimmedUsername !== '' && !isLoading

  return (
    <main className="flex h-dvh bg-slate-100 text-slate-800">
      <aside className="flex w-64 shrink-0 flex-col gap-5 overflow-auto border-r border-slate-200 bg-white p-4">
        <header className="space-y-1">
          <h1 className="text-sm font-semibold tracking-wider text-slate-600 uppercase">aniflow</h1>
          <p className="text-xs text-slate-500">Les animes qui manquent à tes franchises.</p>
        </header>

        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (canLoad) void load(trimmedUsername, { refresh: false })
          }}
        >
          <input
            type="text"
            aria-label="Pseudo AniList"
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm shadow-sm placeholder:text-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value)
            }}
            placeholder="Pseudo AniList"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-blue-500 disabled:opacity-50"
              disabled={!canLoad}
            >
              Charger
            </button>
            <button
              type="button"
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              disabled={!canLoad}
              onClick={() => void load(trimmedUsername, { refresh: true })}
              title="Recharger depuis AniList, sans utiliser le cache"
            >
              Actualiser
            </button>
          </div>
          {library && (
            <p className="text-[11px] text-slate-500">
              {library.username} · {library.entries.size} animes
              <br />
              Données du {dateTimeFormat.format(library.fetchedAt)}
            </p>
          )}
        </form>

        {(isLoading || progress) && (
          <div className="space-y-1.5" role="status">
            <div className="flex justify-between text-xs text-slate-600">
              <span>{progress ? 'Recherche des suites…' : 'Chargement des listes…'}</span>
              {progress && (
                <span className="tabular-nums">
                  {progress.done} / {progress.total}
                </span>
              )}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              {progress ? (
                <div
                  className="h-full rounded-full bg-blue-500 transition-[width] duration-200"
                  style={{ width: `${String((progress.done / progress.total) * 100)}%` }}
                />
              ) : (
                <div className="h-full w-1/3 animate-pulse rounded-full bg-blue-500" />
              )}
            </div>
            {waitingUntil !== null && (
              <p className="text-[11px] text-amber-700">
                AniList fait patienter, reprise à {timeFormat.format(waitingUntil)}.
              </p>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="space-y-2 rounded-md bg-rose-50 p-2.5 text-xs text-rose-700">
            <p>{error.message}</p>
            {error.canResume && (
              <button type="button" className="font-semibold underline" onClick={retry}>
                Reprendre la recherche des suites
              </button>
            )}
          </div>
        )}

        <Section title="Mes listes">
          <ChipGroup>
            {LIST_STATUSES.map((status) => (
              <Chip
                key={status}
                label={LIST_STATUS_LABELS[status]}
                isOn={lists.includes(status)}
                onToggle={() => {
                  setLists((current) => toggleAll(current, [status]))
                }}
              />
            ))}
          </ChipGroup>
        </Section>

        <Section title="Relations">
          <ChipGroup>
            {RELATION_GROUPS.map((group) => (
              <Chip
                key={group[0]}
                label={relationGroupLabel(group)}
                isOn={group.some((relation) => visibility.relation.includes(relation))}
                hiddenCount={group.reduce((n, r) => n + (hidden?.relation.get(r) ?? 0), 0)}
                onToggle={() => {
                  setVisibility((v) => ({ ...v, relation: toggleAll(v.relation, group) }))
                }}
              />
            ))}
          </ChipGroup>
        </Section>

        <Section title="Formats">
          <ChipGroup>
            {ANIME_FORMATS.map((format) => (
              <Chip
                key={format}
                label={FORMAT_LABELS[format]}
                isOn={visibility.format.includes(format)}
                hiddenCount={hidden?.format.get(format)}
                onToggle={() => {
                  setVisibility((v) => ({ ...v, format: toggleAll(v.format, [format]) }))
                }}
              />
            ))}
          </ChipGroup>
        </Section>

        <Section title="Diffusion">
          <ChipGroup>
            {MEDIA_STATUSES.map((status) => (
              <Chip
                key={status}
                label={STATUS_LABELS[status]}
                isOn={visibility.status.includes(status)}
                hiddenCount={hidden?.status.get(status)}
                onToggle={() => {
                  setVisibility((v) => ({ ...v, status: toggleAll(v.status, [status]) }))
                }}
              />
            ))}
          </ChipGroup>
        </Section>
      </aside>

      <div className="min-w-0 flex-1">
        {selected ? (
          <FranchiseGraph franchise={selected} />
        ) : (
          <p className="flex h-full items-center justify-center text-sm text-slate-500">
            {library ? 'Aucune franchise à afficher avec ces filtres.' : 'Aucune liste chargée.'}
          </p>
        )}
      </div>

      <aside className="flex w-64 shrink-0 flex-col overflow-hidden border-l border-slate-200 bg-white">
        <header className="space-y-2 border-b border-slate-200 px-4 py-3">
          <h2 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            {listed.length} franchise{listed.length > 1 ? 's' : ''}
          </h2>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={hideComplete}
              onChange={(event) => {
                setHideComplete(event.target.checked)
              }}
            />
            Masquer les franchises complètes
          </label>
        </header>
        <ul className="flex-1 overflow-auto">
          {listed.map((franchise) => (
            <li key={franchise.baseId}>
              <button
                type="button"
                aria-current={franchise === selected}
                onClick={() => {
                  setSelectedId(franchise.baseId)
                }}
                className="flex w-full items-center gap-2 border-b border-slate-100 px-4 py-2 text-left text-xs hover:bg-slate-50 aria-current:bg-blue-50"
              >
                <CoverImage
                  cover={franchise.cover}
                  color={franchise.coverColor}
                  className="aspect-[2/3] h-10 shrink-0 rounded"
                />
                <span className="min-w-0 flex-1 leading-tight font-medium break-words text-slate-800">
                  {franchise.title}
                </span>
                {franchise.gapCount > 0 && (
                  <span
                    className="shrink-0 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700"
                    title={`${String(franchise.gapCount)} à voir`}
                  >
                    {franchise.gapCount}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </main>
  )
}
