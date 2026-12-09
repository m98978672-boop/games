// ===== first-person cab view: a 2D winter-road projection drawn through the truck's windshield =====
// The simulation remains the same side-on 2D physics; this renderer gives the player a forward-facing cab view.
function cabRoadBend(x, seed) {
  return Math.sin(x * 0.0031 + seed * 0.00071) * 1.05 + Math.sin(x * 0.0083 + seed * 0.0019) * 0.34 + noise1(x / 190, seed + 91) * 0.22;
}
function cabSurfaceColor(P, surface) {
  if (surface === S_ICE) return css(mixc(P.ice, P.snowShade, 0.24));
  if (surface === S_GRAVEL) return css(mixc(P.soil, P.snowShade, 0.46));
  if (surface === S_ROCK) return css(mixc(P.soilDeep, P.farShade, 0.48));
  if (surface === S_WOOD) return css(mixc(hex('#806447'), P.soil, 0.28));
  if (surface === S_SLABS) return css(mixc(P.near, P.far, 0.36));
  if (surface === S_RUTS) return css(mixc(P.snowShade, P.farShade, 0.14));
  if (surface === S_DEEP) return css(mixc(P.snowShade, P.nearSnow, 0.45));
  return css(mixc(P.snowShade, P.nearSnow, 0.52));
}
function cabPine(ctx, x, y, h, seed, P, outline) {
  if (h < 2 || x < -h || x > ctx.canvas.width + h) return;
  const w = h * (0.34 + hashf(seed, 4) * 0.12), trunk = Math.max(1, h * 0.045);
  ctx.fillStyle = css(P.trunk); ctx.fillRect(x - trunk / 2, y - h * 0.15, trunk, h * 0.2);
  for (let i = 0; i < 4; i++) {
    const top = y - h * (0.27 + i * 0.17), half = w * (0.67 - i * 0.12), base = top + h * 0.28;
    ctx.beginPath(); ctx.moveTo(x, top - h * 0.15); ctx.lineTo(x - half, base); ctx.lineTo(x + half, base); ctx.closePath();
    ctx.fillStyle = i % 2 ? css(P.midTree) : css(P.nearTree); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - half * 0.72, base - h * 0.035); ctx.lineTo(x, top + h * 0.03); ctx.lineTo(x + half * 0.66, base - h * 0.045);
    ctx.strokeStyle = css(P.nearSnow, 0.82); ctx.lineWidth = Math.max(1, h * 0.026); ctx.lineCap = 'round'; ctx.stroke();
    if (outline) { ctx.beginPath(); ctx.moveTo(x - half, base); ctx.lineTo(x, top - h * 0.15); ctx.lineTo(x + half, base); ctx.strokeStyle = css(P.outline, 0.28); ctx.lineWidth = Math.max(0.7, h * 0.009); ctx.stroke(); }
  }
}
function cabDrawRidge(ctx, W, H, horizon, xWorld, seed, base, amp, col, phase) {
  ctx.beginPath(); ctx.moveTo(0, H);
  const points = [];
  for (let i = 0; i <= 64; i++) {
    const x = i / 64 * W, u = x / W * 7.5 + xWorld * 0.002 + phase;
    const y = horizon + base + noise1(u, seed) * amp + Math.sin(u * 1.7 + phase) * amp * 0.18;
    points.push([x, y]); ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  // snow caps catch light on the far ridges
  if (amp > H * 0.035) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const p = points[i]; if (!i) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i], cap = H * (0.012 + 0.01 * hashf(i, seed + 7)); ctx.lineTo(p[0], p[1] + cap * 1.8);
    }
    ctx.closePath(); ctx.fillStyle = 'rgba(230,238,242,.32)'; ctx.fill();
  }
}
function cabDrawTrees(ctx, samples, trX, dir, seed, P, W, H) {
  const start = Math.floor((trX + dir * 16) / 34), end = Math.floor((trX + dir * 920) / 34);
  const lo = Math.min(start, end), hi = Math.max(start, end);
  for (let n = lo; n <= hi; n++) {
    const wx = (n + 0.5) * 34, d = (wx - trX) * dir;
    if (d < 14 || d > 920) continue;
    const p = clamp(1 - Math.sqrt(d / 940), 0.015, 0.93), q = samples[Math.round(p * (samples.length - 1))];
    for (const side of [-1, 1]) {
      const r = hashf(n, seed + side * 17), gapM = 1.4 + r * 2.7;
      const tx = q.cx + side * (q.hw + q.hw * gapM / 4.3), th = H * (0.018 + p * 0.20) * (0.72 + hashf(n, seed + side * 31) * 0.72);
      cabPine(ctx, tx, q.y + H * 0.004, th, n + side * 11, P, p > 0.24);
    }
  }
}
function cabRoadSamples(course, tr, W, H, dir, seed, steer) {
  const N = 44, horizon = H * 0.385, near = H * 0.91, x0 = tr.x, h0 = course.hAt(x0), samples = [];
  const path0 = cabRoadBend(x0, seed);
  for (let i = 0; i <= N; i++) {
    const p = i / N, dist = 2 + Math.pow(1 - p, 2.15) * 860, wx = x0 + dir * dist;
    const bend = cabRoadBend(wx, seed) - path0;
    const grade = clamp(course.hAt(wx) - h0, -16, 16);
    const hw = W * (0.012 + 0.455 * Math.pow(p, 1.72));
    const cx = W * 0.5 + bend * W * 0.055 * (0.16 + p * 0.84) - steer * W * 0.014 * p;
    const y = horizon + (near - horizon) * p - grade * H * 0.010 * Math.pow(1 - p, 0.72);
    samples.push({ p, dist, wx, cx, y, hw, surf: course.surfAt(wx) });
  }
  return { samples, horizon, near };
}
function cabRibbon(ctx, samples, lateral, col, alpha, widthK) {
  const a = [], b = [];
  for (const q of samples) {
    const x = q.cx + q.hw * lateral, w = Math.max(0.8, q.hw * widthK);
    a.push([x - w / 2, q.y]); b.push([x + w / 2, q.y]);
  }
  ctx.beginPath();
  for (let i = 0; i < a.length; i++) i ? ctx.lineTo(a[i][0], a[i][1]) : ctx.moveTo(a[i][0], a[i][1]);
  for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(b[i][0], b[i][1]);
  ctx.closePath(); ctx.fillStyle = css(col, alpha); ctx.fill();
}
function cabDrawRoad(ctx, samples, P, W, H, tr, t, strain, dir) {
  const first = samples[0], last = samples[samples.length - 1];
  // soft shoulders frame the narrower road at the horizon
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const q = samples[i], edge = q.hw + W * (0.012 + q.p * 0.043), x = q.cx + side * edge;
      i ? ctx.lineTo(x, q.y) : ctx.moveTo(x, q.y);
    }
    for (let i = samples.length - 1; i >= 0; i--) {
      const q = samples[i], x = q.cx + side * q.hw; ctx.lineTo(x, q.y);
    }
    ctx.closePath(); ctx.fillStyle = css(P.nearSnow, 0.95); ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const q = samples[i], x = q.cx + side * (q.hw + W * (0.009 + q.p * 0.027));
      i ? ctx.lineTo(x, q.y) : ctx.moveTo(x, q.y);
    }
    ctx.strokeStyle = css(P.snowShade, 0.45); ctx.lineWidth = Math.max(1, W * 0.004); ctx.stroke();
  }
  // the surface can change from packed snow to ice, timber, gravel or frozen ruts along one road
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i], b = samples[i + 1];
    ctx.beginPath(); ctx.moveTo(a.cx - a.hw, a.y); ctx.lineTo(b.cx - b.hw, b.y); ctx.lineTo(b.cx + b.hw, b.y); ctx.lineTo(a.cx + a.hw, a.y); ctx.closePath();
    ctx.fillStyle = cabSurfaceColor(P, b.surf); ctx.fill();
  }
  // parallel wheel grooves fade into the distance; spinning tires darken and churn the packed snow
  const groove = clamp(0.22 + strain * 0.30, 0.16, 0.58);
  cabRibbon(ctx, samples, -0.34, P.soilDeep, groove, 0.047);
  cabRibbon(ctx, samples, 0.34, P.soilDeep, groove, 0.047);
  cabRibbon(ctx, samples, -0.25, P.nearSnow, 0.20, 0.016);
  cabRibbon(ctx, samples, 0.25, P.nearSnow, 0.20, 0.016);
  // world-anchored ruts slide toward the bonnet as the truck advances, so the road has a clear sense of motion
  const phase = ((tr.x * dir % 28) + 28) % 28;
  for (let d = 13 + 28 - phase; d < 860; d += 28) {
    const p = clamp(1 - Math.pow(Math.max(0, d - 2) / 860, 1 / 2.15), 0, 1), q = samples[Math.round(p * (samples.length - 1))];
    ctx.beginPath(); ctx.moveTo(q.cx - q.hw * 0.20, q.y); ctx.lineTo(q.cx + q.hw * 0.20, q.y);
    ctx.strokeStyle = css(q.surf === S_ICE ? P.ice : P.nearSnow, 0.12 + p * 0.12); ctx.lineWidth = Math.max(1, W * (0.001 + p * 0.0025)); ctx.stroke();
  }
  ctx.strokeStyle = css(P.farShade, 0.22); ctx.lineWidth = Math.max(1, W * 0.0018);
  ctx.beginPath();
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    ctx.moveTo(a.cx - a.hw, a.y); ctx.lineTo(b.cx - b.hw, b.y);
    ctx.moveTo(a.cx + a.hw, a.y); ctx.lineTo(b.cx + b.hw, b.y);
  }
  ctx.stroke();
  if (tr.lights || P.dark > 0.16) {
    const glow = ctx.createLinearGradient(0, first.y, 0, last.y);
    glow.addColorStop(0, css(hex('#ffe5ad'), tr.lights ? 0.015 : 0));
    glow.addColorStop(0.38, css(hex('#ffe5ad'), tr.lights ? 0.075 : P.dark * 0.035));
    glow.addColorStop(1, css(hex('#ffe5ad'), tr.lights ? 0.19 : P.dark * 0.07));
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) { const q = samples[i]; i ? ctx.lineTo(q.cx - q.hw, q.y) : ctx.moveTo(q.cx - q.hw, q.y); }
    for (let i = samples.length - 1; i >= 0; i--) { const q = samples[i]; ctx.lineTo(q.cx + q.hw, q.y); }
    ctx.closePath(); ctx.fillStyle = glow; ctx.fill(); ctx.restore();
  }
  if (strain > 0.2) {
    // soft snow plumes kick up at the windscreen's lower corners when the tires dig instead of pulling
    const a = 0.08 + strain * 0.16, yy = H * 0.77;
    for (const side of [-1, 1]) {
      const x = W * (0.5 + side * (0.25 + strain * 0.06)), r = W * (0.045 + strain * 0.035);
      const puff = ctx.createRadialGradient(x, yy, 0, x, yy, r); puff.addColorStop(0, css(P.nearSnow, a)); puff.addColorStop(1, css(P.nearSnow, 0));
      ctx.fillStyle = puff; ctx.beginPath(); ctx.ellipse(x, yy, r, r * 0.52, 0, 0, TAU); ctx.fill();
    }
  }
  return { horizon: first.y, near: last.y };
}
function cabDrawBurst(ctx, burst, dt, W, H) {
  for (let i = burst.length - 1; i >= 0; i--) {
    const p = burst[i]; p.t += dt;
    if (p.t >= p.life) { burst.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += H * 0.22 * dt; p.vx *= Math.exp(-dt * 0.42);
    const f = 1 - p.t / p.life;
    ctx.globalAlpha = f * p.a; ctx.fillStyle = p.ice ? '#d7f3fa' : '#f8fbfc';
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.t * p.spin); ctx.fillRect(-p.s * 0.5, -p.s * 0.24, p.s, p.s * 0.48); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function cabDrawWipers(ctx, R, P, t, snowLoad) {
  const W = R.W, H = R.H, wet = clamp((P.w.part || 0) + (P.w.sleet ? 0.35 : 0), 0, 1);
  const rate = wet > 0.12 ? 1.18 + wet * 0.7 : 0.34, swing = Math.sin(t * rate);
  if (snowLoad > 0.03) {
    ctx.save(); ctx.globalAlpha = 0.08 + snowLoad * 0.12;
    ctx.strokeStyle = '#d8edf4'; ctx.lineWidth = H * 0.045;
    for (const side of [-1, 1]) {
      const x = W * (0.36 + side * 0.22), y = H * 0.815, r = H * 0.20;
      ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 1.18, Math.PI * 1.83); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.save(); ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = W * (side < 0 ? 0.34 : 0.66), y = H * 0.815, len = W * 0.21;
    const angle = (side < 0 ? -0.55 : Math.PI + 0.55) + swing * 0.43 * (side < 0 ? 1 : -1);
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(24,25,25,.78)'; ctx.lineWidth = Math.max(2, H * 0.010); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.78, -H * 0.07); ctx.stroke();
    ctx.strokeStyle = 'rgba(13,15,16,.9)'; ctx.lineWidth = Math.max(2.5, H * 0.014); ctx.beginPath(); ctx.moveTo(len * 0.70, -H * 0.062); ctx.lineTo(len, -H * 0.095); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,231,235,.40)'; ctx.lineWidth = Math.max(1, H * 0.0025); ctx.beginPath(); ctx.moveTo(len * 0.72, -H * 0.067); ctx.lineTo(len * 0.98, -H * 0.10); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
function cabDrawFrame(ctx, R, P, t, tr, snowLoad, strain) {
  const W = R.W, H = R.H;
  ctx.save();
  // low-contrast glass tint, frosted margins and the steel roof frame
  const glass = ctx.createLinearGradient(0, 0, 0, H * 0.84);
  glass.addColorStop(0, 'rgba(28,34,39,.19)'); glass.addColorStop(0.52, 'rgba(27,34,38,.025)'); glass.addColorStop(1, 'rgba(22,26,28,.12)');
  ctx.fillStyle = glass; ctx.fillRect(0, 0, W, H * 0.84);
  const frost = clamp(snowLoad * 0.38 + strain * 0.12, 0, 0.48);
  if (frost > 0.01) {
    let g = ctx.createLinearGradient(0, 0, W * 0.11, 0); g.addColorStop(0, css(P.nearSnow, frost)); g.addColorStop(1, css(P.nearSnow, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W * 0.12, H * 0.84);
    g = ctx.createLinearGradient(W, 0, W * 0.89, 0); g.addColorStop(0, css(P.nearSnow, frost)); g.addColorStop(1, css(P.nearSnow, 0));
    ctx.fillStyle = g; ctx.fillRect(W * 0.88, 0, W * 0.12, H * 0.84);
    g = ctx.createLinearGradient(0, H * 0.84, 0, H * 0.75); g.addColorStop(0, css(P.nearSnow, frost * 0.78)); g.addColorStop(1, css(P.nearSnow, 0));
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.72, W, H * 0.12);
  }
  // A-pillars and the padded header make the road read as a view from inside a vehicle.
  const metal = ctx.createLinearGradient(0, 0, W * 0.055, 0); metal.addColorStop(0, '#17191a'); metal.addColorStop(0.54, '#4c4b45'); metal.addColorStop(1, '#242321');
  ctx.fillStyle = metal; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.055, 0); ctx.lineTo(W * 0.088, H * 0.82); ctx.lineTo(0, H * 0.855); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.fillStyle = metal; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.055, 0); ctx.lineTo(W * 0.088, H * 0.82); ctx.lineTo(0, H * 0.855); ctx.closePath(); ctx.fill(); ctx.restore();
  const roof = ctx.createLinearGradient(0, 0, 0, H * 0.055); roof.addColorStop(0, '#191a19'); roof.addColorStop(0.7, '#393934'); roof.addColorStop(1, 'rgba(29,30,29,.72)');
  ctx.fillStyle = roof; ctx.fillRect(0, 0, W, H * 0.052);
  ctx.strokeStyle = 'rgba(214,204,183,.32)'; ctx.lineWidth = Math.max(1, H * 0.003); ctx.beginPath(); ctx.moveTo(W * 0.056, 0); ctx.lineTo(W * 0.089, H * 0.82); ctx.moveTo(W * 0.944, 0); ctx.lineTo(W * 0.911, H * 0.82); ctx.stroke();
  // a small rear-view mirror silhouette at the top of the windscreen
  ctx.fillStyle = '#222321'; ctx.beginPath(); ctx.moveTo(W * 0.455, H * 0.044); ctx.lineTo(W * 0.545, H * 0.044); ctx.lineTo(W * 0.535, H * 0.083); ctx.quadraticCurveTo(W * 0.5, H * 0.097, W * 0.465, H * 0.083); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(186,207,214,.32)'; ctx.fillRect(W * 0.472, H * 0.052, W * 0.056, H * 0.018);
  cabDrawWipers(ctx, R, P, t, snowLoad);
  // sculpted dashboard and the snow-dusted edge of the bonnet
  const dashY = H * 0.835, dash = ctx.createLinearGradient(0, dashY, 0, H); dash.addColorStop(0, '#45443e'); dash.addColorStop(0.09, '#292a28'); dash.addColorStop(1, '#151717');
  ctx.beginPath(); ctx.moveTo(0, H * 0.82); ctx.quadraticCurveTo(W * 0.23, H * 0.78, W * 0.48, H * 0.815); ctx.quadraticCurveTo(W * 0.74, H * 0.85, W, H * 0.81); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fillStyle = dash; ctx.fill();
  ctx.strokeStyle = 'rgba(200,195,178,.34)'; ctx.lineWidth = Math.max(1, H * 0.003); ctx.beginPath(); ctx.moveTo(0, H * 0.824); ctx.quadraticCurveTo(W * 0.23, H * 0.782, W * 0.48, H * 0.818); ctx.quadraticCurveTo(W * 0.74, H * 0.852, W, H * 0.814); ctx.stroke();
  // bonnet ridge, frosty lip, and vents sit behind the interactive-looking instrument HUD
  ctx.fillStyle = css(P.nearSnow, 0.72 + snowLoad * 0.2); ctx.beginPath(); ctx.moveTo(W * 0.19, H * 0.875); ctx.quadraticCurveTo(W * 0.5, H * 0.844, W * 0.81, H * 0.875); ctx.lineTo(W * 0.91, H); ctx.lineTo(W * 0.09, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#242624';
  for (let i = 0; i < 9; i++) { const x = W * (0.27 + i * 0.057); ctx.fillRect(x, H * 0.872, W * 0.026, H * 0.006); }
  ctx.fillStyle = '#343431'; ctx.fillRect(W * 0.11, H * 0.902, W * 0.11, H * 0.015); ctx.fillRect(W * 0.78, H * 0.902, W * 0.11, H * 0.015);
  if (tr.crashed || tr.hitT > 0.03) {
    const k = tr.crashed ? 1 : clamp(tr.hitT / 0.9, 0, 1), cx = W * (0.48 + Math.sin(t * 7) * 0.012), cy = H * 0.48;
    ctx.save(); ctx.globalAlpha = k * 0.62; ctx.strokeStyle = '#eaf5f6'; ctx.lineWidth = Math.max(1, H * 0.0025);
    for (let i = 0; i < 9; i++) {
      const a = i * TAU / 9 + 0.12 * Math.sin(i * 2.1), r = H * (0.08 + 0.08 * hashf(i, 77));
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55);
      ctx.lineTo(cx + Math.cos(a + 0.16) * r * 0.68, cy + Math.sin(a + 0.16) * r * 0.68); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
Renderer.prototype.frameCab = function (G, dt, t) {
  const ctx = this.ctx, W = this.W, H = this.H, sim = G.sim, tr = sim && sim.truck;
  if (!tr || !sim.course) return;
  dt = clamp(dt || 0, 0, 0.05);
  const P = G.pal, course = sim.course, x = tr.x, seed = (course.seed | 0) || 1;
  const fwd = tr.chassis.getWorldVector(V2(1, 0)), dir = fwd.x < 0 ? -1 : 1;
  const speed = Math.abs(tr.vF);
  let wheelSpin = 0, largestBump = 0;
  for (const w of tr.wheels) { wheelSpin = Math.max(wheelSpin, Math.abs(w.vt - tr.vF)); largestBump = Math.max(largestBump, Math.abs(w.bump || 0)); }
  const spin = clamp((wheelSpin - 1.6) / 5.5, 0, 1) * (1 - clamp(speed / 8, 0, 1));
  const sink = tr.clearance > 0 ? clamp((tr.sinkAvg / tr.clearance - 0.24) / 1.1, 0, 1) : 0;
  const timer = tr.stuckT > 0 ? clamp(tr.stuckT / 6.5, 0, 1) : 0;
  let targetStrain = clamp(sink * 0.76 + spin * 0.58 + timer * 0.64, 0, 1);
  if (this.cabWasStuck && speed < 2.2) targetStrain = Math.max(targetStrain, 0.54);
  const previousStrain = this.cabStrain || 0;
  this.cabStrain = lerp(previousStrain, targetStrain, 1 - Math.exp(-dt * 2.6));
  if (targetStrain > 0.52 && speed < 1.5) this.cabWasStuck = true;
  this.cabRelease = Math.max(0, (this.cabRelease || 0) - dt);
  if (this.cabWasStuck && speed > 2.2) {
    this.cabWasStuck = false; this.cabRelease = 1.25;
    this.cabSnowBurst = this.cabSnowBurst || [];
    for (let i = 0; i < 34; i++) {
      const r = Math.random(), side = Math.random() < 0.5 ? -1 : 1;
      this.cabSnowBurst.push({ x: W * (0.5 + side * (0.10 + r * 0.24)), y: H * (0.65 + Math.random() * 0.20),
        vx: side * W * (0.10 + Math.random() * 0.42), vy: -H * (0.12 + Math.random() * 0.34),
        s: Math.max(2, H * (0.004 + Math.random() * 0.014)), t: 0, life: 0.5 + Math.random() * 0.95,
        a: 0.48 + Math.random() * 0.46, rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 8, ice: Math.random() < 0.32 });
    }
  }
  if (this.cabSnowBurst && this.cabSnowBurst.length > 60) this.cabSnowBurst.splice(0, this.cabSnowBurst.length - 60);
  const weatherLoad = clamp((P.w.part || 0) * 0.82 + (P.w.sleet ? 0.20 : 0), 0, 1);
  this.cabSnow = lerp(this.cabSnow || 0, weatherLoad, 1 - Math.exp(-dt * (weatherLoad > 0.02 ? 0.16 : 0.045)));
  const curvature = (cabRoadBend(x + 16, seed) - cabRoadBend(x - 16, seed)) / 32;
  const steerTarget = clamp(-curvature * 174 + clamp(tr.chassis.getAngle(), -0.6, 0.6) * 0.14 + Math.sin(t * 5.2) * spin * 0.16, -0.72, 0.72);
  this.cabWheelAngle = lerp(this.cabWheelAngle || 0, steerTarget, 1 - Math.exp(-dt * 3.6));
  if (this.steerWheelEl === undefined) this.steerWheelEl = document.getElementById('steerWheel');
  if (this.steerWheelEl) this.steerWheelEl.style.setProperty('--wheel-turn', (this.cabWheelAngle * 57.2958).toFixed(1) + 'deg');
  const bump = clamp(largestBump / 180000, 0, 1), jolt = tr.hitT > 0 ? clamp(tr.hitT / 0.8, 0, 1) : tr.joltT > 0 ? 0.7 : 0;
  const shake = clamp(bump * 0.48 + this.cabStrain * 0.32 + jolt * 0.55, 0, 1);
  const shakeX = Math.sin(t * (15 + shake * 27)) * W * 0.0026 * shake;
  const shakeY = (Math.sin(t * (20 + shake * 33)) + Math.sin(t * 8.7)) * H * 0.0045 * shake;
  const roll = clamp(this.cabWheelAngle * 0.026 + tr.chassis.getAngle() * 0.035, -0.035, 0.035);
  this.palVer = G.palVer; this.course = course; this.camX = x; this.camY = course.hAt(x); this.camDy = tr.chassis.getAngle() * 18;
  this.truckSX = W * 0.5; this.ppm = Math.max(0.65, H / 340); this.wind = sim.env.wind || 0;
  this.camDir = dir; this.secrets = G.data.secrets;
  this.snow = css(P.snow); this.ol = css(P.outline);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H);
  const pivotY = H * 0.44;
  ctx.save(); ctx.translate(W * 0.5 + shakeX, pivotY + shakeY); ctx.rotate(roll); ctx.translate(-W * 0.5, -pivotY);
  this.bg.drawSky(ctx, this, P, t);
  const horizon = H * 0.385;
  const land = ctx.createLinearGradient(0, horizon, 0, H);
  land.addColorStop(0, css(P.far)); land.addColorStop(0.36, css(P.midSnow)); land.addColorStop(1, css(P.nearSnow));
  ctx.fillStyle = land; ctx.fillRect(0, horizon, W, H - horizon);
  cabDrawRidge(ctx, W, H, horizon, x, seed + 301, H * 0.005, H * 0.065, css(P.far), 0.2);
  cabDrawRidge(ctx, W, H, horizon, x, seed + 707, H * 0.038, H * 0.080, css(P.ridge), 1.7);
  cabDrawRidge(ctx, W, H, horizon, x, seed + 917, H * 0.078, H * 0.045, css(P.mid), 3.4);
  const road = cabRoadSamples(course, tr, W, H, dir, seed, this.cabWheelAngle), samples = road.samples;
  const field = ctx.createLinearGradient(0, samples[0].y, 0, H);
  field.addColorStop(0, css(P.farSnow)); field.addColorStop(0.36, css(P.nearSnow)); field.addColorStop(1, css(P.snow));
  ctx.fillStyle = field; ctx.fillRect(0, samples[0].y, W, H - samples[0].y);
  // distant tree line, then a nearer corridor of spruce that slides past the windshield
  for (let i = 0; i < 74; i++) {
    const tx = i / 73 * W, baseY = horizon + H * (0.095 + hashf(i, seed + 120) * 0.065);
    const th = H * (0.028 + hashf(i, seed + 133) * 0.072);
    cabPine(ctx, tx, baseY, th, i + seed, P, false);
  }
  cabDrawTrees(ctx, samples, x, dir, seed + 81, P, W, H);
  const roadEdge = cabDrawRoad(ctx, samples, P, W, H, tr, t, this.cabStrain, dir);
  // forward snowflakes and sleet move with the road, not with the cockpit
  ctx.restore();
  this.wr.drawWeather(ctx, this, P, sim.env, dt, t, (G.camVx || 0) * this.ppm);
  if (this.cabSnowBurst && this.cabSnowBurst.length) cabDrawBurst(ctx, this.cabSnowBurst, dt, W, H);
  // windscreen edge frost and moving wipers sit in front of the weather
  cabDrawFrame(ctx, this, P, t, tr, this.cabSnow, this.cabStrain);
  if (this.cabRelease > 0) {
    const a = this.cabRelease / 1.25, grad = ctx.createRadialGradient(W * 0.5, H * 0.72, 0, W * 0.5, H * 0.72, W * 0.46);
    grad.addColorStop(0, css(P.nearSnow, a * 0.18)); grad.addColorStop(1, css(P.nearSnow, 0));
    ctx.fillStyle = grad; ctx.fillRect(0, H * 0.38, W, H * 0.54);
  }
  if (this.cabStrain > 0.48) {
    const blink = 0.55 + 0.45 * Math.sin(t * 8), a = (this.cabStrain - 0.35) * 0.34 * blink;
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.53, H * 0.12, W * 0.5, H * 0.53, W * 0.70);
    vg.addColorStop(0, 'rgba(176,94,40,0)'); vg.addColorStop(1, 'rgba(220,139,57,' + a.toFixed(3) + ')');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  if (this.cabWasStuck || this.cabStrain > 0.72) {
    ctx.fillStyle = 'rgba(255,208,112,' + ((0.25 + 0.18 * Math.sin(t * 9)) * this.cabStrain).toFixed(3) + ')';
    ctx.font = '700 ' + Math.max(12, H * 0.035) + 'px "Barlow Condensed",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this.cabWasStuck ? 'STUCK  ·  AWD / DIFF / LOWER TIRES' : 'WHEELSPIN  ·  FIND GRIP', W * 0.5, H * 0.20);
  }
};
