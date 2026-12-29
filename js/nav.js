import { segDist } from './world.js';

export function buildGraph(data) {
  const nodes = [], ids = new Map(), adj = [], width = new Map(), edges = [];
  const id = p => { const k = p[0].toFixed(1) + ',' + p[1].toFixed(1); if (!ids.has(k)) { ids.set(k, nodes.length); nodes.push(p); adj.push([]); } return ids.get(k); };
  const link = (a, b, w) => { if (a === b || adj[a].includes(b)) return; adj[a].push(b); adj[b].push(a); width.set(a + '-' + b, w); width.set(b + '-' + a, w); edges.push([a, b]); };
  for (const r of data.roads) for (let i = 1; i < r.p.length; i++) link(id(r.p[i - 1]), id(r.p[i]), r.w);
  // Join small mapping gaps between otherwise separate pieces (closest pairs first, 30 m at most).
  const parent = nodes.map((_, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (const [a, b] of edges) parent[find(a)] = find(b);
  const gaps = [];
  nodes.forEach((p, i) => nodes.forEach((q, j) => { if (j > i) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 30) gaps.push([d, i, j]); } }));
  let bridged = 0;
  for (const [, i, j] of gaps.sort((a, b) => a[0] - b[0])) if (find(i) !== find(j)) { link(i, j, 4); parent[find(i)] = find(j); bridged++; }
  const size = {}; nodes.forEach((_, i) => size[find(i)] = (size[find(i)] || 0) + 1);
  const main = +Object.keys(size).sort((a, b) => size[b] - size[a])[0];
  const connected = nodes.map((_, i) => find(i) === main);
  return { nodes, adj, width, edges: edges.filter(e => connected[e[0]]), connected, bridged };
}

export function nearestEdge(g, x, z) {
  let best = null;
  for (const [a, b] of g.edges) { const s = segDist(x, z, g.nodes[a], g.nodes[b]); if (!best || s.d < best.d) best = { d: s.d, a, b, p: [s.px, s.pz] }; }
  return best;
}
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// A* from the closest point on a road to the closest point on a road.
export function findRoute(g, from, to) {
  const s = nearestEdge(g, ...from), t = nearestEdge(g, ...to);
  if ((s.a === t.a && s.b === t.b) || (s.a === t.b && s.b === t.a)) return [from, s.p, t.p];
  const cost = new Map(), prev = new Map(), open = new Set(), goal = new Set([t.a, t.b]);
  for (const n of [s.a, s.b]) { cost.set(n, dist(s.p, g.nodes[n])); open.add(n); }
  const score = n => cost.get(n) + dist(g.nodes[n], t.p);
  let end = null, best = Infinity;
  while (open.size) {
    let cur = null; for (const n of open) if (cur === null || score(n) < score(cur)) cur = n;
    if (score(cur) >= best) break;
    open.delete(cur);
    if (goal.has(cur)) { const total = cost.get(cur) + dist(g.nodes[cur], t.p); if (total < best) { best = total; end = cur; } }
    for (const n of g.adj[cur]) { const c = cost.get(cur) + dist(g.nodes[cur], g.nodes[n]); if (!cost.has(n) || c < cost.get(n)) { cost.set(n, c); prev.set(n, cur); open.add(n); } }
  }
  if (end === null) return null;
  const path = [];
  for (let n = end; n !== undefined; n = prev.get(n)) path.unshift(g.nodes[n]);
  return [from, s.p, ...path, t.p];
}

export const length = path => path.reduce((s, p, i) => i ? s + dist(path[i - 1], p) : 0, 0);

// Distance left along the route and the next real turn.
export function progress(path, x, z) {
  let best = { d: Infinity, i: 1 };
  for (let i = 1; i < path.length; i++) { const s = segDist(x, z, path[i - 1], path[i]); if (s.d < best.d) best = { d: s.d, i, p: [s.px, s.pz] }; }
  const rest = [best.p, ...path.slice(best.i)];
  let along = 0, turn = 'arrive', turnIn = length(rest);
  for (let i = 1; i < rest.length - 1; i++) {
    along += dist(rest[i - 1], rest[i]);
    // Headings 6 m before and after the corner, so short kinks are ignored.
    const at = (dir) => { let left = 6, j = i; while (left > 0 && rest[j + dir]) { const d = dist(rest[j], rest[j + dir]); if (d >= left) { const k = left / d; return [rest[j][0] + (rest[j + dir][0] - rest[j][0]) * k, rest[j][1] + (rest[j + dir][1] - rest[j][1]) * k]; } left -= d; j += dir; } return rest[j]; };
    const a = at(-1), b = rest[i], c = at(1);
    let diff = Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]);
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > .7 && along > 3) { turn = diff > 0 ? 'left' : 'right'; turnIn = along; break; }
  }
  return { off: best.d, rest, remaining: length(rest), turn, turnIn };
}
