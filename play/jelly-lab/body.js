// Jelly Lab's six-by-six-by-six spring cage, with a fixed integration rate.
// Each contact is a patch in rest space, so repeated grabs follow the same skin.
class SoftBody {
  constructor() {
    this.n = 6;
    this.count = 216;
    this.rest = new Float64Array(648);
    this.p = new Float64Array(648);
    this.v = new Float64Array(648);
    this.f = new Float64Array(648);
    this.edges = [];
    this.hold = null;
    this.clock = 0;
    this.accumulator = 0;
    for (let z = 0; z < 6; z++) for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
      const a = this.index(x, y, z);
      this.rest.set([x * 0.4 - 1, y * 0.4 - 1, z * 0.4 - 1], a);
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy, zz = z + dz;
        if (xx < 0 || xx > 5 || yy < 0 || yy > 5 || zz < 0 || zz > 5) continue;
        const b = this.index(xx, yy, zz);
        if (b <= a) continue;
        this.edges.push({ a, b, length: 0.4 * Math.hypot(dx, dy, dz), diagonal: Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1 });
      }
    }
    this.reset();
  }
  index(x, y, z) {
    return (x + 6 * y + 36 * z) * 3;
  }
  reset() {
    this.p.set(this.rest);
    this.v.fill(0);
    this.hold = null;
    this.accumulator = 0;
    this.clock = 0;
  }
  impulse(point, direction, radius, strength) {
    for (let i = 0; i < this.p.length; i += 3) {
      const d = (this.rest[i] - point[0]) ** 2 + (this.rest[i + 1] - point[1]) ** 2 + (this.rest[i + 2] - point[2]) ** 2;
      const w = Math.exp(-d / (radius * radius));
      for (let k = 0; k < 3; k++) this.v[i + k] += direction[k] * strength * w;
    }
  }
  advance(dt, c) {
    this.accumulator += Math.min(dt, .22);
    while (this.accumulator+1e-10 >= 1 / 180) {
      this.step(1 / 180, c);
      this.accumulator -= 1 / 180;
    }
  }
  step(dt, c) {
    this.clock += dt;
    const { p, v, f, rest } = this;
    f.fill(0);
    for (const e of this.edges) {
      const dx = p[e.b] - p[e.a], dy = p[e.b + 1] - p[e.a + 1], dz = p[e.b + 2] - p[e.a + 2], len = Math.max(1e-4, Math.hypot(dx, dy, dz));
      const k = 1.18 * c.stiffness * (e.diagonal ? c.coupling : 0.9);
      const force = k * (len - e.length) / len;
      f[e.a] += dx * force;
      f[e.a + 1] += dy * force;
      f[e.a + 2] += dz * force;
      f[e.b] -= dx * force;
      f[e.b + 1] -= dy * force;
      f[e.b + 2] -= dz * force;
    }
    for (let i = 0; i < p.length; i += 3) {
      const base = rest[i + 1] < -0.9 ? 10 : 1;
      const anchor = (4+2.6*c.memory) * base;
      for (let k = 0; k < 3; k++) f[i + k] += (rest[i + k] - p[i + k]) * anchor;
      f[i + 1] -= c.gravity;
      f[i] += c.idle * Math.sin(this.clock * 2 + rest[i + 1] * 2 + rest[i + 2]) * 4;
      for (const h of this.hold||[]) {
        if(h.squash!==undefined) {
          const t=h.squash, w=(rest[i+1]+1)*.5;
          const stretch=.48*t*(1-.3*w);
          f[i]+=((rest[i]*(1+stretch)-p[i])*c.grab-v[i]*12)*.72;
          f[i+2]+=((rest[i+2]*(1+stretch)-p[i+2])*c.grab-v[i+2]*12)*.72;
          f[i+1]+=((rest[i+1]-1.24*t*w-p[i+1])*c.grab-v[i+1]*12);
          continue;
        }
        const d = (rest[i] - h.point[0]) ** 2 + (rest[i + 1] - h.point[1]) ** 2 + (rest[i + 2] - h.point[2]) ** 2, w = Math.exp(-d / (h.radius * h.radius));
        for (let k = 0; k < 3; k++) f[i + k] += ((rest[i + k] + h.offset[k] - p[i + k]) * (c.grab*3.3) - v[i + k] * (2.9*Math.sqrt(c.grab))) * w;
      }
      for (let k = 0; k < 3; k++) {
        v[i + k] = (v[i + k] + f[i + k] * dt) * Math.exp(-(1.3+c.damping) * dt);
        v[i + k] = Math.max(-12, Math.min(12, v[i + k]));
        p[i + k] += v[i + k] * dt;
        if (Math.abs(p[i + k] - rest[i + k]) > 2) {
          p[i + k] = rest[i + k] + Math.sign(p[i + k] - rest[i + k]) * 2;
          v[i + k] *= -0.15;
        }
      }
      if (p[i + 1] < -1) {
        p[i + 1] = -1;
        v[i + 1] = Math.abs(v[i + 1]) * 0.15;
      }
    }
  }
  // Cubic B-spline displacement field: continuous slope and curvature across cell boundaries.
  weights(vertices) {
    const stride = 64, ids = new Uint16Array(vertices.length / 3 * stride), weights = new Float32Array(ids.length);
    const basis = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
    for (let v = 0; v < vertices.length / 3; v++) {
      const coords = [0, 1, 2].map((k) => (vertices[v * 3 + k] + 1) * 2.5), base = coords.map(Math.floor), w = coords.map((x, i) => basis(x - base[i]));
      let j = 0;
      for (let z = 0; z < 4; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        ids[v * stride + j] = this.index(Math.max(0, Math.min(5, base[0] + x - 1)), Math.max(0, Math.min(5, base[1] + y - 1)), Math.max(0, Math.min(5, base[2] + z - 1)));
        weights[v * stride + j] = w[0][x] * w[1][y] * w[2][z];
        j++;
      }
    }
    return { ids, weights, stride };
  }
  deform(rest, out, binding) {
    for (let i = 0; i < rest.length / 3; i++) {
      let dx = 0, dy = 0, dz = 0;
      for (let j = 0; j < binding.stride; j++) {
        const q = i * binding.stride + j, a = binding.ids[q], w = binding.weights[q];
        dx += (this.p[a] - this.rest[a]) * w;
        dy += (this.p[a + 1] - this.rest[a + 1]) * w;
        dz += (this.p[a + 2] - this.rest[a + 2]) * w;
      }
      out[i * 3] = rest[i * 3] + dx;
      out[i * 3 + 1] = rest[i * 3 + 1] + dy;
      out[i * 3 + 2] = rest[i * 3 + 2] + dz;
    }
  }
}
export {
  SoftBody
};
