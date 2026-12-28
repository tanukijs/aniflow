import { Handle, type NodeProps, Position } from '@xyflow/react'
import { useState } from 'react'

import { MediaListStatus, MediaStatus } from '../graphql'
import { FORMAT_LABELS, LIST_STATUS_LABELS, STATUS_LABELS } from '../lib/constants'
import { titleOf } from '../lib/graph/franchises'
import type { AnimeFlowNode, FranchiseEntry, FuzzyDate, YearFlowNode } from '../types'

export function CoverImage({
  cover,
  color,
  className = '',
}: {
  cover?: string
  color?: string
  className?: string
}) {
  const [loaded, setLoaded] = useState(false)
  return (
    <div
      className={`relative overflow-hidden bg-slate-100 ${className}`}
      style={color ? { backgroundColor: color } : undefined}
    >
      {cover && (
        <img
          src={cover}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => {
            setLoaded(true)
          }}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  )
}

const monthFormat = new Intl.DateTimeFormat('fr', { month: 'short', year: 'numeric' })

function formatDate(date?: FuzzyDate | null): string {
  if (!date?.year) return 'Sans date'
  if (!date.month) return String(date.year)
  return monthFormat.format(new Date(date.year, date.month - 1))
}

/** What the user has done with this anime, and how loudly to show it. */
function watchBadge({ listStatus, progress, media, isGap }: FranchiseEntry) {
  if (listStatus === undefined) {
    return isGap
      ? { label: 'Pas vu', className: 'bg-rose-600 text-white' }
      : { label: STATUS_LABELS[MediaStatus.NotYetReleased], className: 'bg-slate-700 text-white' }
  }
  const label = LIST_STATUS_LABELS[listStatus]
  switch (listStatus) {
    case MediaListStatus.Completed:
    case MediaListStatus.Repeating:
      return { label, className: 'bg-emerald-600 text-white' }
    case MediaListStatus.Planning:
      return { label, className: 'bg-amber-500 text-slate-900' }
    case MediaListStatus.Current:
    case MediaListStatus.Paused:
      return {
        label: `${label} ${String(progress)}/${String(media.episodes ?? '?')}`,
        className: 'bg-blue-600 text-white',
      }
    case MediaListStatus.Dropped:
      return { label, className: 'bg-slate-700 text-white' }
  }
}

export function AnimeNode({ data: { entry } }: NodeProps<AnimeFlowNode>) {
  const { media, order, isGap } = entry
  const badge = watchBadge(entry)
  const title = titleOf(media)
  const details = [
    media.format && FORMAT_LABELS[media.format],
    media.episodes && media.episodes > 1 && `${String(media.episodes)} ép.`,
    media.status === MediaStatus.Releasing && STATUS_LABELS[media.status],
  ].filter(Boolean)

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden rounded-lg border bg-white shadow-sm ${
        isGap ? 'border-rose-500 ring-2 ring-rose-200' : 'border-slate-200'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!invisible" />
      <div className="relative">
        <CoverImage
          cover={media.coverImage?.large ?? media.coverImage?.medium ?? undefined}
          color={media.coverImage?.color ?? undefined}
          className="h-[222px] w-full"
        />
        <span className="absolute top-1.5 left-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-900/85 px-1.5 text-xs font-bold text-white tabular-nums">
          {order}
        </span>
        <span
          className={`absolute right-1.5 bottom-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
        >
          {badge.label}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-2">
        <a
          href={media.siteUrl ?? `https://anilist.co/anime/${String(media.id)}`}
          target="_blank"
          rel="noreferrer"
          className="line-clamp-2 text-xs leading-tight font-semibold break-words text-slate-800 hover:text-blue-600 hover:underline"
          title={title}
        >
          {title}
        </a>
        <p className="mt-auto text-[11px] leading-snug font-medium text-slate-600">
          {formatDate(media.startDate)}
        </p>
        <p className="truncate text-[11px] leading-snug text-slate-500">{details.join(' · ')}</p>
      </div>
      <Handle type="source" position={Position.Right} className="!invisible" />
    </div>
  )
}

export function YearNode({ data }: NodeProps<YearFlowNode>) {
  return (
    <div className="border-b-2 border-slate-300 pb-1 text-sm font-bold text-slate-500 tabular-nums">
      {data.label}
    </div>
  )
}
