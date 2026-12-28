import { MediaFormat, MediaListStatus, type MediaRelation, MediaStatus } from '../../graphql'
import type { Franchise, FranchiseEntry, LibraryEntry, Link, Media } from '../../types'
import { linkByRelease, sortByRelease } from './chronology'

// The anime that represents a franchise in the sidebar: TV series are the main
// entry, movies/OVAs/specials are derivatives.
const FORMAT_BASE_RANK: Partial<Record<MediaFormat, number>> = {
  [MediaFormat.Tv]: 0,
  [MediaFormat.TvShort]: 0,
  [MediaFormat.Movie]: 1,
  [MediaFormat.Ona]: 2,
  [MediaFormat.Ova]: 3,
  [MediaFormat.Special]: 4,
  [MediaFormat.Music]: 5,
}
const baseRank = ({ format }: Media) => (format ? (FORMAT_BASE_RANK[format] ?? 99) : 99)

export const titleOf = (media: Media) => media.title?.userPreferred ?? `#${String(media.id)}`

/** A gap is something to watch now: not started, and already released. */
const isGap = (media: Media, entry?: LibraryEntry) =>
  media.status !== MediaStatus.NotYetReleased &&
  (!entry || entry.status === MediaListStatus.Planning)

/** Split the links into connected components. */
function groupByLinks(ids: Iterable<number>, links: Link[]): number[][] {
  const neighbours = new Map<number, number[]>()
  for (const id of ids) neighbours.set(id, [])
  for (const { source, target } of links) {
    neighbours.get(source)?.push(target)
    neighbours.get(target)?.push(source)
  }

  const visited = new Set<number>()
  const groups: number[][] = []
  for (const id of neighbours.keys()) {
    if (visited.has(id)) continue
    visited.add(id)
    const group = [id]
    // `group` grows while we iterate.
    for (const current of group) {
      for (const next of neighbours.get(current) ?? []) {
        if (visited.has(next)) continue
        visited.add(next)
        group.push(next)
      }
    }
    groups.push(group)
  }
  return groups
}

/** Group the reached anime into franchises, alphabetized by title. */
export function buildFranchises(
  reached: Map<number, Media>,
  library: Map<number, LibraryEntry>,
  visibleRelations: MediaRelation[],
): Franchise[] {
  const sorted = sortByRelease([...reached.values()])
  const links = linkByRelease(sorted, visibleRelations)
  const position = new Map(sorted.map((media, index) => [media.id, index]))
  const groups = groupByLinks(position.keys(), links)

  const groupOf = new Map<number, number>()
  groups.forEach((group, index) => {
    for (const id of group) groupOf.set(id, index)
  })
  const linksByGroup = groups.map((): Link[] => [])
  for (const link of links) linksByGroup[groupOf.get(link.source) ?? 0].push(link)

  return groups
    .map((group, index): Franchise => {
      const medias = group
        .map((id) => position.get(id) ?? 0)
        .sort((a, b) => a - b)
        .map((i) => sorted[i])
      const entries = medias.map((media, i): FranchiseEntry => {
        const entry = library.get(media.id)
        return {
          media,
          order: i + 1,
          listStatus: entry?.status,
          progress: entry?.progress ?? 0,
          isGap: isGap(media, entry),
        }
      })
      // `medias` is in release order, so the first of the best format wins.
      const base = medias.reduce((best, media) => (baseRank(media) < baseRank(best) ? media : best))
      return {
        baseId: base.id,
        title: titleOf(base),
        cover: base.coverImage?.medium ?? undefined,
        coverColor: base.coverImage?.color ?? undefined,
        entries,
        links: linksByGroup[index],
        gapCount: entries.filter((entry) => entry.isGap).length,
      }
    })
    .sort((a, b) => a.title.localeCompare(b.title))
}
