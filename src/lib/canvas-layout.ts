/**
 * Auto-Layout algorithms for the Spatial Canvas.
 *
 * Provides force-directed, hierarchical, and radial layout strategies
 * that work entirely client-side with no external dependencies.
 */

import type { Node, Edge } from "@xyflow/react"

export type LayoutStrategy = "force" | "hierarchical" | "radial" | "grid"

interface LayoutOptions {
  strategy: LayoutStrategy
  spacing?: number      // px between nodes
  iterations?: number   // for force-directed
  centerX?: number
  centerY?: number
}

const DEFAULT_SPACING = 250
const DEFAULT_ITERATIONS = 80

// ─── Force-Directed Layout (Fruchterman–Reingold) ────────────
function forceDirectedLayout(
  nodes: Node[],
  edges: Edge[],
  opts: LayoutOptions,
): Node[] {
  const spacing = opts.spacing || DEFAULT_SPACING
  const iterations = opts.iterations || DEFAULT_ITERATIONS
  const cx = opts.centerX || 400
  const cy = opts.centerY || 300

  // Initialize positions
  const positions = nodes.map((n, i) => ({
    id: n.id,
    x: n.position.x || cx + Math.cos((2 * Math.PI * i) / nodes.length) * spacing,
    y: n.position.y || cy + Math.sin((2 * Math.PI * i) / nodes.length) * spacing,
    vx: 0,
    vy: 0,
  }))

  const idxMap = new Map<string, number>()
  positions.forEach((p, i) => idxMap.set(p.id, i))

  const area = spacing * spacing * nodes.length
  const k = Math.sqrt(area / Math.max(nodes.length, 1))

  for (let iter = 0; iter < iterations; iter++) {
    const temperature = spacing * (1 - iter / iterations) * 0.5

    // Repulsive forces between all pairs
    for (let i = 0; i < positions.length; i++) {
      positions[i].vx = 0
      positions[i].vy = 0
      for (let j = 0; j < positions.length; j++) {
        if (i === j) continue
        const dx = positions[i].x - positions[j].x
        const dy = positions[i].y - positions[j].y
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1)
        const force = (k * k) / dist
        positions[i].vx += (dx / dist) * force
        positions[i].vy += (dy / dist) * force
      }
    }

    // Attractive forces along edges
    for (const edge of edges) {
      const si = idxMap.get(edge.source)
      const ti = idxMap.get(edge.target)
      if (si === undefined || ti === undefined) continue

      const dx = positions[si].x - positions[ti].x
      const dy = positions[si].y - positions[ti].y
      const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1)
      const force = (dist * dist) / k

      const fx = (dx / dist) * force
      const fy = (dy / dist) * force

      positions[si].vx -= fx
      positions[si].vy -= fy
      positions[ti].vx += fx
      positions[ti].vy += fy
    }

    // Gravity toward center
    for (const p of positions) {
      const dx = cx - p.x
      const dy = cy - p.y
      p.vx += dx * 0.01
      p.vy += dy * 0.01
    }

    // Apply velocities with temperature cooling
    for (const p of positions) {
      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy)
      if (speed > 0) {
        const limitedSpeed = Math.min(speed, temperature)
        p.x += (p.vx / speed) * limitedSpeed
        p.y += (p.vy / speed) * limitedSpeed
      }
    }
  }

  return nodes.map((n) => {
    const pos = positions.find((p) => p.id === n.id)
    return pos ? { ...n, position: { x: Math.round(pos.x), y: Math.round(pos.y) } } : n
  })
}

// ─── Hierarchical (Layered) Layout ───────────────────────────
function hierarchicalLayout(
  nodes: Node[],
  edges: Edge[],
  opts: LayoutOptions,
): Node[] {
  const spacing = opts.spacing || DEFAULT_SPACING
  const cx = opts.centerX || 400

  // Build adjacency lists
  const children = new Map<string, string[]>()
  const parents = new Map<string, string[]>()
  const allIds = new Set(nodes.map((n) => n.id))

  for (const edge of edges) {
    if (!allIds.has(edge.source) || !allIds.has(edge.target)) continue
    if (!children.has(edge.source)) children.set(edge.source, [])
    children.get(edge.source)!.push(edge.target)
    if (!parents.has(edge.target)) parents.set(edge.target, [])
    parents.get(edge.target)!.push(edge.source)
  }

  // Find roots (nodes with no parents)
  const roots = nodes.filter((n) => !parents.has(n.id) || parents.get(n.id)!.length === 0)
  if (roots.length === 0 && nodes.length > 0) roots.push(nodes[0])

  // BFS to assign layers
  const layers = new Map<string, number>()
  const queue = roots.map((r) => ({ id: r.id, layer: 0 }))
  const visited = new Set<string>()

  while (queue.length > 0) {
    const { id, layer } = queue.shift()!
    if (visited.has(id)) continue
    visited.add(id)
    layers.set(id, layer)

    const kids = children.get(id) || []
    for (const kid of kids) {
      if (!visited.has(kid)) {
        queue.push({ id: kid, layer: layer + 1 })
      }
    }
  }

  // Assign unvisited nodes to layer 0
  for (const n of nodes) {
    if (!layers.has(n.id)) layers.set(n.id, 0)
  }

  // Group by layer and position
  const layerGroups = new Map<number, string[]>()
  for (const [id, layer] of layers) {
    if (!layerGroups.has(layer)) layerGroups.set(layer, [])
    layerGroups.get(layer)!.push(id)
  }

  const posMap = new Map<string, { x: number; y: number }>()
  for (const [layer, ids] of layerGroups) {
    const width = ids.length * spacing
    const startX = cx - width / 2
    ids.forEach((id, i) => {
      posMap.set(id, { x: startX + i * spacing + spacing / 2, y: layer * (spacing * 0.8) + 100 })
    })
  }

  return nodes.map((n) => {
    const pos = posMap.get(n.id)
    return pos ? { ...n, position: pos } : n
  })
}

// ─── Radial Layout ───────────────────────────────────────────
function radialLayout(
  nodes: Node[],
  edges: Edge[],
  opts: LayoutOptions,
): Node[] {
  const spacing = opts.spacing || DEFAULT_SPACING
  const cx = opts.centerX || 500
  const cy = opts.centerY || 400

  if (nodes.length === 0) return nodes
  if (nodes.length === 1) return [{ ...nodes[0], position: { x: cx, y: cy } }]

  // Find the most connected node as center
  const degree = new Map<string, number>()
  for (const n of nodes) degree.set(n.id, 0)
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) || 0) + 1)
    degree.set(e.target, (degree.get(e.target) || 0) + 1)
  }
  const centerNode = [...degree.entries()].sort((a, b) => b[1] - a[1])[0][0]

  // BFS from center to assign rings
  const rings = new Map<string, number>()
  const bfsQueue = [{ id: centerNode, ring: 0 }]
  const visited = new Set<string>()
  const adj = new Map<string, Set<string>>()
  
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, new Set())
    if (!adj.has(e.target)) adj.set(e.target, new Set())
    adj.get(e.source)!.add(e.target)
    adj.get(e.target)!.add(e.source)
  }

  while (bfsQueue.length > 0) {
    const { id, ring } = bfsQueue.shift()!
    if (visited.has(id)) continue
    visited.add(id)
    rings.set(id, ring)
    for (const neighbor of adj.get(id) || []) {
      if (!visited.has(neighbor)) bfsQueue.push({ id: neighbor, ring: ring + 1 })
    }
  }

  // Unvisited nodes go to outermost ring
  const maxRing = Math.max(1, ...[...rings.values()])
  for (const n of nodes) {
    if (!rings.has(n.id)) rings.set(n.id, maxRing + 1)
  }

  // Position nodes in concentric circles
  const ringGroups = new Map<number, string[]>()
  for (const [id, ring] of rings) {
    if (!ringGroups.has(ring)) ringGroups.set(ring, [])
    ringGroups.get(ring)!.push(id)
  }

  const posMap = new Map<string, { x: number; y: number }>()
  for (const [ring, ids] of ringGroups) {
    if (ring === 0) {
      posMap.set(ids[0], { x: cx, y: cy })
      continue
    }
    const radius = ring * spacing * 0.7
    ids.forEach((id, i) => {
      const angle = (2 * Math.PI * i) / ids.length - Math.PI / 2
      posMap.set(id, {
        x: Math.round(cx + Math.cos(angle) * radius),
        y: Math.round(cy + Math.sin(angle) * radius),
      })
    })
  }

  return nodes.map((n) => {
    const pos = posMap.get(n.id)
    return pos ? { ...n, position: pos } : n
  })
}

// ─── Grid Layout ─────────────────────────────────────────────
function gridLayout(nodes: Node[], opts: LayoutOptions): Node[] {
  const spacing = opts.spacing || DEFAULT_SPACING
  const cols = Math.ceil(Math.sqrt(nodes.length))

  return nodes.map((n, i) => ({
    ...n,
    position: {
      x: (i % cols) * spacing + 100,
      y: Math.floor(i / cols) * spacing + 100,
    },
  }))
}

// ─── Public Entry Point ─────────────────────────────────────
export function autoLayout(
  nodes: Node[],
  edges: Edge[],
  options: LayoutOptions = { strategy: "force" },
): Node[] {
  if (nodes.length === 0) return nodes

  switch (options.strategy) {
    case "force":
      return forceDirectedLayout(nodes, edges, options)
    case "hierarchical":
      return hierarchicalLayout(nodes, edges, options)
    case "radial":
      return radialLayout(nodes, edges, options)
    case "grid":
      return gridLayout(nodes, options)
    default:
      return forceDirectedLayout(nodes, edges, options)
  }
}
