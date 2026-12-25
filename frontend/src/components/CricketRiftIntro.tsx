import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../app/ThemeContext';

const TOTAL_MS = 2200;
const RELEASE_MS = 350;
const BOUNCE_MS = 800;
const IMPACT_MS = 1100;
const FLASH_END_MS = 1172; // < 80ms white flash
const SHAKE_END_MS = 1230;
const CRACK_SPREAD_END_MS = 1220;
const SHATTER_START_MS = 1200;
const FADE_START_MS = 1900;

// 3D World Constants (meters, batter's eye camera at x=0, y=CAM_Y, z=0 looking toward +z)
const PITCH_LENGTH = 20.12;
const PITCH_HALF_W = 1.525; // 3.05m wide strip
const CREASE_DIST = 1.22; // popping crease in front of stumps
const STUMP_HEIGHT = 0.71;
const STUMP_HALF_SPAN = 0.114; // 22.86cm wide total
const CAM_Y = 1.58; // batter's eye level
const RELEASE_Z = 19.3;
const BOUNCE_Z = 6.7; // ~two-thirds down the pitch from the batter's POV (13.4m from bowler)
const IMPACT_Z = 0.56;

interface Vec2 {
  x: number;
  y: number;
}

interface Shard {
  localVerts: Vec2[];
  cx: number;
  cy: number;
  vx: number;
  vy: number;
  gravity: number;
  rotSpeed: number;
  tiltPhase: number;
  tintAlpha: number;
  glintAngle: number;
  ring: number;
  releaseDelayMs: number;
  bevelSign: number;
}

interface CrackSegment {
  a: Vec2;
  b: Vec2;
  distNorm: number;
  kind: 'radial' | 'ring';
}

interface DustPuff {
  x: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  r: number;
  life: number;
}

interface LeatherSpeck {
  nx: number;
  ny: number;
  r: number;
  a: number;
}

interface ShatterMesh {
  shards: Shard[];
  cracks: CrackSegment[];
}

interface Projection {
  cx: number;
  horizonY: number;
  focalPx: number;
  ballK: number; // screenRadius = ballK / z
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const LEATHER_SPECKS: readonly LeatherSpeck[] = (() => {
  const rng = makeRng(20261221);
  const out: LeatherSpeck[] = [];
  for (let i = 0; i < 28; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 0.88;
    out.push({
      nx: Math.cos(ang) * rad,
      ny: Math.sin(ang) * rad,
      r: 0.015 + rng() * 0.025,
      a: 0.05 + rng() * 0.08,
    });
  }
  return out;
})();

const DUST_PUFFS: readonly DustPuff[] = (() => {
  const rng = makeRng(99173);
  const out: DustPuff[] = [];
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    const spd = 0.55 + rng() * 1.1;
    out.push({
      x: (rng() - 0.5) * 0.14,
      z: (rng() - 0.5) * 0.18,
      vx: Math.cos(ang) * spd,
      vz: Math.sin(ang) * spd * 0.7 - 0.25,
      vy: 0.45 + rng() * 0.75,
      r: 0.06 + rng() * 0.09,
      life: 0.28 + rng() * 0.24,
    });
  }
  return out;
})();

function makeProjection(vw: number, vh: number): Projection {
  const minDim = Math.min(vw, vh);
  const cx = vw * 0.5;
  const horizonY = vh * 0.36;
  // Wide realistic batter-eye FOV so pitch narrows sharply to the bowler's end
  const focalPx = vw < 640 ? vw * 0.92 : Math.min(vh * 1.12, vw * 0.78);
  // Ball screen radius strictly = ballK / z; at z=IMPACT_Z diameter ~= 60% of minDim
  const ballK = 0.3 * minDim * IMPACT_Z;
  return { cx, horizonY, focalPx, ballK };
}

function project(proj: Projection, x: number, y: number, z: number): Vec2 {
  const safeZ = Math.max(0.2, z);
  return {
    x: proj.cx + (x / safeZ) * proj.focalPx,
    y: proj.horizonY + ((CAM_Y - y) / safeZ) * proj.focalPx,
  };
}

function buildShatterMesh(vw: number, vh: number, ix: number, iy: number): ShatterMesh {
  const rng = makeRng(Math.round(vw * 7 + vh * 13) ^ 0x51a77e);
  const rayCount = 11;
  const ringFracs = [0.15, 0.33, 0.58, 1.1]; // 44 shards total (11 tris + 33 quads)
  const maxR = Math.hypot(Math.max(ix, vw - ix), Math.max(iy, vh - iy)) * 1.06;

  const baseAngles: number[] = [];
  let acc = rng() * Math.PI * 2;
  const rawSteps: number[] = [];
  let sumSteps = 0;
  for (let i = 0; i < rayCount; i++) {
    const step = 0.65 + rng() * 0.72;
    rawSteps.push(step);
    sumSteps += step;
  }
  for (let i = 0; i < rayCount; i++) {
    baseAngles.push(acc);
    acc += (rawSteps[i]! / sumSteps) * Math.PI * 2;
  }

  const grid: Vec2[][] = [];
  for (let r = 0; r < ringFracs.length; r++) {
    const row: Vec2[] = [];
    const baseR = ringFracs[r]! * maxR;
    for (let i = 0; i < rayCount; i++) {
      const angJitter = (rng() - 0.5) * (r === ringFracs.length - 1 ? 0.14 : 0.22);
      const radJitter = 1 + (rng() - 0.5) * (r === 0 ? 0.34 : r === ringFracs.length - 1 ? 0.16 : 0.28);
      const ang = baseAngles[i]! + angJitter;
      const rad = baseR * radJitter;
      row.push({ x: ix + Math.cos(ang) * rad, y: iy + Math.sin(ang) * rad });
    }
    grid.push(row);
  }

  const cracks: CrackSegment[] = [];
  const center: Vec2 = { x: ix, y: iy };

  for (let i = 0; i < rayCount; i++) {
    const p0 = grid[0]![i]!;
    cracks.push({
      a: center,
      b: p0,
      distNorm: Math.hypot(p0.x - ix, p0.y - iy) / maxR,
      kind: 'radial',
    });
    for (let r = 0; r < ringFracs.length - 1; r++) {
      const pa = grid[r]![i]!;
      const pb = grid[r + 1]![i]!;
      cracks.push({
        a: pa,
        b: pb,
        distNorm: Math.hypot(pb.x - ix, pb.y - iy) / maxR,
        kind: 'radial',
      });
    }
  }

  for (let r = 0; r < ringFracs.length - 1; r++) {
    for (let i = 0; i < rayCount; i++) {
      const pa = grid[r]![i]!;
      const pb = grid[r]![(i + 1) % rayCount]!;
      const midDist = Math.hypot((pa.x + pb.x) * 0.5 - ix, (pa.y + pb.y) * 0.5 - iy) / maxR;
      cracks.push({
        a: pa,
        b: pb,
        distNorm: Math.min(1, midDist + 0.05),
        kind: 'ring',
      });
    }
  }

  const shards: Shard[] = [];
  const pushShard = (pts: Vec2[], ring: number) => {
    let sx = 0;
    let sy = 0;
    for (const p of pts) {
      sx += p.x;
      sy += p.y;
    }
    const cx = sx / pts.length;
    const cy = sy / pts.length;
    const localVerts = pts.map((p) => ({ x: p.x - cx, y: p.y - cy }));

    const dx = cx - ix;
    const dy = cy - iy;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const speedBase =
      ring === 0 ? 190 + rng() * 145 : ring === 1 ? 135 + rng() * 130 : 80 + rng() * 105;

    shards.push({
      localVerts,
      cx,
      cy,
      vx: (dx / dist) * speedBase + (rng() - 0.5) * 90,
      vy: (dy / dist) * speedBase * 0.65 - (ring === 0 ? 115 : 55) + (rng() - 0.5) * 80,
      gravity: 1450 + rng() * 520,
      rotSpeed: (rng() < 0.5 ? -1 : 1) * (1.5 + rng() * 4.2) * (ring === 0 ? 1.2 : 0.9),
      tiltPhase: rng() * Math.PI * 2,
      tintAlpha: 0.1 + rng() * 0.1,
      glintAngle: rng() * Math.PI,
      ring,
      releaseDelayMs: ring * 24 + rng() * 30,
      bevelSign: rng() < 0.5 ? 1 : -1,
    });
  };

  for (let i = 0; i < rayCount; i++) {
    const next = (i + 1) % rayCount;
    pushShard([center, grid[0]![i]!, grid[0]![next]!], 0);
    for (let r = 0; r < ringFracs.length - 1; r++) {
      pushShard(
        [grid[r]![i]!, grid[r]![next]!, grid[r + 1]![next]!, grid[r + 1]![i]!],
        r + 1,
      );
    }
  }

  return { shards, cracks };
}

/** Draws the perspective pitch, creases, subtle stadium backdrop (~70% opacity), and bowler's stumps. */
function drawPitchScene(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
  proj: Projection,
  isLight: boolean,
): void {
  // Translucent stadium atmosphere (~70% max so live app UI shows cleanly through)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, vh);
  if (isLight) {
    bgGrad.addColorStop(0, 'rgba(15, 29, 34, 0.52)');
    bgGrad.addColorStop(0.36, 'rgba(16, 46, 36, 0.62)');
    bgGrad.addColorStop(1, 'rgba(10, 48, 32, 0.72)');
  } else {
    bgGrad.addColorStop(0, 'rgba(4, 10, 14, 0.58)');
    bgGrad.addColorStop(0.36, 'rgba(7, 28, 22, 0.66)');
    bgGrad.addColorStop(1, 'rgba(6, 36, 24, 0.72)');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, vw, vh);

  // Outfield turf plane below horizon
  const outfieldGrad = ctx.createLinearGradient(0, proj.horizonY, 0, vh);
  outfieldGrad.addColorStop(0, 'rgba(10, 74, 46, 0.55)');
  outfieldGrad.addColorStop(0.35, 'rgba(13, 92, 54, 0.62)');
  outfieldGrad.addColorStop(1, 'rgba(8, 60, 36, 0.70)');
  ctx.fillStyle = outfieldGrad;
  ctx.fillRect(0, proj.horizonY, vw, vh - proj.horizonY);

  // Subtle mowed outfield bands receding toward horizon
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const zNear = 2.0 + i * 3.8;
    const zFar = zNear + 1.9;
    const nl = project(proj, -18, 0, zNear);
    const nr = project(proj, 18, 0, zNear);
    const fr = project(proj, 18, 0, zFar);
    const fl = project(proj, -18, 0, zFar);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.beginPath();
    ctx.moveTo(nl.x, nl.y);
    ctx.lineTo(nr.x, nr.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.lineTo(fl.x, fl.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Perspective 22-yard cricket pitch strip (narrow far, wide near bottom)
  const zFar = PITCH_LENGTH + 3.2;
  const zNear = 0.85;
  const fl = project(proj, -PITCH_HALF_W, 0, zFar);
  const fr = project(proj, PITCH_HALF_W, 0, zFar);
  const nr = project(proj, PITCH_HALF_W, 0, zNear);
  const nl = project(proj, -PITCH_HALF_W, 0, zNear);

  const pitchGrad = ctx.createLinearGradient(0, fl.y, 0, vh);
  pitchGrad.addColorStop(0, 'rgba(196, 174, 134, 0.70)');
  pitchGrad.addColorStop(0.55, 'rgba(218, 196, 152, 0.72)');
  pitchGrad.addColorStop(1, 'rgba(182, 158, 118, 0.74)');

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(fl.x, fl.y);
  ctx.lineTo(fr.x, fr.y);
  ctx.lineTo(nr.x, nr.y);
  ctx.lineTo(nl.x, nl.y);
  ctx.closePath();
  ctx.fillStyle = pitchGrad;
  ctx.fill();

  // Subtle dark border outlining the pitch edges
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Good-length wear mark patch around bounce area
  const patchCenter = project(proj, 0.08, 0, BOUNCE_Z);
  const patchEdge = project(proj, 0.55, 0, BOUNCE_Z);
  const patchW = Math.abs(patchEdge.x - patchCenter.x);
  ctx.fillStyle = 'rgba(115, 92, 62, 0.22)';
  ctx.beginPath();
  ctx.ellipse(patchCenter.x, patchCenter.y, patchW, Math.max(4, patchW * 0.24), 0, 0, Math.PI * 2);
  ctx.fill();

  // White pitch creases
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.lineCap = 'round';

  // Far bowling crease (at stumps, z = 20.12m)
  const fbl = project(proj, -1.32, 0, PITCH_LENGTH);
  const fbr = project(proj, 1.32, 0, PITCH_LENGTH);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(fbl.x, fbl.y);
  ctx.lineTo(fbr.x, fbr.y);
  ctx.stroke();

  // Far popping crease (z = 20.12 - 1.22 = 18.90m)
  const fpl = project(proj, -1.82, 0, PITCH_LENGTH - CREASE_DIST);
  const fpr = project(proj, 1.82, 0, PITCH_LENGTH - CREASE_DIST);
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(fpl.x, fpl.y);
  ctx.lineTo(fpr.x, fpr.y);
  ctx.stroke();

  // Far return creases
  for (const side of [-1, 1]) {
    const ra = project(proj, side * 1.32, 0, PITCH_LENGTH + 1.22);
    const rb = project(proj, side * 1.32, 0, PITCH_LENGTH - CREASE_DIST);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ra.x, ra.y);
    ctx.lineTo(rb.x, rb.y);
    ctx.stroke();
  }

  // Near popping crease (batter's end)
  const npl = project(proj, -1.85, 0, 2.3);
  const npr = project(proj, 1.85, 0, 2.3);
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(npl.x, npl.y);
  ctx.lineTo(npr.x, npr.y);
  ctx.stroke();
  ctx.restore();

  // Subtle floodlight horizon haze
  const haze = ctx.createRadialGradient(proj.cx, proj.horizonY - vh * 0.08, 10, proj.cx, proj.horizonY, vw * 0.45);
  haze.addColorStop(0, 'rgba(236, 253, 245, 0.22)');
  haze.addColorStop(1, 'rgba(236, 253, 245, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, vw, proj.horizonY + 80);

  // 3 Stumps + bails at the bowler's end (z = 20.12m)
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 222, 179, 0.94)';
  ctx.lineCap = 'round';
  const stumpXs = [-STUMP_HALF_SPAN, 0, STUMP_HALF_SPAN];
  let topLeft = { x: 0, y: 0 };
  let topRight = { x: 0, y: 0 };
  for (let i = 0; i < stumpXs.length; i++) {
    const sx = stumpXs[i]!;
    const bot = project(proj, sx, 0, PITCH_LENGTH);
    const top = project(proj, sx, STUMP_HEIGHT, PITCH_LENGTH);
    if (i === 0) topLeft = top;
    if (i === 2) topRight = top;
    ctx.lineWidth = Math.max(2, (0.045 / PITCH_LENGTH) * proj.focalPx);
    ctx.beginPath();
    ctx.moveTo(bot.x, bot.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
  }
  // Bails across the top
  ctx.lineWidth = Math.max(1.5, (0.03 / PITCH_LENGTH) * proj.focalPx);
  ctx.beginPath();
  ctx.moveTo(topLeft.x, topLeft.y);
  ctx.lineTo(topRight.x, topRight.y);
  ctx.stroke();
  ctx.restore();
}

/** Draws the fast bowler's silhouette at the far end finishing the run-up and bringing the arm over. */
function drawBowlerSilhouette(
  ctx: CanvasRenderingContext2D,
  proj: Projection,
  tMs: number,
  isLight: boolean,
): { releaseX: number; releaseY: number; releaseZ: number } {
  // Approach from behind stumps (z=22.4m -> 19.3m) during 0-350ms, then gentle follow-through
  const approachP = clamp01(tMs / RELEASE_MS);
  const followP = clamp01((tMs - RELEASE_MS) / 480);

  const bx = 0.36; // right-arm over the wicket (to viewer's right of the stumps)
  const bz = 22.1 - approachP * 2.8 - followP * 1.1;
  const foot = project(proj, bx, 0, bz);
  const head = project(proj, bx, 1.84, bz);
  const scale = Math.max(14, foot.y - head.y);

  // Subtle lean forward during delivery stride
  const lean = approachP * 0.14 + followP * 0.18;
  const hipX = foot.x;
  const hipY = foot.y - scale * 0.46;
  const shoulderX = hipX + scale * (lean * 0.28);
  const shoulderY = hipY - scale * 0.31;

  // Striding legs
  const stride = Math.sin(approachP * Math.PI * 1.5) * 0.28 + followP * 0.18;
  const legFrontX = foot.x - scale * (0.06 + stride * 0.45);
  const legBackX = foot.x + scale * (0.1 + stride * 0.38);
  const legBackLift = followP > 0 ? scale * 0.08 * followP : 0;

  // Bowling arm swings cleanly over the top (from behind/down -> high 12 o'clock at release -> down in follow-through)
  const armAngle =
    tMs <= RELEASE_MS
      ? -Math.PI * 0.85 + Math.pow(approachP, 1.2) * Math.PI * 1.38 // comes up & over to ~12 o'clock
      : Math.PI * 0.53 + followP * Math.PI * 0.88; // pulls through across body
  const armLen = scale * 0.37;
  const handX = shoulderX + Math.cos(armAngle) * armLen * 0.65;
  const handY = shoulderY - Math.sin(armAngle) * armLen;

  // Front balance arm pulls down as bowling arm comes over
  const frontArmX = shoulderX - scale * (0.16 - approachP * 0.06);
  const frontArmY = shoulderY + scale * (0.02 + approachP * 0.22);

  // Fade bowler gently only after ball approaches close to camera
  const alpha = tMs < 950 ? 0.9 : Math.max(0.25, 0.9 - (tMs - 950) / 300);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.9)' : 'rgba(5, 10, 14, 0.95)';
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.9)' : 'rgba(5, 10, 14, 0.95)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Crisp subtle edge highlight behind silhouette so bowler separates against dark background
  if (!isLight) {
    ctx.shadowColor = 'rgba(209, 250, 229, 0.35)';
    ctx.shadowBlur = 4;
  }

  // Contact shadow under bowler
  ctx.beginPath();
  ctx.ellipse(foot.x, foot.y + 1, scale * 0.22, Math.max(2, scale * 0.04), 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();

  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(8, 15, 20, 0.96)';

  // Legs
  ctx.lineWidth = Math.max(2.2, scale * 0.095);
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(legFrontX, foot.y);
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(legBackX, foot.y - legBackLift);
  ctx.stroke();

  // Torso
  ctx.lineWidth = Math.max(3, scale * 0.14);
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();

  // Front arm
  ctx.lineWidth = Math.max(1.8, scale * 0.068);
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY + scale * 0.03);
  ctx.lineTo(frontArmX, frontArmY);
  ctx.stroke();

  // Bowling arm
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY + scale * 0.02);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(shoulderX, shoulderY - scale * 0.11, Math.max(2.4, scale * 0.088), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Convert hand position into world release coordinates
  return {
    releaseX: bx + ((handX - foot.x) / proj.focalPx) * bz,
    releaseY: Math.max(0.4, (proj.horizonY - handY) / proj.focalPx * bz + CAM_Y),
    releaseZ: bz,
  };
}

/** Realistic 3D-shaded red leather cricket ball with raised double stitched seam & spin. */
function drawCricketBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spinRad: number,
  scaleX: number,
  scaleY: number,
  alpha: number,
  isLight: boolean,
): void {
  if (r <= 0.6 || alpha <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  if (r > 10) {
    ctx.beginPath();
    ctx.arc(0, r * 0.08, r * 1.04, 0, Math.PI * 2);
    ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.24)' : 'rgba(0, 0, 0, 0.36)';
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  const bodyGrad = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.08, 0, 0, r * 1.05);
  bodyGrad.addColorStop(0, '#ff4d42');
  bodyGrad.addColorStop(0.24, '#d9261c');
  bodyGrad.addColorStop(0.58, '#8d110e');
  bodyGrad.addColorStop(0.86, '#480607');
  bodyGrad.addColorStop(1, '#1e0202');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Rotating seam & leather grain
  ctx.save();
  ctx.rotate(spinRad);

  if (r > 8) {
    ctx.fillStyle = '#000000';
    for (const sp of LEATHER_SPECKS) {
      ctx.globalAlpha = clamp01(alpha) * sp.a;
      ctx.beginPath();
      ctx.arc(sp.nx * r, sp.ny * r, Math.max(0.6, sp.r * r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = clamp01(alpha);
  }

  // Raised angled double seam with stitches
  ctx.rotate(-0.42);
  const seamRy = r * 0.24;

  ctx.beginPath();
  ctx.ellipse(0, r * 0.02, r * 1.02, seamRy, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(26, 2, 2, 0.72)';
  ctx.lineWidth = Math.max(1.2, r * 0.14);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.02, seamRy, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#b42318';
  ctx.lineWidth = Math.max(1, r * 0.075);
  ctx.stroke();

  const dash = Math.max(1.5, r * 0.085);
  const gap = Math.max(1.2, r * 0.068);
  ctx.setLineDash([dash, gap]);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.7, r * 0.032);

  ctx.beginPath();
  ctx.ellipse(0, -r * 0.035, r * 1.01, seamRy * 0.94, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, r * 0.035, r * 1.01, seamRy * 1.06, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.restore();

  // Soft specular highlight
  const specGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.38, r * 0.02, -r * 0.3, -r * 0.32, r * 0.48);
  specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
  specGrad.addColorStop(0.45, 'rgba(255, 232, 224, 0.14)');
  specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = specGrad;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  if (r > 14) {
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, Math.PI * 0.12, Math.PI * 0.62);
    ctx.strokeStyle = 'rgba(255, 214, 200, 0.28)';
    ctx.lineWidth = Math.max(1.2, r * 0.04);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Pure 3D world ball trajectory (x, y, z in meters):
 *  - 0..350ms: held in bowler's hand
 *  - 350..800ms: gravity flight from release down to pitch bounce (BOUNCE_Z)
 *  - 800..1100ms: sharp kick up off the pitch rushing straight at viewer's eyes (IMPACT_Z)
 *  - 1100ms+: rebounds down past bottom edge
 */
function computeBall3D(tMs: number): {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  spin: number;
  speedNorm: number;
} {
  const releaseX = 0.42;
  const releaseY = 2.08;
  const bounceX = 0.04;

  if (tMs <= RELEASE_MS) {
    return { x: releaseX, y: releaseY, z: RELEASE_Z, scaleX: 1, scaleY: 1, spin: 0, speedNorm: 0 };
  }

  if (tMs <= BOUNCE_MS) {
    const p = clamp01((tMs - RELEASE_MS) / (BOUNCE_MS - RELEASE_MS));
    // Constant forward pace in 3D distance -> natural 1/z slow-then-fast growth!
    const z = RELEASE_Z + (BOUNCE_Z - RELEASE_Z) * p;
    const x = releaseX + (bounceX - releaseX) * p;
    // Projectile gravity arc down to pitch surface (y = 0)
    const g = 9.8;
    const flightT = (BOUNCE_MS - RELEASE_MS) / 1000;
    const vy0 = (0 - releaseY + 0.5 * g * flightT * flightT) / flightT;
    const dt = (tMs - RELEASE_MS) / 1000;
    const y = Math.max(0, releaseY + vy0 * dt - 0.5 * g * dt * dt);

    // Slight squash right on pitch impact
    const squashP = clamp01((tMs - (BOUNCE_MS - 36)) / 36);
    const scaleX = 1 + squashP * 0.2;
    const scaleY = 1 - squashP * 0.22;
    return {
      x,
      y,
      z,
      scaleX,
      scaleY,
      spin: p * 3.8,
      speedNorm: 0.25 + p * 0.45,
    };
  }

  if (tMs <= IMPACT_MS) {
    const p = clamp01((tMs - BOUNCE_MS) / (IMPACT_MS - BOUNCE_MS));
    // Constant fast post-bounce pace toward the lens -> 1/z explodes violently at the end!
    const z = BOUNCE_Z + (IMPACT_Z - BOUNCE_Z) * p;
    const x = bounceX * (1 - p);
    // Kicks sharply up off the pitch to batter's eye level (CAM_Y)
    const y = CAM_Y * (1 - Math.pow(1 - p, 1.55));
    const recover = clamp01((tMs - BOUNCE_MS) / 55);
    const scaleX = 1.2 - recover * 0.2;
    const scaleY = 0.78 + recover * 0.22;
    return {
      x,
      y,
      z,
      scaleX,
      scaleY,
      spin: 3.8 + p * 9.5,
      speedNorm: 0.55 + Math.pow(p, 1.4) * 0.9,
    };
  }

  // Post-impact: drops back & down off screen under gravity
  const dt = (tMs - IMPACT_MS) / 1000;
  return {
    x: 0.04 * dt,
    y: CAM_Y - dt * 0.3 - 0.5 * 6.8 * dt * dt,
    z: IMPACT_Z + dt * 0.28,
    scaleX: 1,
    scaleY: 1,
    spin: 13.3 + dt * 5.2,
    speedNorm: 0.35,
  };
}

export function CricketRiftIntro() {
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const [done, setDone] = useState<boolean>(() => prefersReducedMotion());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (done) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setDone(true);
      return;
    }

    let rafId = 0;
    let disposed = false;
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let proj = makeProjection(vw, vh);
    let impactPt = project(proj, 0, CAM_Y, IMPACT_Z);
    let mesh = buildShatterMesh(vw, vh, impactPt.x, impactPt.y);

    // Offscreen snapshot of the pitch + creases + stumps + glass sheen right at impact
    // so falling glass shards carry the real fractured pitch image!
    let snapCanvas: HTMLCanvasElement | null = document.createElement('canvas');
    let snapReady = false;

    const resize = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      proj = makeProjection(vw, vh);
      impactPt = project(proj, 0, CAM_Y, IMPACT_Z);
      canvas.width = Math.floor(vw * dpr);
      canvas.height = Math.floor(vh * dpr);
      mesh = buildShatterMesh(vw, vh, impactPt.x, impactPt.y);
      snapReady = false;
      if (snapCanvas) {
        snapCanvas.width = canvas.width;
        snapCanvas.height = canvas.height;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const captureSnapshot = (isLight: boolean) => {
      if (!snapCanvas) return;
      const sctx = snapCanvas.getContext('2d');
      if (!sctx) return;
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sctx.clearRect(0, 0, vw, vh);
      drawPitchScene(sctx, vw, vh, proj, isLight);
      drawBowlerSilhouette(sctx, proj, IMPACT_MS, isLight);
      // Slight glass sheen tint baked into the pane
      sctx.fillStyle = isLight ? 'rgba(186, 214, 232, 0.12)' : 'rgba(200, 228, 255, 0.08)';
      sctx.fillRect(0, 0, vw, vh);
      snapReady = true;
    };

    const startTime = performance.now();

    const drawCracks = (spreadP: number, isLight: boolean) => {
      const easedSpread = 1 - Math.pow(1 - spreadP, 2.2);

      // Dark hairline contrast edge
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.56)' : 'rgba(0, 0, 0, 0.72)';
      for (const seg of mesh.cracks) {
        if (seg.distNorm > easedSpread + 0.1) continue;
        const localP = clamp01((easedSpread + 0.1 - seg.distNorm) / 0.18);
        const bx = seg.a.x + (seg.b.x - seg.a.x) * localP;
        const by = seg.a.y + (seg.b.y - seg.a.y) * localP;
        ctx.lineWidth = seg.kind === 'radial' ? 2.4 : 1.7;
        ctx.beginPath();
        ctx.moveTo(seg.a.x, seg.a.y);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      ctx.restore();

      // Bright specular glass edge
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(232, 246, 255, 0.9)';
      for (const seg of mesh.cracks) {
        if (seg.distNorm > easedSpread + 0.1) continue;
        const localP = clamp01((easedSpread + 0.1 - seg.distNorm) / 0.18);
        const bx = seg.a.x + (seg.b.x - seg.a.x) * localP;
        const by = seg.a.y + (seg.b.y - seg.a.y) * localP;
        ctx.lineWidth = seg.kind === 'radial' ? 1.15 : 0.9;
        ctx.beginPath();
        ctx.moveTo(seg.a.x + 0.7, seg.a.y + 0.7);
        ctx.lineTo(bx + 0.7, by + 0.7);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawDustPuff = (tMs: number, isLight: boolean) => {
      if (tMs < BOUNCE_MS || tMs > BOUNCE_MS + 520) return;
      const dt = (tMs - BOUNCE_MS) / 1000;
      ctx.save();
      for (const puff of DUST_PUFFS) {
        if (dt > puff.life) continue;
        const lp = dt / puff.life;
        const px = 0.04 + puff.x + puff.vx * dt;
        const pz = BOUNCE_Z + puff.z + puff.vz * dt;
        const py = Math.max(0, puff.vy * dt - 1.2 * dt * dt);
        const sp = project(proj, px, py, pz);
        const sr = (puff.r * (1 + lp * 1.4) / Math.max(0.5, pz)) * proj.focalPx;
        ctx.globalAlpha = (1 - lp) * (isLight ? 0.55 : 0.45);
        ctx.fillStyle = isLight ? '#d6c3a3' : '#e6d8be';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(1.2, sr), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawFrame = (now: number) => {
      if (disposed) return;
      const t = now - startTime;

      if (t >= TOTAL_MS) {
        canvas.style.transform = '';
        setDone(true);
        return;
      }

      const isLight = themeRef.current === 'light';

      // Short impact micro-shake (1100ms - 1230ms)
      if (t >= IMPACT_MS && t <= SHAKE_END_MS) {
        const sp = (t - IMPACT_MS) / (SHAKE_END_MS - IMPACT_MS);
        const decay = 1 - sp;
        const sx = Math.sin(sp * Math.PI * 6) * 4.5 * decay;
        const sy = Math.cos(sp * Math.PI * 5) * 3.5 * decay;
        canvas.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0)`;
      } else {
        canvas.style.transform = '';
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      // --- Phase A: Intact Perspective Pitch + Bowler + Flight (0..1200ms) ---
      if (t < SHATTER_START_MS) {
        drawPitchScene(ctx, vw, vh, proj, isLight);
        const hand = drawBowlerSilhouette(ctx, proj, t, isLight);

        // Dust puff on pitch bounce
        drawDustPuff(t, isLight);

        // Ball shadow on the pitch (y = 0) follows ball directly and meets it at bounce!
        if (t >= RELEASE_MS && t < IMPACT_MS * 0.92) {
          const b = computeBall3D(t);
          const sh = project(proj, b.x, 0, b.z);
          const heightFactor = clamp01(1 - b.y / 2.2);
          const shadowR = (0.28 / Math.max(0.5, b.z)) * proj.focalPx * (1.25 - heightFactor * 0.55);
          const shadowA = (isLight ? 0.34 : 0.45) * (0.3 + heightFactor * 0.7);
          ctx.save();
          ctx.translate(sh.x, sh.y);
          ctx.scale(1.2, 0.3);
          ctx.fillStyle = `rgba(0, 0, 0, ${shadowA.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(2, shadowR), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Ball (in bowler's hand during run-up -> 3D flight -> bounce -> 1/z rush into glass!)
        if (t < RELEASE_MS) {
          const hp = project(proj, hand.releaseX, hand.releaseY, hand.releaseZ);
          const hr = Math.max(2.2, (proj.ballK / Math.max(1, hand.releaseZ)) * 0.95);
          drawCricketBall(ctx, hp.x, hp.y, hr, 0, 1, 1, 1, isLight);
        } else {
          const b = computeBall3D(t);
          // Perspective motion-blur echoes when ball accelerates fast toward viewer
          if (t < IMPACT_MS && b.speedNorm > 0.5) {
            for (let g = 4; g >= 1; g--) {
              const gt = Math.max(RELEASE_MS, t - g * 18);
              const gb = computeBall3D(gt);
              const gp = project(proj, gb.x, gb.y, gb.z);
              const gr = proj.ballK / Math.max(0.2, gb.z);
              drawCricketBall(
                ctx,
                gp.x,
                gp.y,
                gr,
                gb.spin,
                gb.scaleX,
                gb.scaleY,
                (b.speedNorm - 0.38) * (0.24 / g),
                isLight,
              );
            }
          }
          const bp = project(proj, b.x, b.y, b.z);
          const br = proj.ballK / Math.max(0.2, b.z);
          drawCricketBall(ctx, bp.x, bp.y, br, b.spin, b.scaleX, b.scaleY, 1, isLight);
        }

        // Rapid radial + ring cracks spreading from exact impact hit point
        if (t >= IMPACT_MS) {
          if (!snapReady) captureSnapshot(isLight);
          const spreadP = clamp01((t - IMPACT_MS) / (CRACK_SPREAD_END_MS - IMPACT_MS));
          drawCracks(spreadP, isLight);
        }
      } else {
        // --- Phase B: Shattered Pitch + Glass Shards tumbling with gravity (1200..2200ms) ---
        if (!snapReady) captureSnapshot(isLight);

        const globalFade =
          t >= FADE_START_MS
            ? clamp01(1 - (t - FADE_START_MS) / (TOTAL_MS - FADE_START_MS))
            : 1;

        for (const shard of mesh.shards) {
          const dt = Math.max(0, t - SHATTER_START_MS - shard.releaseDelayMs) / 1000;
          const sx = shard.cx + shard.vx * dt;
          const sy = shard.cy + shard.vy * dt + 0.5 * shard.gravity * dt * dt;
          const rot = shard.rotSpeed * dt;
          const tiltScaleY = 0.88 + Math.cos(dt * 5 + shard.tiltPhase) * 0.12;

          ctx.save();
          ctx.globalAlpha = globalFade;
          ctx.translate(sx, sy);
          ctx.rotate(rot);
          ctx.scale(1, tiltScaleY);

          const lv = shard.localVerts;

          // Cheap zero-blur depth shadow behind shard
          ctx.beginPath();
          ctx.moveTo(lv[0]!.x + 4, lv[0]!.y + 6);
          for (let i = 1; i < lv.length; i++) {
            ctx.lineTo(lv[i]!.x + 4, lv[i]!.y + 6);
          }
          ctx.closePath();
          ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.15)' : 'rgba(0, 0, 0, 0.3)';
          ctx.fill();

          // Build exact shard clip path
          ctx.beginPath();
          ctx.moveTo(lv[0]!.x, lv[0]!.y);
          for (let i = 1; i < lv.length; i++) {
            ctx.lineTo(lv[i]!.x, lv[i]!.y);
          }
          ctx.closePath();

          // Draw the exact fractured piece of the pitch & scene inside this shard!
          if (snapCanvas && snapReady) {
            ctx.save();
            ctx.clip();
            ctx.drawImage(
              snapCanvas,
              0,
              0,
              snapCanvas.width,
              snapCanvas.height,
              -shard.cx,
              -shard.cy,
              vw,
              vh,
            );
            // Slight cool glass tint over the shard face
            ctx.fillStyle = isLight
              ? `rgba(210, 232, 248, ${(shard.tintAlpha * 0.95).toFixed(3)})`
              : `rgba(215, 238, 255, ${(shard.tintAlpha * 0.72).toFixed(3)})`;
            ctx.fill();

            // Subtle specular glint streak as shard rotates
            const sheen = Math.max(0, Math.sin(dt * 4.5 + shard.glintAngle));
            if (sheen > 0.25) {
              ctx.rotate(0.65);
              ctx.fillStyle = `rgba(255, 255, 255, ${((sheen - 0.25) * 0.26).toFixed(3)})`;
              ctx.fillRect(-140, -14, 280, 28);
            }
            ctx.restore();
          } else {
            ctx.fillStyle = `rgba(210, 234, 255, ${shard.tintAlpha.toFixed(3)})`;
            ctx.fill();
          }

          // Bright thin specular glass bevel edges
          ctx.lineWidth = isLight ? 1.35 : 1.25;
          ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.36)' : 'rgba(0, 0, 0, 0.45)';
          ctx.stroke();

          ctx.lineWidth = 1;
          ctx.strokeStyle =
            shard.bevelSign > 0
              ? 'rgba(255, 255, 255, 0.88)'
              : 'rgba(220, 244, 255, 0.76)';
          ctx.beginPath();
          ctx.moveTo(lv[0]!.x, lv[0]!.y);
          ctx.lineTo(lv[1]!.x, lv[1]!.y);
          if (lv.length > 2) ctx.lineTo(lv[2]!.x, lv[2]!.y);
          ctx.stroke();

          ctx.restore();
        }

        // Ball drops out of view beneath the shattering pitch glass
        if (t < 1680) {
          const b = computeBall3D(t);
          const bp = project(proj, b.x, b.y, b.z);
          const br = proj.ballK / Math.max(0.2, b.z);
          const ballAlpha = clamp01(1 - (t - 1340) / 340);
          if (bp.y - br < vh + 40 && ballAlpha > 0.01) {
            drawCricketBall(ctx, bp.x, bp.y, br, b.spin, 1, 1, ballAlpha, isLight);
          }
        }
      }

      // Crisp white impact flash (< 80ms: 1100ms -> 1172ms)
      if (t >= IMPACT_MS && t < FLASH_END_MS) {
        const fp = (t - IMPACT_MS) / (FLASH_END_MS - IMPACT_MS);
        const flashAlpha = Math.pow(1 - fp, 1.8) * 0.82;
        ctx.save();
        ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.style.transform = '';
      snapCanvas = null;
    };
  }, [done]);

  if (done) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[9999] overflow-hidden pointer-events-none select-none"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block pointer-events-none"
        style={{ willChange: 'transform' }}
      />
    </div>
  );
}
