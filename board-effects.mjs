const clamp = t => Math.max(0, Math.min(1, t));
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const tau = Math.PI * 2;

// Both endpoints are projected from the actual pieces each frame, including during a camera orbit.
export function drawStrike(ctx, from, to, unit, weapon, progress, reduced = false) {
  const flight = clamp(progress / .43);
  const hit = clamp((progress - .43) / .57);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const reach = Math.hypot(to.x - from.x, to.y - from.y) / unit;
  ctx.save();
  ctx.translate(from.x, from.y);
  ctx.rotate(angle);
  ctx.scale(unit, unit);
  if (!reduced && flight < 1) {
    const u = smooth((flight - .16) / .84);
    const tip = reach * u;
    ctx.translate(tip, weapon === 'bow' ? -.22 * Math.sin(u * Math.PI) : 0);
    ctx.globalAlpha = smooth(flight / .18);
    const tail = Math.min(.95, tip + .12);
    ctx.shadowColor = '#ff822e';
    ctx.shadowBlur = unit * .09;
    ctx.fillStyle = '#fff1ad';
    ctx.beginPath();
    if (weapon === 'sword') {
      ctx.moveTo(.23, -.36);
      ctx.quadraticCurveTo(.12, .34, -tail, .38);
      ctx.quadraticCurveTo(-.06, .06, .23, -.36);
    } else {
      ctx.moveTo(.18, 0); ctx.lineTo(-.14, -.08); ctx.lineTo(-.09, -.025);
      ctx.lineTo(-tail, -.015); ctx.lineTo(-tail, .025); ctx.lineTo(-.09, .025);
      ctx.lineTo(-.14, .08);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (progress < .43 || hit >= 1) return;

  ctx.save();
  ctx.translate(to.x, to.y); ctx.scale(unit, unit);
  const spread = 1 - (1 - hit) ** 3;
  ctx.globalAlpha = reduced ? .65 : (1 - hit) ** .8;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.12);
  glow.addColorStop(0, '#fff8cbea'); glow.addColorStop(.22, '#ffc359aa');
  glow.addColorStop(.54, '#fa62294a'); glow.addColorStop(1, '#e7461600');
  ctx.fillStyle = glow; ctx.fillRect(-1.12, -1.12, 2.24, 2.24);
  ctx.strokeStyle = '#fff1bb'; ctx.lineWidth = .036 * (1 - hit) + .012;
  ctx.beginPath(); ctx.arc(0, 0, .19 + .80 * spread, 0, tau); ctx.stroke();
  // Tapered shards start at the impact and fly along distinct, repeatable trajectories.
  for (let i = 0; i < 16; i++) {
    const theta = i * tau / 16 + .13 * Math.sin(i * 9);
    const r = .18 + spread * (.55 + .68 * (.5 + .5 * Math.sin(i * 17)));
    const length = (.26 + .15 * Math.cos(i * 8)) * (1 - hit);
    ctx.save(); ctx.rotate(theta);
    ctx.fillStyle = i % 3 ? '#ffdf86' : '#ff9746';
    ctx.beginPath(); ctx.moveTo(r + length, 0); ctx.lineTo(r, -.031);
    ctx.lineTo(Math.max(0, r - length), 0); ctx.lineTo(r, .031); ctx.fill();
    ctx.restore();
  }
  ctx.rotate(-.59);
  ctx.scale(1 - .8 * hit, 1 - .8 * hit);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const theta = i * Math.PI / 4, r = i % 2 ? .09 : i % 4 ? .42 : .78;
    const x = r * Math.cos(theta), y = r * Math.sin(theta);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fillStyle = '#fffbe8'; ctx.fill(); ctx.restore();
}

export const victoryDuration = 2150;
export function drawVictory(ctx, w, h, elapsed, reduced = false) {
  if (elapsed < 0 || !w || !h) return;
  const t = reduced ? 1600 : elapsed;
  const reveal = smooth((t - 100) / 560), opening = smooth(t / 520);
  const unit = Math.min(w, h);
  const r = unit * .27;
  ctx.save();
  ctx.translate(w / 2, h * .45);
  const shade = ctx.createRadialGradient(0, 0, r * .3, 0, 0, r * 2.15);
  shade.addColorStop(0, 'rgba(9,19,32,.82)'); shade.addColorStop(.49, 'rgba(12,23,37,.66)');
  shade.addColorStop(1, 'rgba(12,23,37,0)');
  ctx.globalAlpha = opening; ctx.fillStyle = shade;
  ctx.fillRect(-2.2 * r, -2.2 * r, 4.4 * r, 4.4 * r);
  ctx.strokeStyle = '#f2d698';
  for (const [radius, sign] of [[r, 1], [r * 1.045, -1]]) {
    ctx.lineWidth = Math.max(1.4, unit * .0022);
    const sweep = Math.PI * smooth(t / 790);
    for (let i = 0; i < 2; i++) {
      const start = i * Math.PI + sign * .42;
      ctx.beginPath(); ctx.arc(0, 0, radius, start, start + sweep); ctx.stroke();
    }
  }
  for (let i = 0; i < 4; i++) {
    ctx.save(); ctx.rotate(i * Math.PI / 2);
    ctx.translate(0, -r * 1.023); ctx.fillStyle = '#ffe7ae';
    ctx.beginPath(); ctx.moveTo(0, -r * .065); ctx.lineTo(r * .025, 0);
    ctx.lineTo(0, r * .065); ctx.lineTo(-r * .025, 0); ctx.fill(); ctx.restore();
  }
  if (!reduced) {
    const drift = clamp(t / 1900);
    for (let i = 0; i < 30; i++) {
      const a = i * 2.39996, d = r * (.94 + drift * (.25 + .57 * (i % 7) / 6));
      ctx.globalAlpha = opening * (1 - drift) * (.4 + .6 * Math.abs(Math.sin(i + t / 330)));
      ctx.fillStyle = '#fff0b0';
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, unit * (.0012 + .0014 * (i % 3)), 0, tau); ctx.fill();
    }
  }
  ctx.globalAlpha = reveal;
  ctx.scale(1 + .14 * (1 - reveal), 1 + .14 * (1 - reveal));
  ctx.strokeStyle = '#ebc789';
  ctx.lineWidth = Math.max(1.2, unit * .0022);
  for (const sign of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sign * r * .09, -r * .43);
    ctx.lineTo(sign * r * .27, -r * .43); ctx.lineTo(sign * r * .54, -r * .49); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sign * r * .05, r * .39); ctx.lineTo(sign * r * .37, r * .39); ctx.stroke();
  }
  ctx.fillStyle = '#ffe7aa'; ctx.beginPath(); ctx.moveTo(0, -r * .57);
  ctx.lineTo(r * .067, -r * .45); ctx.lineTo(0, -r * .36); ctx.lineTo(-r * .067, -r * .45); ctx.fill();
  ctx.font = 'bold ' + Math.round(unit * .161) + 'px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const gold = ctx.createLinearGradient(0, -r * .31, 0, r * .30);
  gold.addColorStop(0, '#fff9e2'); gold.addColorStop(.44, '#ffe5a4');
  gold.addColorStop(.54, '#e0b469'); gold.addColorStop(1, '#f6d594');
  ctx.shadowColor = '#162031'; ctx.shadowBlur = unit * .012;
  ctx.strokeStyle = '#78572e'; ctx.lineWidth = unit * .003;
  ctx.strokeText('WIN', 0, r * .035); ctx.fillStyle = gold; ctx.fillText('WIN', 0, r * .035);
  ctx.restore();
}

export function playVictory(host) {
  const canvas = document.createElement('canvas');
  canvas.className = 'victory-overlay'; canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now();
  return new Promise(resolve => {
    function frame(now) {
      if (!canvas.isConnected || now - start >= (reduced ? 650 : victoryDuration)) {
        const finished = canvas.isConnected;
        canvas.remove(); resolve(finished); return;
      }
      const ratio = Math.min(devicePixelRatio, 2);
      const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.clearRect(0, 0, w, h);
      drawVictory(ctx, w, h, now - start, reduced);
      requestAnimationFrame(frame);
    }
    frame(start);
  });
}
