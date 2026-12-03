import * as THREE from 'three';
import { Miniature, TAU, paint, surface, lantern } from './miniature.js';

export const railHeight = 0.46;
export const ringRadius = (island) => island.radius * 0.94;
const up = new THREE.Vector3(0, 1, 0);
const direction = (a) => new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
const limit = THREE.MathUtils.clamp;

export function stationArc(island, from, to) {
  let sweep = to - from >= TAU ? TAU : THREE.MathUtils.euclideanModulo(to - from, TAU);
  if (sweep < 0.08) sweep += TAU;
  const radius = ringRadius(island);
  const curve = new THREE.Curve();
  curve.getPoint = (t, out = new THREE.Vector3()) =>
    out
      .copy(direction(from + t * sweep))
      .multiplyScalar(radius)
      .add(new THREE.Vector3(island.pos[0], island.pos[1] + railHeight, island.pos[2]));
  curve.getPointAt = curve.getPoint;
  curve.getLength = () => Math.max(0.01, sweep * radius);
  curve.getTangentAt = (t, out = new THREE.Vector3()) => out.copy(direction(from + t * sweep + Math.PI / 2));
  return curve;
}

function segmentDistance(a, b, point) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = limit(((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(point.x - a.x - dx * t, point.z - a.z - dz * t);
}

// Visibility graph in plan view. Even a player-built line between opposite
// corners must pass outside every intervening island's station and train envelope.
function corridor(a, b, islands) {
  const obstacles = islands
    .filter((i) => i !== a && i !== b)
    .map((i) => ({
      center: new THREE.Vector3(i.pos[0], 0, i.pos[2]),
      clearance: i.radius * 1.14 + 1.65
    }));
  const points = [a, b].map((i) => new THREE.Vector3(i.pos[0], 0, i.pos[2]));
  const clear = (p, q) => obstacles.every((o) => segmentDistance(p, q, o.center) >= o.clearance);
  if (clear(points[0], points[1])) return points;
  for (const o of obstacles) {
    for (let i = 0; i < 16; i++)
      points.push(
        direction((i * TAU) / 16)
          .multiplyScalar(o.clearance + 0.55)
          .add(o.center)
      );
  }
  const cost = points.map(() => Infinity),
    previous = [],
    visited = new Set();
  cost[0] = 0;
  while (!visited.has(1)) {
    let best = -1;
    for (let i = 0; i < points.length; i++)
      if (!visited.has(i) && Number.isFinite(cost[i]) && (best < 0 || cost[i] < cost[best])) best = i;
    if (best < 0) throw new Error('No clear railway corridor');
    visited.add(best);
    for (let i = 0; i < points.length; i++) {
      if (visited.has(i)) continue;
      const distance = cost[best] + points[best].distanceTo(points[i]);
      if (distance < cost[i] && clear(points[best], points[i])) {
        cost[i] = distance;
        previous[i] = best;
      }
    }
  }
  const route = [];
  for (let i = 1; i !== undefined; i = previous[i]) route.unshift(points[i]);
  return route;
}

function turnout(island, toward) {
  const center = new THREE.Vector3(...island.pos);
  center.y += railHeight;
  const axis = toward.clone().sub(center);
  axis.y = 0;
  axis.normalize();
  const angle = Math.atan2(axis.z, axis.x);
  const r = ringRadius(island),
    reach = r + Math.max(2.15, r * 0.34);
  const mouth = center.clone().addScaledVector(axis, reach);
  const spread = Math.acos(r / reach);
  const chord = Math.sqrt(Math.max(1, reach * reach - r * r));
  function branch(sign) {
    const theta = angle + sign * spread;
    const port = center.clone().addScaledVector(direction(theta), r);
    const tangent = direction(theta + Math.PI / 2);
    const p1 = port.clone().addScaledVector(tangent, -sign * chord * 0.36);
    const p2 = mouth.clone().addScaledVector(axis, -chord * 0.28);
    return new THREE.CubicBezierCurve3(port, p1, p2, mouth);
  }
  return { mouth, exit: branch(-1), entry: branch(1), exitAngle: angle - spread, entryAngle: angle + spread };
}

function roundedPlan(points) {
  const plan = new THREE.CurvePath();
  let start = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i],
      prev = points[i - 1],
      next = points[i + 1];
    const cut = Math.min(1.3, p.distanceTo(prev) * 0.32, p.distanceTo(next) * 0.32);
    const before = p.clone().addScaledVector(prev.clone().sub(p).normalize(), cut);
    const after = p.clone().addScaledVector(next.clone().sub(p).normalize(), cut);
    plan.add(new THREE.LineCurve3(start, before));
    plan.add(new THREE.QuadraticBezierCurve3(before, p, after));
    start = after;
  }
  plan.add(new THREE.LineCurve3(start, points[points.length - 1]));
  return plan;
}

function reversed(curve) {
  const reverse = new THREE.Curve();
  reverse.getPoint = (t, target) => curve.getPointAt(1 - t, target);
  reverse.getPointAt = reverse.getPoint;
  reverse.getLength = () => curve.getLength();
  reverse.getTangentAt = (t, target) => curve.getTangentAt(1 - t, target).negate();
  return reverse;
}
export function planBridge(a, b, islands) {
  const route = corridor(a, b, islands);
  const start = turnout(a, route[1]),
    end = turnout(b, route[route.length - 2]);
  route[0] = start.mouth.clone();
  route[route.length - 1] = end.mouth.clone();
  route.forEach((p) => {
    p.y = 0;
  });
  const ground = roundedPlan(route),
    length = ground.getLength();
  const rawSpan = new THREE.Curve();
  rawSpan.getPoint = (t, out = new THREE.Vector3()) => {
    out.copy(ground.getPointAt(limit(t, 0, 1)));
    const rise = Math.sin(Math.PI * t);
    out.y =
      THREE.MathUtils.lerp(start.mouth.y, end.mouth.y, t * t * (3 - 2 * t)) +
      rise * rise * Math.min(3.4, length * 0.088);
    return out;
  };
  // Uniform arc-length spline guarantees buttery-smooth train speed & tangent with zero turnout kinks!
  const span = new THREE.CatmullRomCurve3(rawSpan.getSpacedPoints(Math.max(24, Math.ceil(length * 1.2))));
  // Both directions use the same bridge. A turnout at either bridgehead
  // lets trains circulate smoothly around the station loop even at a terminus.
  function journey(exit, main, entry) {
    const path = new THREE.CurvePath();
    path.add(exit);
    path.add(main);
    path.add(reversed(entry));
    const totalLen = path.getLength();
    return new THREE.CatmullRomCurve3(path.getSpacedPoints(Math.max(40, Math.ceil(totalLen * 1.4))));
  }
  return {
    start,
    end,
    span,
    forward: journey(start.exit, span, end.entry),
    backward: journey(end.exit, reversed(span), start.entry)
  };
}

function frame(curve, t) {
  const p = curve.getPointAt(t),
    tangent = curve.getTangentAt(t);
  const side = new THREE.Vector3().crossVectors(up, tangent).normalize();
  return { p, tangent, side, point: (x, y) => [p.x + side.x * x, p.y + y, p.z + side.z * x] };
}
function sweptBar(batch, frames, offset, level, width, height, color, finish) {
  const vertices = [],
    indices = [];
  for (let i = 0; i < frames.length; i++) {
    const y = typeof level === 'function' ? level(i / (frames.length - 1)) : level;
    for (const [dx, dy] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1]
    ]) {
      vertices.push(...frames[i].point(offset + (dx * width) / 2, y + (dy * height) / 2));
    }
    if (i === 0) continue;
    for (let k = 0; k < 4; k++) {
      const a = (i - 1) * 4 + k,
        b = (i - 1) * 4 + ((k + 1) % 4);
      indices.push(a, a + 4, b, b, a + 4, b + 4);
    }
  }
  batch.piece(surface(vertices, indices), [0, 0, 0], [1, 1, 1], color, finish);
}
export function layRails(batch, curve, bridge = false) {
  const len = curve.getLength();
  const count = Math.max(2, Math.ceil(len / 0.54));
  const frames = Array.from({ length: count + 1 }, (_, i) => frame(curve, i / count));
  if (!bridge) sweptBar(batch, frames, 0, -0.218, 1.11, 0.15, 0x8c8476, 'matte');
  for (const s of [-1, 1]) {
    sweptBar(batch, frames, s * 0.36, -0.005, 0.08, 0.092, paint.steel, 'metal');
    if (bridge) {
      sweptBar(batch, frames, s * 0.63, -0.2, 0.13, 0.27, paint.iron, 'metal');
      sweptBar(batch, frames, s * 0.86, 0.52, 0.046, 0.054, paint.brass, 'metal');
      sweptBar(batch, frames, s * 0.86, 0.28, 0.027, 0.032, paint.iron, 'metal');
    }
  }
  for (let i = 0; i < count; i++) {
    const f = frame(curve, (i + 0.5) / count);
    const rotation = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(f.tangent, new THREE.Vector3(), up)
    );
    batch.box(
      ...f.point(0, -0.1),
      bridge ? 1.68 : 1.03,
      0.11,
      0.16,
      i % 4 === 1 ? 0x926b4b : paint.wood,
      'matte',
      rotation
    );
  }
  return frames;
}
export function buildViaduct(plan, haloMaterial) {
  const batch = new Miniature(),
    { start, end, span } = plan;
  const len = span.getLength();
  const archDrop = Math.min(2.9, len * 0.18);
  const courses = Math.ceil((archDrop + 0.34) / 0.37);
  for (const gate of [start, end]) {
    layRails(batch, gate.exit);
    layRails(batch, gate.entry);
    const f = frame(gate.exit, 1);
    const rot = [0, Math.atan2(f.tangent.x, f.tangent.z), 0];
    for (let j = 0; j < courses; j++)
      batch.box(
        ...f.point(0, -0.32 - j * 0.37),
        2.05 - 0.30 * j / courses,
        0.34,
        1.28 + 0.14 * j / courses,
        j === 0 ? paint.stone : paint.shadow,
        'matte',
        rot
      );
    // The masonry fans beneath both branches, tying the bridgehead into the island rim.
    for (const fork of [gate.entry, gate.exit]) {
      const fs = Array.from({ length: 12 }, (_, i) => frame(fork, i / 11));
      sweptBar(batch, fs, 0, -0.32, 1.15, 0.32, paint.shadow, 'matte');
    }
  }
  const fs = layRails(batch, span, true);
  const panels = Math.max(4, Math.ceil(len / 1.85));
  const depth = (t) => -0.42 - archDrop * Math.pow(2 * t - 1, 2);
  const glows = [];
  for (const s of [-1, 1]) {
    sweptBar(batch, fs, s * 0.66, depth, 0.13, 0.19, 0x485d60, 'metal');
    for (let i = 0; i <= panels; i++) {
      const t = i / panels,
        f = frame(span, t);
      batch.rod(f.point(s * 0.86, -0.17), f.point(s * 0.86, 0.54), 0.032, paint.iron, 'metal');
      batch.rod(f.point(s * 0.66, -0.22), f.point(s * 0.66, depth(t)), 0.047, paint.iron, 'metal');
      if (i < panels) {
        const n = frame(span, (i + 1) / panels);
        batch.rod(f.point(s * 0.66, depth(t)), n.point(s * 0.66, -0.21), 0.035, paint.copper, 'metal');
        batch.rod(f.point(s * 0.66, -0.21), n.point(s * 0.66, depth((i + 1) / panels)), 0.034, paint.iron, 'metal');
      }
      if ((i === 1 && s === 1) || (i === panels - 1 && s === -1) || (i % 6 === 3 && len > 15 && s === 1)) {
        lantern(batch, ...f.point(s * 0.89, -0.12), 0.93);
        glows.push(...f.point(s * 0.89, 0.88));
      }
    }
  }
  const group = batch.build();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(glows, 3));
  group.add(new THREE.Points(g, haloMaterial));
  return group;
}
