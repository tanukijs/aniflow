import { MediaRelation } from '../../graphql'
import type { FuzzyDate, Link, Media } from '../../types'
import { edgesOf } from './traverse'

/**
 * Sortable release date. A missing month or day sorts after the known ones
 * ("2026" is most likely later than "January 2026"), and a missing year means
 * the anime isn't dated yet, so it comes last.
 */
function dateKey(date?: FuzzyDate | null): number {
  if (!date?.year) return Number.POSITIVE_INFINITY
  return date.year * 10_000 + (date.month ?? 13) * 100 + (date.day ?? 32)
}

/** The same relation, told from the other end. */
const INVERSE: Partial<Record<MediaRelation, MediaRelation>> = {
  [MediaRelation.Prequel]: MediaRelation.Sequel,
  [MediaRelation.Sequel]: MediaRelation.Prequel,
  [MediaRelation.Parent]: MediaRelation.SideStory,
  [MediaRelation.SideStory]: MediaRelation.Parent,
}

/** Which relation to show when AniList declares several for the same pair. */
const PRIORITY = [
  MediaRelation.Sequel,
  MediaRelation.Prequel,
  MediaRelation.SideStory,
  MediaRelation.Parent,
  MediaRelation.SpinOff,
  MediaRelation.Alternative,
  MediaRelation.Summary,
]
const priorityOf = (relation: MediaRelation) => {
  const index = PRIORITY.indexOf(relation)
  return index === -1 ? PRIORITY.length : index
}

/**
 * Put a franchise in release order. Anime sharing a date (or without one) are
 * ordered by the story when a prequel/sequel relation links them.
 */
export function sortByRelease(medias: Media[]): Media[] {
  const sorted = medias
    .map((media) => ({ media, key: dateKey(media.startDate) }))
    .sort((a, b) => (a.key === b.key ? a.media.id - b.media.id : a.key < b.key ? -1 : 1))

  const result: Media[] = []
  for (let start = 0; start < sorted.length; ) {
    let end = start
    while (end < sorted.length && sorted[end].key === sorted[start].key) end++
    result.push(...sortByStory(sorted.slice(start, end).map(({ media }) => media)))
    start = end
  }
  return result
}

/** Prequels first; ties and contradictory cycles keep their incoming order. */
function sortByStory(medias: Media[]): Media[] {
  if (medias.length < 2) return medias
  const prequels = new Map(medias.map((media) => [media.id, new Set<number>()]))
  for (const media of medias) {
    for (const { node, relationType } of edgesOf(media)) {
      if (!prequels.has(node.id)) continue
      if (relationType === MediaRelation.Prequel) prequels.get(media.id)?.add(node.id)
      if (relationType === MediaRelation.Sequel) prequels.get(node.id)?.add(media.id)
    }
  }
  const remaining = [...medias]
  const result: Media[] = []
  while (remaining.length > 0) {
    const ready = remaining.findIndex((media) =>
      remaining.every((other) => !prequels.get(media.id)?.has(other.id)),
    )
    result.push(...remaining.splice(Math.max(ready, 0), 1))
  }
  return result
}

/**
 * One link per related pair, oriented older → newer. `medias` must come from
 * `sortByRelease`. The relation is told from the source, so a target that was
 * released later but happens earlier in the story is a PREQUEL.
 */
export function linkByRelease(medias: Media[], visibleRelations: MediaRelation[]): Link[] {
  const order = new Map(medias.map((media, index) => [media.id, index]))
  const visible = new Set(visibleRelations)
  const links = new Map<string, Link>()

  for (const media of medias) {
    for (const { node, relationType } of edgesOf(media)) {
      const from = order.get(media.id)
      const to = order.get(node.id)
      if (from === undefined || to === undefined || from === to) continue
      if (!visible.has(relationType)) continue

      const isForward = from < to
      const link: Link = {
        source: isForward ? media.id : node.id,
        target: isForward ? node.id : media.id,
        relation: isForward ? relationType : (INVERSE[relationType] ?? relationType),
      }
      const key = `${String(link.source)}-${String(link.target)}`
      const known = links.get(key)
      if (!known || priorityOf(link.relation) < priorityOf(known.relation)) links.set(key, link)
    }
  }
  return [...links.values()]
}
