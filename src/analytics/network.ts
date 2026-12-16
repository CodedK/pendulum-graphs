import type { GraphSettings } from '../model/config'
import { length, type Point } from './spatial'
export type Edge = [number, number, number]
export function mst(p: Point[]): Edge[] {
  const n = p.length,
    visited = new Uint8Array(n),
    best = new Float64Array(n).fill(Infinity),
    prev = new Int32Array(n).fill(-1),
    edges: Edge[] = []
  best[0] = 0
  for (let j = 0; j < n; j++) {
    let v = -1
    for (let i = 0; i < n; i++) if (!visited[i] && (v < 0 || best[i] < best[v])) v = i
    visited[v] = 1
    if (prev[v] >= 0) edges.push([prev[v], v, best[v]])
    for (let u = 0; u < n; u++)
      if (!visited[u]) {
        const d = length(p[u], p[v])
        if (d < best[u]) {
          best[u] = d
          prev[u] = v
        }
      }
  }
  return edges
}
export function buildEdges(p: Point[], g: GraphSettings): Edge[] {
  if (g.kind === 'mst') return mst(p)
  const n = p.length,
    edges: Edge[] = []
  const knn = ['directed', 'union', 'mutual'].includes(g.kind)
  const neighbors = knn
    ? p.map(
        (a, i) =>
          new Set(
            p
              .map((b, j) => [j, length(a, b)])
              .filter(([j]) => i !== j)
              .sort((a, b) => a[1] - b[1] || a[0] - b[0])
              .slice(0, g.k)
              .map((x) => x[0]),
          ),
      )
    : []
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const d = length(p[i], p[j])
      if (!knn) {
        if (g.kind === 'complete' || d <= g.radius) edges.push([i, j, d])
        continue
      }
      const ab = neighbors[i].has(j),
        ba = neighbors[j].has(i)
      if (g.kind === 'directed') {
        if (ab) edges.push([i, j, d])
        if (ba) edges.push([j, i, d])
      } else if (g.kind === 'union' ? ab || ba : ab && ba) edges.push([i, j, d])
    }
  return edges
}
function groups(adj: Set<number>[]) {
  const labels = new Int32Array(adj.length).fill(-1),
    sizes: number[] = []
  for (let i = 0; i < adj.length; i++)
    if (labels[i] < 0) {
      const id = sizes.length,
        q = [i]
      labels[i] = id
      for (let k = 0; k < q.length; k++)
        for (const v of adj[q[k]])
          if (labels[v] < 0) {
            q.push(v)
            labels[v] = id
          }
      sizes.push(q.length)
    }
  return { labels, sizes }
}
function strongCount(out: number[][]) {
  const n = out.length,
    ids = new Int32Array(n).fill(-1),
    low = new Int32Array(n),
    on = new Uint8Array(n),
    stack: number[] = []
  let id = 0,
    count = 0
  function visit(v: number) {
    ids[v] = low[v] = id++
    stack.push(v)
    on[v] = 1
    for (const w of out[v]) {
      if (ids[w] < 0) {
        visit(w)
        low[v] = Math.min(low[v], low[w])
      } else if (on[w]) low[v] = Math.min(low[v], ids[w])
    }
    if (low[v] === ids[v]) {
      count++
      let w
      do {
        w = stack.pop()!
        on[w] = 0
      } while (w !== v)
    }
  }
  for (let i = 0; i < n; i++) if (ids[i] < 0) visit(i)
  return count
}
function paths(adj: Edge[][], src: number, weighted: boolean, centrality: boolean) {
  const n = adj.length,
    d = new Float64Array(n).fill(Infinity),
    pred: number[][] = Array.from({ length: n }, () => []),
    sigma = new Float64Array(n),
    parent = new Int32Array(n).fill(-1),
    order: number[] = [],
    seen = new Uint8Array(n),
    queue = [src]
  d[src] = 0
  sigma[src] = 1
  for (let i = 0; i < n; i++) {
    let v = -1
    if (weighted) {
      for (let j = 0; j < n; j++) if (!seen[j] && Number.isFinite(d[j]) && (v < 0 || d[j] < d[v])) v = j
    } else v = queue[i] ?? -1
    if (v < 0) break
    seen[v] = 1
    order.push(v)
    for (const [, w, cost] of adj[v]) {
      const nd = d[v] + (weighted ? cost : 1)
      if (nd < d[w]) {
        if (!weighted) queue.push(w)
        d[w] = nd
        parent[w] = v
        if (centrality) {
          sigma[w] = 0
          pred[w] = []
        }
      }
      if (centrality && nd === d[w]) {
        sigma[w] += sigma[v]
        pred[w].push(v)
      }
    }
  }
  return { d, pred, sigma, order, parent }
}
export function graphMetrics(
  p: Point[],
  g: GraphSettings,
  source = 0,
  target = p.length - 1,
  deep = true,
) {
  const n = p.length,
    edges = buildEdges(p, g),
    directed = g.kind === 'directed',
    weak = Array.from({ length: n }, () => new Set<number>()),
    adj: Edge[][] = Array.from({ length: n }, () => [])
  let zero = false
  for (const [i, j, w] of edges) {
    weak[i].add(j)
    weak[j].add(i)
    adj[i].push([i, j, w])
    if (!directed) adj[j].push([j, i, w])
    if (!w) zero = true
  }
  const { labels, sizes } = groups(weak),
    largest = Math.max(...sizes),
    largestId = sizes.indexOf(largest),
    degrees = adj.map((a) => a.length),
    density = n < 2 ? 0 : (edges.length * (directed ? 1 : 2)) / (n * (n - 1))
  const complete = weak.every((s) => s.size === n - 1),
    tree = !directed && edges.length === n - sizes.length
  let closed = 0,
    triples = 0,
    local = 0
  if (complete && n > 2) {
    closed = triples = 1
    local = n
  } else if (!tree) {
    for (let v = 0; v < n; v++) {
      const a = [...weak[v]],
        possible = (a.length * (a.length - 1)) / 2
      let triangles = 0
      for (let j = 0; j < a.length; j++)
        for (let k = j + 1; k < a.length; k++) if (weak[a[j]].has(a[k])) triangles++
      closed += triangles
      triples += possible
      if (possible) local += triangles / possible
    }
  }
  let diameter = 0,
    sum = 0,
    reach = 0,
    eff = 0,
    lcMax = 0,
    lcSum = 0,
    lcReach = 0
  const canBrandes = !g.weighted || !zero,
    betweenness = new Float64Array(n),
    closeness: (number | null)[] = Array(n).fill(null),
    path: number[] = []
  let pathLength: number | null = null
  const allArcs = density === 1,
    shortcut = allArcs && !g.weighted
  if (deep) {
    for (let i = 0; i < n; i++) {
      if (shortcut) {
        if (n > 1) {
          diameter = lcMax = 1
          sum += n - 1
          eff += n - 1
          lcSum += n - 1
          reach += n - 1
          lcReach += n - 1
          closeness[i] = 1
        }
        if (i === source) {
          path.push(source)
          if (target !== source) path.push(target)
          pathLength = target === source ? 0 : 1
        }
        continue
      }
      const sp = paths(adj, i, g.weighted, canBrandes)
      let count = 0,
        total = 0
      sp.d.forEach((d, j) => {
        if (j === i || !Number.isFinite(d)) return
        reach++
        count++
        total += d
        sum += d
        diameter = Math.max(diameter, d)
        if (d > 0) eff += 1 / d
        if (labels[i] === largestId && labels[j] === largestId) {
          lcReach++
          lcSum += d
          lcMax = Math.max(d, lcMax)
        }
      })
      closeness[i] = total > 0 ? ((count / (n - 1)) * count) / total : count ? null : 0
      if (canBrandes) {
        const delta = new Float64Array(n)
        for (let z = sp.order.length - 1; z >= 0; z--) {
          const w = sp.order[z]
          for (const v of sp.pred[w]) delta[v] += (sp.sigma[v] / sp.sigma[w]) * (1 + delta[w])
          if (w !== i) betweenness[w] += delta[w]
        }
      }
      if (i === source && Number.isFinite(sp.d[target])) {
        pathLength = sp.d[target]
        for (let j = target; j >= 0; j = sp.parent[j]) path.unshift(j)
      }
    }
  }
  const full = deep && reach === n * (n - 1),
    treeEdges = !deep ? [] : g.kind === 'mst' ? edges : mst(p),
    weights = treeEdges.map((e) => e[2]).sort((a, b) => a - b)
  const sweep = Array.from({ length: 41 }, (_, i) => {
    const epsilon = ((weights.at(-1) ?? 0) * i) / 40
    return [epsilon, n - weights.filter((w) => w <= epsilon).length]
  })
  return {
    edges,
    directed,
    // A plain array keeps exported JSON snapshots array-shaped (a typed array stringifies as an object).
    labels: Array.from(labels),
    sizes,
    components: sizes.length,
    largest,
    strong: directed ? strongCount(adj.map((a) => a.map((e) => e[1]))) : sizes.length,
    degrees,
    minDegree: Math.min(...degrees),
    maxDegree: Math.max(...degrees),
    meanDegree: degrees.reduce((a, b) => a + b, 0) / n,
    isolated: weak.filter((s) => !s.size).length,
    density,
    clustering: local / n,
    transitivity: triples ? closed / triples : 0,
    diameter: full ? diameter : null,
    average: full && reach ? sum / reach : null,
    largestDiameter: deep && lcReach === largest * (largest - 1) ? lcMax : null,
    largestAverage: deep && lcReach === largest * (largest - 1) && lcReach ? lcSum / lcReach : null,
    efficiency: deep && n > 1 && (!g.weighted || !zero) ? eff / (n * (n - 1)) : null,
    closeness,
    betweenness:
      deep && canBrandes ? Array.from(betweenness, (v) => (n > 2 ? v / ((n - 1) * (n - 2)) : 0)) : null,
    path,
    pathLength,
    mstWeight: weights.reduce((a, b) => a + b, 0),
    sweep,
  }
}
export type Network = ReturnType<typeof graphMetrics>
