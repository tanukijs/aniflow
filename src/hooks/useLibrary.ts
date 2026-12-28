import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { MediaListStatus } from '../graphql'
import { describeError, fetchLibrary } from '../lib/anilist'
import { dropLegacyCache, readCache, writeCache } from '../lib/cache'
import { expandRelations } from '../lib/expand'
import type { MediaSources } from '../lib/graph/traverse'
import type { Library, Media, Visibility } from '../types'

/** Lets a burst of filter clicks settle before asking AniList for anything. */
const EXPANSION_DELAY = 400

interface Loaded {
  library: Library
  extras: Map<number, Media>
}

export interface LoadError {
  message: string
  /** True when the library is loaded and only the search for sequels stopped. */
  canResume: boolean
}

export interface Progress {
  done: number
  total: number
}

/**
 * Loads a user's library, then keeps fetching whatever the current filters
 * need to complete the franchises.
 */
export function useLibrary(seedStatuses: MediaListStatus[], visibility: Visibility) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [waitingUntil, setWaitingUntil] = useState<number | null>(null)
  const [error, setError] = useState<LoadError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const loadingRef = useRef<AbortController | null>(null)

  useEffect(() => {
    dropLegacyCache()
    return () => loadingRef.current?.abort()
  }, [])

  const load = useCallback(async (username: string, { refresh }: { refresh: boolean }) => {
    loadingRef.current?.abort()
    const controller = new AbortController()
    loadingRef.current = controller
    const { signal } = controller
    setIsLoading(true)
    setError(null)
    try {
      const cached = refresh ? undefined : await readCache(username)
      const next = cached ?? {
        library: await fetchLibrary(username, { signal, onWait: setWaitingUntil }),
        extras: new Map<number, Media>(),
      }
      if (signal.aborted) return
      setLoaded(next)
      if (!cached) void writeCache(next)
    } catch (cause) {
      if (!signal.aborted) setError({ message: describeError(cause, username), canResume: false })
    } finally {
      if (loadingRef.current === controller) {
        setIsLoading(false)
        setWaitingUntil(null)
      }
    }
  }, [])

  const library = loaded?.library
  const seeds = useMemo(
    () =>
      [...(library?.entries.values() ?? [])]
        .filter((entry) => seedStatuses.includes(entry.status))
        .map((entry) => entry.media.id),
    [library, seedStatuses],
  )

  const sources = useMemo<MediaSources | null>(
    () => loaded && { library: loaded.library.entries, extras: loaded.extras, seeds },
    [loaded, seeds],
  )

  // The expansion reports new extras through state, which must not restart it:
  // it reads the current ones from here instead of depending on them.
  const latestSourcesRef = useRef(sources)
  useEffect(() => {
    latestSourcesRef.current = sources
  }, [sources])

  useEffect(() => {
    if (!library) return
    const controller = new AbortController()
    const { signal } = controller

    const expand = async () => {
      if (!latestSourcesRef.current) return
      setError(null)
      try {
        await expandRelations(latestSourcesRef.current, visibility, {
          signal,
          onWait: (until) => {
            if (!signal.aborted) setWaitingUntil(until)
          },
          onProgress: ({ extras, done, total }) => {
            if (signal.aborted) return
            setLoaded({ library, extras })
            setProgress({ done, total })
            if (done > 0) void writeCache({ library, extras })
          },
        })
      } catch (cause) {
        if (!signal.aborted)
          setError({ message: describeError(cause, library.username), canResume: true })
      } finally {
        if (!signal.aborted) setProgress(null)
      }
    }

    const timer = setTimeout(() => void expand(), EXPANSION_DELAY)
    return () => {
      clearTimeout(timer)
      controller.abort()
      setProgress(null)
      setWaitingUntil(null)
    }
  }, [library, seeds, visibility, attempt])

  const retry = useCallback(() => {
    setAttempt((n) => n + 1)
  }, [])

  return { library, sources, isLoading, progress, waitingUntil, error, load, retry }
}
