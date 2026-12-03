import * as THREE from 'three';
import { disposeModel } from './miniature.js';
import { planBridge, buildViaduct, stationArc } from './trackwork.js';
import { locomotive, carriage, Exhaust } from './rolling-stock.js';

const stationAngle = Math.PI / 2;
const spacing = 2.32;
const look = new THREE.Vector3(),
  forward = new THREE.Vector3(),
  funnel = new THREE.Vector3();

function signalHalos() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'),
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,240,163,.82)');
  g.addColorStop(0.18, 'rgba(255,208,125,.42)');
  g.addColorStop(0.51, 'rgba(255,182,87,.12)');
  g.addColorStop(1, 'rgba(255,167,75,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(canvas),
    size: 0.76,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

function pose(object, segment, distance) {
  const u = THREE.MathUtils.clamp(distance / Math.max(0.00001, segment.length), 0, 1);
  segment.curve.getPointAt(u, object.position);
  segment.curve.getTangentAt(u, forward);
  object.lookAt(look.copy(object.position).add(forward));
}

export class SkyRailway {
  constructor(scene, archipelago) {
    this.scene = scene;
    this.archipelago = archipelago;
    this.tracks = new Map();
    this.plans = new Map();
    this.trains = [];
    this.halos = signalHalos();
    this.exhaust = new Exhaust(scene);
    this.previewLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        color: 0x62f4d8,
        dashSize: 0.72,
        gapSize: 0.36,
        transparent: true,
        opacity: 0.92
      })
    );
    this.previewLine.visible = false;
    scene.add(this.previewLine);
  }
  trackKey(a, b) {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  }
  _plan(a, b) {
    const key = this.trackKey(a, b);
    if (!this.plans.has(key))
      this.plans.set(
        key,
        planBridge(
          this.archipelago.getIsland(Math.min(a, b)),
          this.archipelago.getIsland(Math.max(a, b)),
          this.archipelago.islands
        )
      );
    return this.plans.get(key);
  }
  showPreview(a, b) {
    if (a === null || b === null || a === b) {
      this.previewLine.visible = false;
      return;
    }
    const key = this.trackKey(a, b),
      signature = a + '>' + b;
    if (this.previewLine.userData.signature !== signature) {
      const plan = this._plan(a, b),
        curve = a < b ? plan.forward : plan.backward;
      this.previewLine.geometry.dispose();
      this.previewLine.geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(72));
      this.previewLine.computeLineDistances();
      this.previewLine.userData.signature = signature;
    }
    this.previewLine.position.y = 0.09;
    this.previewLine.material.color.setHex(this.tracks.has(key) ? 0xff7b66 : 0x62f4d8);
    this.previewLine.visible = true;
  }
  addTrack(a, b) {
    const key = this.trackKey(a, b);
    if (a === b || this.tracks.has(key)) return false;
    const plan = this._plan(a, b),
      group = buildViaduct(plan, this.halos);
    this.scene.add(group);
    this.tracks.set(key, {
      key,
      a: Math.min(a, b),
      b: Math.max(a, b),
      plan,
      group,
      curve: plan.forward,
      length: plan.forward.getLength()
    });
    return true;
  }
  removeTrack(a, b) {
    const key = this.trackKey(a, b),
      old = this.tracks.get(key);
    if (!old) return false;
    disposeModel(old.group);
    this.tracks.delete(key);
    const remaining = this.tracks.values().next().value;
    for (let i = this.trains.length - 1; i >= 0; i--) {
      const train = this.trains[i];
      if (train.trackKey !== key && !train.history.some((s) => s.key === key)) continue;
      if (remaining) this._start(train, remaining, 0.52);
      else {
        train.loco.userData.beam.material.dispose();
        disposeModel(train.loco);
        train.cars.forEach(disposeModel);
        this.trains.splice(i, 1);
      }
    }
    return true;
  }
  getConnectedIslandCount() {
    const connected = new Set();
    for (const tr of this.tracks.values()) {
      connected.add(tr.a);
      connected.add(tr.b);
    }
    return connected.size;
  }
  _start(train, tr, fraction) {
    train.trackKey = tr.key;
    train.dir = 1;
    train.history = [];
    train.dwellTimer = 0;
    train.segment = { curve: tr.plan.forward, length: tr.length, kind: 'bridge', key: tr.key };
    train.distance = Math.min(tr.length, Math.max(2 * spacing + 0.18, tr.length * fraction));
    this._placeTrain(train);
  }
  dispatchTrain() {
    const i = this.trains.length;
    if (!this.tracks.size || i >= 5) return false;
    const track = [...this.tracks.values()][i % this.tracks.size];
    const train = {
      id: i,
      speed: 4.6 + (i % 3) * 0.45,
      loco: locomotive(i),
      cars: [carriage(i, false), carriage(i + 1, true)],
      angle: 0,
      steamTimer: 0,
      sparkTimer: 0.22,
      headPos: new THREE.Vector3(),
      headForward: new THREE.Vector3(0, 0, 1)
    };
    this.scene.add(train.loco, ...train.cars);
    this.trains.push(train);
    this._start(train, track, 0.15 + ((i * 0.17) % 0.6));
    return true;
  }
  _nextTrack(current, id) {
    const others = [...this.tracks.values()].filter((tr) => tr !== current && (tr.a === id || tr.b === id));
    return others.length ? others[Math.floor(Math.random() * others.length)] : current;
  }
  _enter(train, kind, curve) {
    train.history.unshift(train.segment);
    train.segment = { kind, curve, length: curve.getLength(), key: train.trackKey };
    train.distance = 0;
  }
  _advance(train, onArrival) {
    const current = this.tracks.get(train.trackKey),
      atB = train.dir > 0;
    if (train.segment.kind === 'departure') {
      this._enter(train, 'bridge', atB ? current.plan.forward : current.plan.backward);
      return;
    }
    const id = atB ? current.b : current.a,
      island = this.archipelago.getIsland(id);
    if (train.segment.kind === 'bridge') {
      const gate = atB ? current.plan.end : current.plan.start;
      this._enter(train, 'arrival', stationArc(island, gate.entryAngle, stationAngle));
      return;
    }
    const next = this._nextTrack(current, id);
    train.trackKey = next.key;
    train.dir = next.a === id ? 1 : -1;
    const gate = train.dir > 0 ? next.plan.start : next.plan.end;
    this._enter(train, 'departure', stationArc(island, stationAngle, gate.exitAngle));
    // Smooth continuous station pass-through (gentle glide instead of jarring dead freeze!)
    train.stationGlide = 1.0;
    if (onArrival) onArrival(id, train);
  }
  _placeTrain(train) {
    pose(train.loco, train.segment, train.distance);
    train.headPos.copy(train.loco.position);
    train.headForward.copy(forward);
    // Retain only paths still under a coach. Removing a bridge behind the train
    // should never relocate it after the tail has cleared that bridge.
    let available = train.distance;
    let used = 0;
    while (available < spacing * train.cars.length + 1.04 && used < train.history.length) {
      available += train.history[used++].length;
    }
    train.history.length = used;
    for (let i = 0; i < train.cars.length; i++) {
      let d = train.distance - (i + 1) * spacing,
        segment = train.segment;
      for (const past of train.history) {
        if (d >= 0) break;
        segment = past;
        d += past.length;
      }
      pose(train.cars[i], segment, Math.max(0, d));
    }
    train.loco.userData.turnWheels(train.angle);
  }
  setWindowGlow(intensity) {
    this.halos.opacity = Math.min(0.92, 0.34 + intensity * 0.26);
  }
  setMood(key) {
    this.exhaust.setMood(key);
  }
  update(dt, onArrival) {
    this.exhaust.update(dt);
    for (const train of this.trains) {
      // Gentle speed modulation when gliding past a station canopy (zero freeze/stutter!)
      if (train.stationGlide > 0) {
        train.stationGlide = Math.max(0, train.stationGlide - dt * 1.15);
      }
      const speedScale = 1.0 - 0.35 * Math.sin(Math.min(1, train.stationGlide || 0) * Math.PI);
      let left = train.speed * speedScale * dt;
      let guard = 0;
      while (left > 1e-6 && guard++ < 8) {
        const remaining = Math.max(0, train.segment.length - train.distance);
        const advance = Math.min(left, remaining);
        train.distance += advance;
        left -= advance;
        train.angle += advance / 0.25;
        if (train.distance >= train.segment.length - 1e-5) this._advance(train, onArrival);
      }
      this._placeTrain(train);
      train.steamTimer -= dt;
      train.sparkTimer -= dt;
      if (train.steamTimer <= 0) {
        train.loco.localToWorld(funnel.set(0, 1.69, 0.71));
        this.exhaust.emit(funnel);
        if (this.exhaust.sparks && train.sparkTimer <= 0) {
          this.exhaust.emit(funnel, true);
          train.sparkTimer = 0.27 + Math.random() * 0.38;
        }
        train.steamTimer = 0.105 + Math.random() * 0.042;
      }
    }
  }
}
