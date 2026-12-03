import * as THREE from 'three';
import { HEX_RADIUS, getNeighbors } from './hex.js';
import { createCanalWaterMaterial } from './shaders.js';
import { Draft, createCraftMaterial, lantern, lerp, TAU } from './craft.js';
import { landscape } from './landscape.js';
import { house, bridge } from './architecture.js';
import { garden, lotus, sampan } from './waterfront.js';

const wet = (cell) => cell.type === 'water' || cell.type === 'lotus';
const yawOf = (c) => (c.variant * Math.PI) / 3;

export class IslandBuilder {
  constructor(scene, grid) {
    this.grid = grid;
    this.islandRoot = new THREE.Group();
    scene.add(this.islandRoot);
    this.tileGroups = new Map();
    this.pickMeshes = [];
    this.craft = createCraftMaterial();
    this.snow = this.craft.clone();
    this.snow.visible = false;
    this.waterMat = createCanalWaterMaterial();
    this.land = landscape(this.islandRoot, this.craft, this.snow, this.waterMat);
    this.contextDirty = true;
    this.shadowDirty = true;
    this.rippleIndex = 0;
    this.navigation = [];
    this.garland = null;

    const d = new Draft();
    sampan(d);
    this.boatTemplate = d.mesh(this.craft);
    this.boatTemplate.userData.shared = true;
    this._buildPickGrid();

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    this.shoreCtx = canvas.getContext('2d');
    const shore = new THREE.CanvasTexture(canvas);
    shore.flipY = false;
    shore.generateMipmaps = false;
    shore.minFilter = THREE.LinearFilter;
    this.waterMat.uniforms.uShore.value = shore;
  }

  _buildPickGrid() {
    const geo = new THREE.CylinderGeometry(HEX_RADIUS, HEX_RADIUS, 0.17, 6);
    const mat = new THREE.MeshBasicMaterial({ visible: false });
    for (const cell of this.grid.values()) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cell.x, 0.03, cell.z);
      mesh.userData.hexKey = cell.key;
      this.islandRoot.add(mesh);
      this.pickMeshes.push(mesh);
    }
  }

  rebuildCell(cell, animatePop = true) {
    const existing = this.tileGroups.get(cell.key);
    if (existing) {
      this.islandRoot.remove(existing);
      existing.traverse((o) => {
        if (o.isMesh && !o.userData.shared) o.geometry.dispose();
      });
      this.tileGroups.delete(cell.key);
    }
    this.contextDirty = this.shadowDirty = true;
    if (cell.type === 'water') return;

    const g = new THREE.Group(),
      solid = new Draft(),
      caps = new Draft(),
      foliage = new Draft();
    if (cell.type === 'house') {
      g.rotation.y = yawOf(cell);
      const bank = getNeighbors(this.grid, cell).find((n) => wet(n.cell))?.cell;
      const angle = bank ? Math.atan2(bank.x - cell.x, bank.z - cell.z) - g.rotation.y : null;
      house(solid, caps, cell, angle);
    } else if (cell.type === 'bridge') {
      g.rotation.y = cell.bridgeAngle;
      bridge(solid, caps);
    } else if (cell.type === 'garden') {
      garden(solid, caps, foliage, cell);
    } else if (cell.type === 'lotus') {
      lotus(solid, cell);
      if (cell.variant !== 2) {
        const boat = this.boatTemplate.clone();
        boat.scale.setScalar(0.86);
        boat.rotation.y = cell.seed * TAU;
        g.userData.boat = boat;
        g.add(boat);
      }
    }
    for (const [draft, mat] of [
      [solid, this.craft],
      [caps, this.snow]
    ]) {
      const mesh = draft.mesh(mat);
      if (mesh) g.add(mesh);
    }
    const leaves = foliage.mesh(this.craft);
    if (leaves) {
      // Hang the fronds from the crown so their free ends sweep in the breeze.
      leaves.geometry.translate(0, -1.94, 0);
      leaves.position.y = 1.94;
      g.userData.fronds = leaves;
      g.add(leaves);
    }
    g.position.set(cell.x, 0, cell.z);
    g.userData.phase = cell.seed * TAU;
    if (animatePop) {
      g.scale.set(0.25, 0.05, 0.25);
      g.userData.age = 0;
    }
    this.islandRoot.add(g);
    this.tileGroups.set(cell.key, g);
  }

  rebuildAll(animatePop = false) {
    for (const cell of this.grid.values()) this.rebuildCell(cell, animatePop);
  }

  _paintShore() {
    const ctx = this.shoreCtx,
      scale = ctx.canvas.width / 32;
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    function stone(x, z, radius) {
      const u = (x + 16) * scale,
        v = (z + 16) * scale,
        r = radius * scale;
      const fade = ctx.createRadialGradient(u, v, 0.55 * r, u, v, r);
      fade.addColorStop(0, 'white');
      fade.addColorStop(0.48, 'rgba(255,255,255,.78)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(u - r, v - r, 2 * r, 2 * r);
    }
    for (const c of this.grid.values()) {
      if (c.type === 'garden' || c.type === 'house') stone(c.x, c.z, 1.94);
      if (c.type === 'bridge')
        for (const sign of [-1, 1]) {
          stone(
            c.x + sign * 1.27 * Math.sin(c.bridgeAngle),
            c.z + sign * 1.27 * Math.cos(c.bridgeAngle),
            0.91
          );
        }
    }
    this.waterMat.uniforms.uShore.value.needsUpdate = true;
  }

  _stringLanterns() {
    if (this.garland) {
      this.islandRoot.remove(this.garland);
      this.garland.geometry.dispose();
    }
    const d = new Draft();
    const anchor = (c, nx, nz, tx, tz) => {
      // Choose an actual corner of the first roof on the exposed canal side.
      const pagoda = c.level >= 3,
        sides = pagoda ? 6 : 4,
        yaw = yawOf(c);
      let best = null,
        bestScore = -Infinity;
      for (let i = 0; i < sides; i++) {
        const lx = pagoda ? 1.44 * Math.sin((i * TAU) / 6) : [1.09, 1.09, -1.09, -1.09][i];
        const lz = pagoda ? 1.44 * Math.cos((i * TAU) / 6) : [0.87, -0.87, -0.87, 0.87][i];
        const x = lx * Math.cos(yaw) + lz * Math.sin(yaw),
          z = lz * Math.cos(yaw) - lx * Math.sin(yaw);
        const score = x * (nx + 0.1 * tx) + z * (nz + 0.1 * tz);
        if (score > bestScore) {
          bestScore = score;
          best = [c.x + x, pagoda ? 1.73 : 1.67, c.z + z];
        }
      }
      return best;
    };
    for (const c of this.grid.values()) {
      if (c.type !== 'house') continue;
      const neighbors = getNeighbors(this.grid, c);
      for (const { cell: n } of neighbors) {
        if (n.type !== 'house' || n.key <= c.key) continue;
        const span = Math.hypot(n.x - c.x, n.z - c.z),
          tx = (n.x - c.x) / span,
          tz = (n.z - c.z) / span;
        const bank = neighbors.find(
          ({ cell: w }) => wet(w) && Math.hypot(w.x - n.x, w.z - n.z) < span + 0.02
        );
        if (!bank) continue;
        const side = Math.sign((bank.cell.x - c.x) * tz - (bank.cell.z - c.z) * tx);
        const nx = side * tz,
          nz = -side * tx;
        const a = anchor(c, nx, nz, tx, tz),
          b = anchor(n, nx, nz, -tx, -tz);
        const width = Math.hypot(b[0] - a[0], b[2] - a[2]);
        if (width < 0.61) continue;
        const point = (t) => [
          lerp(a[0], b[0], t) + 0.12 * nx * Math.sin(Math.PI * t),
          lerp(a[1], b[1], t) - Math.min(0.29, width * 0.13) * Math.sin(Math.PI * t),
          lerp(a[2], b[2], t) + 0.12 * nz * Math.sin(Math.PI * t)
        ];
        d.path(
          'wood',
          Array.from({ length: 10 }, (_, i) => point(i / 9)),
          0.014
        );
        const count = width > 1.45 ? 3 : 2;
        for (let j = 1; j <= count; j++) lantern(d, ...point(j / (count + 1)), 0.67);
      }
    }
    this.garland = d.mesh(this.craft);
    if (this.garland) this.islandRoot.add(this.garland);
  }

  _routeBoats() {
    // Each oval stays inside two adjacent open hexes. Keep unaffected voyages
    // alive across edits; only find a new pool when their water gets built on.
    const active = this.tileGroups.size > 0;
    this.navigation = this.navigation.filter((route) => {
      if (active && route.a.type === 'water' && route.b.type === 'water') return true;
      this.islandRoot.remove(route.boat);
      return false;
    });
    if (!active || this.navigation.length === 2) return;
    const pairs = [];
    for (const a of this.grid.values()) {
      if (a.type !== 'water') continue;
      for (const { cell: b } of getNeighbors(this.grid, a)) {
        if (b.type !== 'water' || b.key <= a.key) continue;
        const x = (a.x + b.x) / 2,
          z = (a.z + b.z) / 2;
        pairs.push({ a, b, x, z, score: Math.abs(Math.hypot(x, z) - 6.6) - 0.34 * z + 0.4 * a.seed });
      }
    }
    pairs.sort((a, b) => a.score - b.score);
    for (const route of pairs) {
      if (this.navigation.some((n) => Math.hypot(route.x - n.x, route.z - n.z) < 5.3)) continue;
      route.boat = this.boatTemplate.clone();
      route.phase = route.a.seed * TAU;
      route.angle = Math.atan2(route.b.x - route.a.x, route.b.z - route.a.z);
      this.islandRoot.add(route.boat);
      this.navigation.push(route);
      if (this.navigation.length === 2) break;
    }
  }

  triggerWaterRipple(x, z) {
    const rings = this.waterMat.uniforms.uRipples.value;
    rings[this.rippleIndex].set(x, z, 0);
    this.rippleIndex = (this.rippleIndex + 1) % rings.length;
  }

  applyMoodMaterials(mood, winter) {
    this.snow.visible = winter;
    this.craft.emissiveIntensity = mood.windowGlow;
    const water = this.waterMat.uniforms;
    water.uShallowCol.value.setHex(mood.waterShallow);
    water.uDeepCol.value.setHex(mood.waterDeep);
    water.uSunColor.value.setHex(mood.sunColor);
    water.uRainIntensity.value = mood.rainIntensity;
    this.land.sheets.material.uniforms.uTint.value.setHex(mood.waterfallTint);
    this.land.clouds.material.uniforms.uCloud.value.setHex(mood.cloudColor);
    this.land.clouds.material.uniforms.uFoam.value.setHex(mood.waterfallTint);
    this.land.peaks.material.color.setHex(mood.skyMid).lerp(new THREE.Color(mood.hemiSky), 0.42);
    this.shadowDirty = true;
  }

  update(dt, time) {
    if (this.contextDirty) {
      this._paintShore();
      this._stringLanterns();
      this._routeBoats();
      this.contextDirty = false;
    }
    this.waterMat.uniforms.uTime.value = time;
    for (const r of this.waterMat.uniforms.uRipples.value) r.z = Math.min(9, r.z + dt);
    this.land.sheets.material.uniforms.uTime.value = time;
    this.land.clouds.material.uniforms.uTime.value = time;
    for (const g of this.tileGroups.values()) {
      const state = g.userData;
      if (state.age !== undefined) {
        state.age += dt;
        const t = Math.min(1, state.age / 0.36),
          ease = 1 + 1.85 * (t - 1) ** 3 + 0.85 * (t - 1) ** 2;
        g.scale.set(
          0.25 + 0.75 * Math.min(1, ease),
          Math.max(0.05, ease),
          0.25 + 0.75 * Math.min(1, ease)
        );
        if (t === 1) {
          delete state.age;
          this.shadowDirty = true;
        }
      }
      if (state.fronds) state.fronds.rotation.z = 0.033 * Math.sin(time * 1.12 + state.phase);
      if (state.boat) {
        state.boat.position.y = 0.017 * Math.sin(time * 1.4 + state.phase);
        state.boat.rotation.z = 0.031 * Math.sin(time * 1.06 + state.phase);
      }
    }
    for (const r of this.navigation) {
      const t = time * 0.145 + r.phase,
        s = Math.sin(t),
        c = Math.cos(t),
        nx = Math.sin(r.angle),
        nz = Math.cos(r.angle);
      r.boat.position.set(
        r.x + nx * 1.17 * c + nz * 0.37 * s,
        0.018 * Math.sin(time + r.phase),
        r.z + nz * 1.17 * c - nx * 0.37 * s
      );
      // The lantern marks the bow (-Z in hull space).
      r.boat.rotation.y = Math.atan2(nx * 1.17 * s - nz * 0.37 * c, nz * 1.17 * s + nx * 0.37 * c);
      r.boat.rotation.z = 0.035 * Math.sin(time * 1.2 + r.phase);
    }
  }
}
