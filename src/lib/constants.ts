import { MediaFormat, MediaListStatus, MediaRelation, MediaStatus } from '../graphql'

export const NODE_WIDTH = 160
export const NODE_HEIGHT = 312

/** Relations toggled together: each is the other one seen from the far end. */
export const RELATION_GROUPS: MediaRelation[][] = [
  [MediaRelation.Sequel, MediaRelation.Prequel],
  [MediaRelation.SideStory, MediaRelation.Parent],
  [MediaRelation.SpinOff],
  [MediaRelation.Alternative],
  [MediaRelation.Summary],
  [MediaRelation.Compilation, MediaRelation.Contains],
  [MediaRelation.SameUniverse],
  [MediaRelation.Character],
  [MediaRelation.Other],
]

/** Manga and novel formats are left out: the app only deals with anime. */
export const ANIME_FORMATS = [
  MediaFormat.Tv,
  MediaFormat.Movie,
  MediaFormat.Ova,
  MediaFormat.Ona,
  MediaFormat.Special,
  MediaFormat.TvShort,
  MediaFormat.Music,
]

export const MEDIA_STATUSES = [
  MediaStatus.Finished,
  MediaStatus.Releasing,
  MediaStatus.NotYetReleased,
  MediaStatus.Hiatus,
  MediaStatus.Cancelled,
]

export const LIST_STATUSES = [
  MediaListStatus.Completed,
  MediaListStatus.Current,
  MediaListStatus.Repeating,
  MediaListStatus.Paused,
  MediaListStatus.Dropped,
  MediaListStatus.Planning,
]

/** What a link's target is to its source; also names the relation filters. */
export const RELATION_LABELS: Record<MediaRelation, string> = {
  [MediaRelation.Sequel]: 'Suite',
  [MediaRelation.Prequel]: 'Préquelle',
  [MediaRelation.SideStory]: 'Side story',
  [MediaRelation.Parent]: 'Principal',
  [MediaRelation.SpinOff]: 'Spin-off',
  [MediaRelation.Alternative]: 'Alternative',
  [MediaRelation.Summary]: 'Résumé',
  [MediaRelation.Compilation]: 'Compilation',
  [MediaRelation.Contains]: 'Contient',
  [MediaRelation.SameUniverse]: 'Même univers',
  [MediaRelation.Character]: 'Personnage',
  [MediaRelation.Other]: 'Autre',
  [MediaRelation.Adaptation]: 'Adaptation',
  [MediaRelation.Source]: 'Source',
}

export const FORMAT_LABELS: Record<MediaFormat, string> = {
  [MediaFormat.Tv]: 'Série',
  [MediaFormat.TvShort]: 'Série courte',
  [MediaFormat.Movie]: 'Film',
  [MediaFormat.Ova]: 'OVA',
  [MediaFormat.Ona]: 'ONA',
  [MediaFormat.Special]: 'Spécial',
  [MediaFormat.Music]: 'Clip',
  [MediaFormat.Manga]: 'Manga',
  [MediaFormat.Novel]: 'Roman',
  [MediaFormat.OneShot]: 'One-shot',
}

export const STATUS_LABELS: Record<MediaStatus, string> = {
  [MediaStatus.Finished]: 'Terminé',
  [MediaStatus.Releasing]: 'En diffusion',
  [MediaStatus.NotYetReleased]: 'À venir',
  [MediaStatus.Hiatus]: 'En suspens',
  [MediaStatus.Cancelled]: 'Annulé',
}

export const LIST_STATUS_LABELS: Record<MediaListStatus, string> = {
  [MediaListStatus.Completed]: 'Vu',
  [MediaListStatus.Current]: 'En cours',
  [MediaListStatus.Repeating]: 'Revisionnage',
  [MediaListStatus.Paused]: 'En pause',
  [MediaListStatus.Dropped]: 'Abandonné',
  [MediaListStatus.Planning]: 'Prévu',
}

/** Toggle a group of values together. */
export function toggleAll<T>(selected: T[], values: T[]): T[] {
  return values.some((value) => selected.includes(value))
    ? selected.filter((value) => !values.includes(value))
    : [...selected, ...values]
}
