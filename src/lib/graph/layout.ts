import { MarkerType } from '@xyflow/react'

import { MediaFormat, MediaRelation } from '../../graphql'
import type {
  AnimeFlowNode,
  Franchise,
  FranchiseEntry,
  Link,
  Point,
  RelationFlowEdge,
  YearFlowNode,
} from '../../types'
import { NODE_HEIGHT, NODE_WIDTH, RELATION_LABELS } from '../constants'
import { isStoryline } from './traverse'

const COLUMN_GAP = 112
const ROW_GAP = 56
const COLUMN_STEP = NODE_WIDTH + COLUMN_GAP
const ROW_STEP = NODE_HEIGHT + ROW_GAP
const YEAR_OFFSET = 72
/** Vertical distance between the lines arriving on the same card. */
const ENTRY_SPACING = 22
const MAX_ENTRY_OFFSET = 5 * ENTRY_SPACING
/** Distance between parallel lines sharing a gutter or a channel. */
const LINE_SPACING = 6

interface Cell {
  column: number
  row: number
  /** First column of the free stretch of row leading to the card. */
  clearFrom: number
}

export interface FranchiseLayout {
  nodes: (AnimeFlowNode | YearFlowNode)[]
  edges: RelationFlowEdge[]
}

const yearOf = (entry: FranchiseEntry) => entry.media.startDate?.year ?? undefined

/**
 * Columns follow the release order: an anime is never drawn to the left of an
 * older one. Neighbours released the same year share a column when no link
 * joins them, which keeps big franchises compact.
 */
function assignColumns({ entries, links }: Franchise): Map<number, number> {
  const linked = new Set(links.map(({ source, target }) => `${String(source)}-${String(target)}`))
  const columns = new Map<number, number>()
  let current: FranchiseEntry[] = []
  let column = -1
  for (const entry of entries) {
    const fits =
      current.length > 0 &&
      yearOf(current[0]) === yearOf(entry) &&
      !current.some(({ media }) => linked.has(`${String(media.id)}-${String(entry.media.id)}`))
    if (!fits) {
      current = []
      column++
    }
    current.push(entry)
    columns.set(entry.media.id, column)
  }
  return columns
}

/**
 * The longest prequel → sequel chain, TV series counting most. It is drawn as
 * a straight line on the first row.
 */
function findMainLine({ entries, links }: Franchise): Set<number> {
  const incoming = new Map<number, number[]>()
  for (const { source, target, relation } of links) {
    if (relation !== MediaRelation.Sequel) continue
    incoming.set(target, [...(incoming.get(target) ?? []), source])
  }
  const best = new Map<number, { score: number; previous?: number }>()
  let last: number | undefined
  // Links go older → newer, so sources are always scored before their targets.
  for (const { media } of entries) {
    const own = media.format === MediaFormat.Tv ? 100 : media.format === MediaFormat.Movie ? 10 : 1
    let score = own
    let previous: number | undefined
    for (const source of incoming.get(media.id) ?? []) {
      const candidate = (best.get(source)?.score ?? 0) + own
      if (candidate > score) {
        score = candidate
        previous = source
      }
    }
    best.set(media.id, { score, previous })
    if (last === undefined || score > (best.get(last)?.score ?? 0)) last = media.id
  }
  const line = new Set<number>()
  for (let id = last; id !== undefined; id = best.get(id)?.previous) line.add(id)
  return line
}

/** Tracks which columns of each row are taken by a card or a line. */
class Rows {
  private readonly taken: Set<number>[] = []

  isFree(row: number, from: number, to: number): boolean {
    for (let column = from; column <= to; column++) {
      if (row < this.taken.length && this.taken[row].has(column)) return false
    }
    return true
  }

  firstFree(from: number, to: number): number {
    let row = 0
    while (!this.isFree(row, from, to)) row++
    return row
  }

  take(row: number, from: number, to: number): void {
    while (this.taken.length <= row) this.taken.push(new Set())
    for (let column = from; column <= to; column++) this.taken[row].add(column)
  }
}

/**
 * Give every anime a cell. The main line fills the first row; the others go
 * next to their closest older relative when a straight line can reach them,
 * or wherever their card fits when that would waste rows.
 */
function assignCells(franchise: Franchise): Map<number, Cell> {
  const columns = assignColumns(franchise)
  const columnOf = (id: number) => columns.get(id) ?? 0
  const parents = new Map<number, number>()
  for (const { source, target } of franchise.links) {
    const known = parents.get(target)
    if (known === undefined || columnOf(source) > columnOf(known)) parents.set(target, source)
  }

  const cells = new Map<number, Cell>()
  const rows = new Rows()
  const mainLine = findMainLine(franchise)
  let clearFrom: number | undefined
  for (const { media } of franchise.entries) {
    if (!mainLine.has(media.id)) continue
    const column = columnOf(media.id)
    clearFrom ??= column
    rows.take(0, clearFrom, column)
    cells.set(media.id, { column, row: 0, clearFrom })
    clearFrom = column + 1
  }

  for (const { media } of franchise.entries) {
    if (mainLine.has(media.id)) continue
    const column = columnOf(media.id)
    const parent = parents.get(media.id)
    const from = parent === undefined ? column : columnOf(parent) + 1
    const parentRow = parent === undefined ? 0 : (cells.get(parent)?.row ?? 0)
    const straightRow = rows.isFree(parentRow, from, column)
      ? parentRow
      : rows.firstFree(from, column)
    const cardRow = rows.firstFree(column, column)
    const isStraight = straightRow <= cardRow + 1
    const row = isStraight ? straightRow : cardRow
    const cell = { column, row, clearFrom: isStraight ? from : column }
    rows.take(row, cell.clearFrom, column)
    cells.set(media.id, cell)
  }
  return cells
}

/**
 * Draw a link without ever crossing a card: lines only run in the gutters
 * between columns, in the channels between rows, or along a clear row.
 */
function routeLink(
  source: Cell,
  target: Cell,
  entryOffset: number,
): { points: Point[]; labelAt: Point } {
  const start = {
    x: source.column * COLUMN_STEP + NODE_WIDTH,
    y: source.row * ROW_STEP + NODE_HEIGHT / 2,
  }
  const end = {
    x: target.column * COLUMN_STEP,
    y: target.row * ROW_STEP + NODE_HEIGHT / 2 + entryOffset,
  }
  const labelAt = { x: end.x - 42, y: end.y }
  const lane = (source.row % 3) * LINE_SPACING
  const leaveX = start.x + 12 + lane

  if (source.column + 1 >= target.clearFrom) {
    return {
      points: [start, { x: leaveX, y: start.y }, { x: leaveX, y: end.y }, end],
      labelAt,
    }
  }
  // Run through the channel under the source's row, which its other distant
  // relatives share, then come up or down in front of the target.
  const channelY =
    source.row * ROW_STEP + NODE_HEIGHT + ROW_GAP / 2 + ((source.column % 5) - 2) * LINE_SPACING
  const enterX = end.x - 84 + lane
  return {
    points: [
      start,
      { x: leaveX, y: start.y },
      { x: leaveX, y: channelY },
      { x: enterX, y: channelY },
      { x: enterX, y: end.y },
      end,
    ],
    labelAt,
  }
}

/** Position one franchise on a left-to-right timeline. */
export function layoutFranchise(franchise: Franchise): FranchiseLayout {
  const cells = assignCells(franchise)
  const cellOf = (id: number) => cells.get(id) ?? { column: 0, row: 0, clearFrom: 0 }

  const nodes: FranchiseLayout['nodes'] = franchise.entries.map((entry) => {
    const { column, row } = cellOf(entry.media.id)
    return {
      id: String(entry.media.id),
      type: 'anime',
      position: { x: column * COLUMN_STEP, y: row * ROW_STEP },
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      data: { entry },
    }
  })

  const years = new Map<string, { first: number; last: number }>()
  for (const entry of franchise.entries) {
    const label = yearOf(entry)?.toString() ?? 'Sans date'
    const { column } = cellOf(entry.media.id)
    years.set(label, { first: years.get(label)?.first ?? column, last: column })
  }
  for (const [label, { first, last }] of years) {
    nodes.push({
      id: `year-${label}`,
      type: 'year',
      position: { x: first * COLUMN_STEP, y: -YEAR_OFFSET },
      width: (last - first) * COLUMN_STEP + NODE_WIDTH,
      height: 24,
      data: { label },
    })
  }

  // Closest relative first: it gets the middle of the card, so the main lines
  // stay straight. The others arrive below, each with its own label.
  const entryOffsets = new Map<Link, number>()
  const arrivals = new Map<number, number>()
  const byDistance = [...franchise.links].sort(
    (a, b) => cellOf(b.source).column - cellOf(a.source).column,
  )
  for (const link of byDistance) {
    const rank = arrivals.get(link.target) ?? 0
    arrivals.set(link.target, rank + 1)
    entryOffsets.set(link, Math.min(rank * ENTRY_SPACING, MAX_ENTRY_OFFSET))
  }

  const edges = franchise.links.map((link): RelationFlowEdge => {
    const { source, target, relation } = link
    const color = relation === MediaRelation.Prequel ? '#d97706' : '#64748b'
    return {
      id: `${String(source)}-${String(target)}`,
      type: 'relation',
      source: String(source),
      target: String(target),
      // A plain arrow already means "sequel".
      label: relation === MediaRelation.Sequel ? undefined : RELATION_LABELS[relation],
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18 },
      style: {
        stroke: color,
        strokeWidth: 1.5,
        strokeDasharray: isStoryline(relation) ? undefined : '5 4',
      },
      data: { relation, ...routeLink(cellOf(source), cellOf(target), entryOffsets.get(link) ?? 0) },
    }
  })

  return { nodes, edges }
}
