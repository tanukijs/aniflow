import type { Edge, Node } from '@xyflow/react'

import type { MediaFormat, MediaListStatus, MediaRelation, MediaStatus, MediaType } from './graphql'

export interface FuzzyDate {
  year?: number | null
  month?: number | null
  day?: number | null
}

/** An anime as returned by our queries. */
export interface Media {
  id: number
  type?: MediaType | null
  title?: { userPreferred?: string | null } | null
  format?: MediaFormat | null
  status?: MediaStatus | null
  episodes?: number | null
  siteUrl?: string | null
  startDate?: FuzzyDate | null
  coverImage?: { medium?: string | null; large?: string | null; color?: string | null } | null
  /** Absent on the shallow copies found at the far end of a relation. */
  relations?: { edges?: (MediaRelationEdge | null)[] | null } | null
}

export interface MediaRelationEdge {
  relationType?: MediaRelation | null
  node?: Media | null
}

/** One anime of the user's AniList library, whatever list it sits in. */
export interface LibraryEntry {
  media: Media
  status: MediaListStatus
  progress: number
}

export interface Library {
  username: string
  /** Epoch milliseconds. */
  fetchedAt: number
  entries: Map<number, LibraryEntry>
}

export interface Visibility {
  relation: MediaRelation[]
  format: MediaFormat[]
  status: MediaStatus[]
}

/** How many anime each switched-off filter value is hiding. */
export interface HiddenCounts {
  relation: Map<MediaRelation, number>
  format: Map<MediaFormat, number>
  status: Map<MediaStatus, number>
}

/** A link between two anime, always oriented older → newer. */
export interface Link {
  source: number
  target: number
  /** What the target is to the source. */
  relation: MediaRelation
}

/** An anime placed in its franchise. */
export interface FranchiseEntry {
  media: Media
  /** Release order within the franchise, starting at 1. */
  order: number
  /** Undefined when the anime is in none of the user's lists. */
  listStatus?: MediaListStatus
  progress: number
  /** Released, and neither watched nor started. */
  isGap: boolean
}

export interface Franchise {
  baseId: number
  title: string
  cover?: string
  coverColor?: string
  /** Sorted by release order. */
  entries: FranchiseEntry[]
  links: Link[]
  gapCount: number
}

export type AnimeFlowNode = Node<{ entry: FranchiseEntry }, 'anime'>
export type YearFlowNode = Node<{ label: string }, 'year'>
export type FlowNode = AnimeFlowNode | YearFlowNode

export interface Point {
  x: number
  y: number
}

export type RelationFlowEdge = Edge<
  { relation: MediaRelation; points: Point[]; labelAt: Point },
  'relation'
>
