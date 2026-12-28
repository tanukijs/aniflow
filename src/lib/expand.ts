import type { Media, Visibility } from '../types'
import { fetchMedia, MEDIA_PER_PAGE, type RequestOptions } from './anilist'
import { type MediaSources, traverse } from './graph/traverse'

/**
 * Safety net against a runaway expansion. Each round fetches one more step of
 * every storyline at once, so real franchises finish well before this.
 */
const MAX_ROUNDS = 40

export interface ExpansionProgress {
  extras: Map<number, Media>
  done: number
  total: number
}

/**
 * Fetch the relations of every reachable anime we don't know yet, until the
 * franchises are complete. Rejects on the first batch that can't be fetched;
 * whatever was reported through `onProgress` stays valid, and calling again
 * resumes from there.
 */
export async function expandRelations(
  sources: MediaSources,
  visibility: Visibility,
  options: RequestOptions & { onProgress: (progress: ExpansionProgress) => void },
): Promise<void> {
  let extras = sources.extras
  let done = 0

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const missing = [...traverse({ ...sources, extras }, visibility).missing.values()]
    if (missing.length === 0) return
    const total = done + missing.length
    options.onProgress({ extras, done, total })

    for (let i = 0; i < missing.length; i += MEDIA_PER_PAGE) {
      const batch = missing.slice(i, i + MEDIA_PER_PAGE)
      const fetched = await fetchMedia(
        batch.map((media) => media.id),
        options,
      )
      extras = new Map(extras)
      // An id AniList doesn't return has no page of its own: keep the shallow
      // copy with no relations, otherwise we would ask for it forever.
      for (const media of batch) extras.set(media.id, { ...media, relations: { edges: [] } })
      for (const media of fetched) extras.set(media.id, media)
      done += batch.length
      options.onProgress({ extras, done, total })
    }
  }
  throw new Error(`expansion still incomplete after ${String(MAX_ROUNDS)} rounds`)
}
