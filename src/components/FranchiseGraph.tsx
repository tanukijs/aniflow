import { Background, Controls, MiniMap, ReactFlow, type ReactFlowInstance } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useEffect, useMemo, useRef, useState } from 'react'

import { layoutFranchise } from '../lib/graph/layout'
import type { FlowNode, Franchise, RelationFlowEdge } from '../types'
import { AnimeNode, YearNode } from './AnimeNode'
import { RelationEdge } from './RelationEdge'

const nodeTypes = { anime: AnimeNode, year: YearNode }
const edgeTypes = { relation: RelationEdge }

const FIT_PADDING = 0.06
const FIT_MAX_ZOOM = 1.1
/** Below this, cards can't be read: show the start of the franchise instead. */
const READABLE_ZOOM = 0.35
const MINIMAP_THRESHOLD = 15

export function FranchiseGraph({ franchise }: { franchise: Franchise }) {
  const [flow, setFlow] = useState<ReactFlowInstance<FlowNode, RelationFlowEdge> | null>(null)
  const { nodes, edges } = useMemo(() => layoutFranchise(franchise), [franchise])

  // Refit only when the franchise gains or loses an anime, so that toggling a
  // filter that doesn't affect it leaves the user's view alone.
  const content = franchise.entries.map((entry) => entry.media.id).join()
  const containerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!flow || !content) return
    // Defer so React Flow has applied the new nodes before fitting.
    const id = requestAnimationFrame(() => {
      const container = containerRef.current
      if (!container) return
      const bounds = flow.getNodesBounds(flow.getNodes())
      const scale = Math.min(
        container.clientWidth / bounds.width,
        container.clientHeight / bounds.height,
      )
      if (scale * (1 - FIT_PADDING) >= READABLE_ZOOM) {
        void flow.fitView({ padding: FIT_PADDING, maxZoom: FIT_MAX_ZOOM, duration: 300 })
      } else {
        const zoom = READABLE_ZOOM * 1.3
        const margin = 32
        void flow.setViewport(
          { x: margin - bounds.x * zoom, y: margin - bounds.y * zoom, zoom },
          { duration: 300 },
        )
      }
    })
    return () => {
      cancelAnimationFrame(id)
    }
  }, [flow, content])

  const total = franchise.entries.length
  return (
    <section className="flex h-full flex-col">
      <header className="flex items-baseline gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <h2 className="truncate text-sm font-semibold text-slate-800">{franchise.title}</h2>
        <p className="shrink-0 text-xs text-slate-500">
          {total} anime{total > 1 ? 's' : ''} par date de sortie
          {franchise.gapCount > 0 && (
            <span className="font-semibold text-rose-700"> · {franchise.gapCount} à voir</span>
          )}
        </p>
      </header>
      <div ref={containerRef} className="min-h-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onInit={setFlow}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          minZoom={0.05}
          maxZoom={2}
        >
          <Background color="#cbd5e1" gap={20} />
          <Controls showInteractive={false} />
          {total > MINIMAP_THRESHOLD && (
            <MiniMap<FlowNode>
              pannable
              zoomable
              nodeColor={(node) =>
                node.type !== 'anime'
                  ? 'transparent'
                  : node.data.entry.isGap
                    ? '#f43f5e'
                    : '#94a3b8'
              }
            />
          )}
        </ReactFlow>
      </div>
    </section>
  )
}
