import { MediaRelation } from '../../graphql'
import type { HiddenCounts, LibraryEntry, Media, MediaRelationEdge, Visibility } from '../../types'

/**
 * How many side-story-like relations we follow away from the user's anime.
 * Prequels and sequels are free: a storyline is always followed to its end.
 * Without this bound, crossovers chain unrelated franchises together.
 */
const MAX_LOOSE_HOPS = 2

export interface MediaSources {
  library: Map<number, LibraryEntry>
  /** Anime outside the library whose relations we have fetched. */
  extras: Map<number, Media>
  /** Library anime the franchises are grown from. */
  seeds: number[]
}

export interface Traversal {
  /** Every anime to display, by id. */
  reached: Map<number, Media>
  /** Reached anime whose own relations are still unknown. */
  missing: Map<number, Media>
  hidden: HiddenCounts
}

type VisibleEdge = MediaRelationEdge & { node: Media; relationType: MediaRelation }

export const isStoryline = (relation: MediaRelation) =>
  relation === MediaRelation.Prequel || relation === MediaRelation.Sequel

/** Edges of an anime that carry a target and a type; everything else is noise. */
export const edgesOf = (media: Media): VisibleEdge[] =>
  (media.relations?.edges ?? []).filter(
    (edge): edge is VisibleEdge => !!edge?.node && !!edge.relationType,
  )

/**
 * Recaps are flagged by a SUMMARY relation on the original entry, but later
 * sequels sometimes list them as PREQUEL, which would make them look like gaps.
 */
function findRecaps({ library, extras }: MediaSources): Set<number> {
  const recaps = new Set<number>()
  const collect = (media: Media) => {
    for (const edge of edgesOf(media)) {
      if (edge.relationType === MediaRelation.Summary) recaps.add(edge.node.id)
    }
  }
  for (const entry of library.values()) collect(entry.media)
  for (const media of extras.values()) collect(media)
  return recaps
}

/**
 * Walk out from the seeds through the relations the user made visible.
 *
 * This is the only place the filters are applied. The network expansion
 * fetches exactly what `missing` reports and the render draws exactly what
 * `reached` holds, so the two cannot disagree. Matching is strict: an anime
 * without a format or a status is rejected.
 */
export function traverse(sources: MediaSources, visibility: Visibility): Traversal {
  const { library, extras, seeds } = sources
  const relations = new Set(visibility.relation)
  const formats = new Set(visibility.format)
  const statuses = new Set(visibility.status)

  const recaps = relations.has(MediaRelation.Summary) ? new Set<number>() : findRecaps(sources)
  const isUnwantedRecap = (media: Media) => recaps.has(media.id) && !library.has(media.id)
  const hasFormat = (media: Media) => !!media.format && formats.has(media.format)
  const hasStatus = (media: Media) => !!media.status && statuses.has(media.status)
  const isVisible = (media: Media) =>
    hasFormat(media) && hasStatus(media) && !isUnwantedRecap(media)

  const reached = new Map<number, Media>()
  const missing = new Map<number, Media>()

  let level = seeds.flatMap((id) => library.get(id)?.media ?? []).filter(isVisible)
  for (let hop = 0; hop <= MAX_LOOSE_HOPS; hop++) {
    const nextLevel: Media[] = []
    // `level` grows while we iterate: storyline neighbours join the same hop.
    for (const shallow of level) {
      if (reached.has(shallow.id)) continue
      const media = library.get(shallow.id)?.media ?? extras.get(shallow.id)
      reached.set(shallow.id, media ?? shallow)
      if (!media) {
        missing.set(shallow.id, shallow)
        continue
      }
      for (const { node, relationType } of edgesOf(media)) {
        if (reached.has(node.id) || !relations.has(relationType) || !isVisible(node)) continue
        if (isStoryline(relationType)) level.push(node)
        else nextLevel.push(node)
      }
    }
    level = nextLevel
  }

  // An anime is counted under a filter value when that value alone hides it.
  const hiddenIds = {
    relation: new Map<MediaRelation, Set<number>>(),
    format: new Map<NonNullable<Media['format']>, Set<number>>(),
    status: new Map<NonNullable<Media['status']>, Set<number>>(),
  }
  const add = <K>(counts: Map<K, Set<number>>, key: K, id: number) => {
    const ids = counts.get(key)
    if (ids) ids.add(id)
    else counts.set(key, new Set([id]))
  }
  for (const media of reached.values()) {
    for (const { node, relationType } of edgesOf(media)) {
      if (reached.has(node.id) || !node.format || !node.status) continue
      const relation = relations.has(relationType)
      const format = hasFormat(node)
      const status = hasStatus(node)
      if (!relation && format && status) add(hiddenIds.relation, relationType, node.id)
      else if (isUnwantedRecap(node)) continue
      else if (relation && !format && status) add(hiddenIds.format, node.format, node.id)
      else if (relation && format && !status) add(hiddenIds.status, node.status, node.id)
    }
  }
  const sizes = <K>(counts: Map<K, Set<number>>) =>
    new Map([...counts].map(([key, ids]) => [key, ids.size]))

  return {
    reached,
    missing,
    hidden: {
      relation: sizes(hiddenIds.relation),
      format: sizes(hiddenIds.format),
      status: sizes(hiddenIds.status),
    },
  }
}
