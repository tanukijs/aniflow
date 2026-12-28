import { ClientError, gql, request } from 'graphql-request'

import { type MediaListStatus, MediaType } from '../graphql'
import type { Library, LibraryEntry, Media } from '../types'

const endpoint = 'https://graphql.anilist.co'

/** Hard limits of the AniList endpoint. */
const ENTRIES_PER_CHUNK = 500
export const MEDIA_PER_PAGE = 50

const mediaFields = gql`
  fragment ShallowMedia on Media {
    id
    type
    title {
      userPreferred
    }
    format
    status
    episodes
    siteUrl
    startDate {
      year
      month
      day
    }
    coverImage {
      medium
      large
      color
    }
  }

  fragment FullMedia on Media {
    ...ShallowMedia
    relations {
      edges {
        relationType
        node {
          ...ShallowMedia
        }
      }
    }
  }
`

const libraryQuery = gql`
  query ($username: String, $chunk: Int, $perChunk: Int) {
    MediaListCollection(userName: $username, type: ANIME, chunk: $chunk, perChunk: $perChunk) {
      hasNextChunk
      lists {
        entries {
          status
          progress
          media {
            ...FullMedia
          }
        }
      }
    }
  }
  ${mediaFields}
`

const mediaQuery = gql`
  query ($ids: [Int], $perPage: Int) {
    Page(perPage: $perPage) {
      media(id_in: $ids, type: ANIME) {
        ...FullMedia
      }
    }
  }
  ${mediaFields}
`

interface LibraryResponse {
  MediaListCollection: {
    hasNextChunk?: boolean | null
    lists?:
      | ({
          entries?:
            | ({
                status?: MediaListStatus | null
                progress?: number | null
                media?: Media | null
              } | null)[]
            | null
        } | null)[]
      | null
  } | null
}

interface MediaResponse {
  Page: { media?: (Media | null)[] | null } | null
}

export interface RequestOptions {
  signal: AbortSignal
  /** Called with the resume time while holding back, then with null. */
  onWait: (until: number | null) => void
}

// The last one outlasts a rate limit whose response the browser hides from us.
const NETWORK_RETRY_DELAYS = [1_000, 5_000, 60_000]
const RATE_LIMIT_RETRIES = 3
const RATE_LIMIT_WINDOW = 60_000

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason as Error)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })

/** How long AniList asks us to wait, from whichever header it lets us read. */
function rateLimitDelay(error: ClientError): number {
  const { headers } = error.response
  const reset = Number(headers.get('x-ratelimit-reset')) * 1000 - Date.now()
  const retryAfter = Number(headers.get('retry-after')) * 1000
  const delay = [reset, retryAfter].find((ms) => ms > 0) ?? RATE_LIMIT_WINDOW
  return Math.min(delay, RATE_LIMIT_WINDOW) + 500
}

/**
 * Query AniList, waiting out rate limits and retrying transient failures.
 * Rejects once retries are exhausted, so callers never mistake a failed
 * request for an empty answer.
 */
async function fetchAniList<T>(
  document: string,
  variables: Record<string, unknown>,
  { signal, onWait }: RequestOptions,
): Promise<T> {
  const pause = async (delay: number) => {
    onWait(Date.now() + delay)
    await sleep(delay, signal)
    onWait(null)
  }
  let networkFailures = 0
  let rateLimits = 0
  for (;;) {
    try {
      return await request<T>({ url: endpoint, document, variables, signal })
    } catch (error) {
      signal.throwIfAborted()
      const status = error instanceof ClientError ? error.response.status : undefined
      if (error instanceof ClientError && status === 429) {
        if (rateLimits++ >= RATE_LIMIT_RETRIES) throw error
        await pause(rateLimitDelay(error))
      } else if (status === undefined || status >= 500) {
        if (!navigator.onLine || networkFailures >= NETWORK_RETRY_DELAYS.length) throw error
        await pause(NETWORK_RETRY_DELAYS[networkFailures++])
      } else {
        throw error
      }
    }
  }
}

/** Manga and novels are out of scope: drop them so they never look like gaps. */
const withAnimeRelationsOnly = (media: Media): Media => ({
  ...media,
  relations: {
    edges: (media.relations?.edges ?? []).filter((edge) => edge?.node?.type === MediaType.Anime),
  },
})

/** Every list of the user, so an anime they started is never reported unseen. */
export async function fetchLibrary(username: string, options: RequestOptions): Promise<Library> {
  const entries = new Map<number, LibraryEntry>()
  let hasNextChunk = true
  for (let chunk = 1; hasNextChunk; chunk++) {
    const { MediaListCollection: collection } = await fetchAniList<LibraryResponse>(
      libraryQuery,
      { username, chunk, perChunk: ENTRIES_PER_CHUNK },
      options,
    )
    for (const list of collection?.lists ?? []) {
      for (const entry of list?.entries ?? []) {
        if (!entry?.media || !entry.status) continue
        entries.set(entry.media.id, {
          media: withAnimeRelationsOnly(entry.media),
          status: entry.status,
          progress: entry.progress ?? 0,
        })
      }
    }
    hasNextChunk = collection?.hasNextChunk ?? false
  }
  return { username, fetchedAt: Date.now(), entries }
}

export async function fetchMedia(ids: number[], options: RequestOptions): Promise<Media[]> {
  const { Page: page } = await fetchAniList<MediaResponse>(
    mediaQuery,
    { ids, perPage: MEDIA_PER_PAGE },
    options,
  )
  return (page?.media ?? []).filter((media) => media !== null).map(withAnimeRelationsOnly)
}

export function describeError(error: unknown, username: string): string {
  if (error instanceof ClientError) {
    const { status, errors } = error.response
    const message = errors?.[0]?.message
    if (message === 'User not found') return `Utilisateur « ${username} » introuvable sur AniList.`
    if (message === 'Private User') return `La liste de « ${username} » est privée.`
    if (status === 429) return 'AniList limite les requêtes. Réessaie dans une minute.'
    return `AniList a répondu une erreur : ${message ?? String(status)}.`
  }
  // `fetch` reports every network failure as a TypeError.
  if (error instanceof TypeError) {
    return 'AniList est injoignable. Vérifie ta connexion, puis réessaie.'
  }
  console.error(error)
  return 'La recherche des suites a échoué.'
}
