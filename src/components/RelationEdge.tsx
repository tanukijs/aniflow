import { BaseEdge, type EdgeProps } from '@xyflow/react'

import type { Point, RelationFlowEdge } from '../types'

const CORNER_RADIUS = 8

/** Turn waypoints into an SVG path with rounded corners. */
function roundedPath(points: Point[]): string {
  return points
    .map((point, i) => {
      if (i === 0) return `M ${String(point.x)} ${String(point.y)}`
      if (i === points.length - 1) return `L ${String(point.x)} ${String(point.y)}`
      const towards = (other: Point) => {
        const distance = Math.hypot(other.x - point.x, other.y - point.y)
        if (distance === 0) return point
        const ratio = Math.min(CORNER_RADIUS, distance / 2) / distance
        return {
          x: point.x + (other.x - point.x) * ratio,
          y: point.y + (other.y - point.y) * ratio,
        }
      }
      const before = towards(points[i - 1])
      const after = towards(points[i + 1])
      return (
        `L ${String(before.x)} ${String(before.y)} ` +
        `Q ${String(point.x)} ${String(point.y)} ${String(after.x)} ${String(after.y)}`
      )
    })
    .join(' ')
}

export function RelationEdge({ data, label, markerEnd, style }: EdgeProps<RelationFlowEdge>) {
  if (!data) return null
  return (
    <BaseEdge
      path={roundedPath(data.points)}
      markerEnd={markerEnd}
      style={style}
      label={label}
      labelX={data.labelAt.x}
      labelY={data.labelAt.y}
      labelStyle={{ fontSize: 10, fontWeight: 600, fill: style?.stroke }}
      labelBgStyle={{ fill: '#f1f5f9' }}
      labelBgPadding={[4, 2]}
    />
  )
}
