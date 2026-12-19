export interface TrackPoint {
  x: number;
  y: number;
}

export interface TrackPathCache {
  points: TrackPoint[];
  cumLen: number[];
  totalLength: number;
}

const TOKEN_RE = /[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

function cubicPoint(
  p0: TrackPoint,
  p1: TrackPoint,
  p2: TrackPoint,
  p3: TrackPoint,
  t: number
): TrackPoint {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

function quadPoint(p0: TrackPoint, p1: TrackPoint, p2: TrackPoint, t: number): TrackPoint {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

function sampleRawSvgPath(d: string): TrackPoint[] {
  const tokens = d.match(TOKEN_RE);
  if (!tokens || tokens.length === 0) return [{ x: 200, y: 130 }];

  const raw: TrackPoint[] = [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCtrlX = 0;
  let lastCtrlY = 0;
  let lastCmd = '';

  const pushPt = (x: number, y: number) => {
    const prev = raw[raw.length - 1];
    if (!prev || Math.hypot(x - prev.x, y - prev.y) > 0.05) {
      raw.push({ x, y });
    }
  };

  const isCmd = (tok: string) => /^[a-zA-Z]$/.test(tok);
  const nextNum = () => (i < tokens.length && !isCmd(tokens[i]) ? parseFloat(tokens[i++]) : 0);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      break;
    }

    const isRel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === 'M') {
      const x = (isRel ? cx : 0) + nextNum();
      const y = (isRel ? cy : 0) + nextNum();
      cx = x;
      cy = y;
      sx = x;
      sy = y;
      pushPt(x, y);
      cmd = isRel ? 'l' : 'L';
      lastCmd = upper;
    } else if (upper === 'L') {
      const x = (isRel ? cx : 0) + nextNum();
      const y = (isRel ? cy : 0) + nextNum();
      const segs = Math.max(1, Math.min(12, Math.ceil(Math.hypot(x - cx, y - cy) / 14)));
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        pushPt(cx + (x - cx) * t, cy + (y - cy) * t);
      }
      cx = x;
      cy = y;
      lastCmd = upper;
    } else if (upper === 'H') {
      const x = (isRel ? cx : 0) + nextNum();
      const segs = Math.max(1, Math.min(10, Math.ceil(Math.abs(x - cx) / 14)));
      for (let s = 1; s <= segs; s++) {
        pushPt(cx + ((x - cx) * s) / segs, cy);
      }
      cx = x;
      lastCmd = upper;
    } else if (upper === 'V') {
      const y = (isRel ? cy : 0) + nextNum();
      const segs = Math.max(1, Math.min(10, Math.ceil(Math.abs(y - cy) / 14)));
      for (let s = 1; s <= segs; s++) {
        pushPt(cx, cy + ((y - cy) * s) / segs);
      }
      cy = y;
      lastCmd = upper;
    } else if (upper === 'C') {
      const p0 = { x: cx, y: cy };
      const p1 = { x: (isRel ? cx : 0) + nextNum(), y: (isRel ? cy : 0) + nextNum() };
      const p2 = { x: (isRel ? cx : 0) + nextNum(), y: (isRel ? cy : 0) + nextNum() };
      const p3 = { x: (isRel ? cx : 0) + nextNum(), y: (isRel ? cy : 0) + nextNum() };
      for (let s = 1; s <= 12; s++) {
        const pt = cubicPoint(p0, p1, p2, p3, s / 12);
        pushPt(pt.x, pt.y);
      }
      lastCtrlX = p2.x;
      lastCtrlY = p2.y;
      cx = p3.x;
      cy = p3.y;
      lastCmd = upper;
    } else if (upper === 'S') {
      const p0 = { x: cx, y: cy };
      const p1 =
        lastCmd === 'C' || lastCmd === 'S'
          ? { x: 2 * cx - lastCtrlX, y: 2 * cy - lastCtrlY }
          : { x: cx, y: cy };
      const p2 = { x: (isRel ? cx : 0) + nextNum(), y: (isRel ? cy : 0) + nextNum() };
      const p3 = { x: (isRel ? cx : 0) + nextNum(), y: (isRel ? cy : 0) + nextNum() };
      for (let s = 1; s <= 12; s++) {
        const pt = cubicPoint(p0, p1, p2, p3, s / 12);
        pushPt(pt.x, pt.y);
      }
      lastCtrlX = p2.x;
      lastCtrlY = p2.y;
      cx = p3.x;
      cy = p3.y;
      lastCmd = upper;
    } else if (upper === 'Q') {
      const p0 = { x: cx, y: cy };
      const p1 = { x: (isRel ? cx : 0) + nextNum(), y: (isRel ? cy : 0) + nextNum() };
      const p2 = { x: (isRel ? cx : 0) + nextNum(), y: (isRel ? cy : 0) + nextNum() };
      for (let s = 1; s <= 10; s++) {
        const pt = quadPoint(p0, p1, p2, s / 10);
        pushPt(pt.x, pt.y);
      }
      lastCtrlX = p1.x;
      lastCtrlY = p1.y;
      cx = p2.x;
      cy = p2.y;
      lastCmd = upper;
    } else if (upper === 'T') {
      const p0 = { x: cx, y: cy };
      const p1 =
        lastCmd === 'Q' || lastCmd === 'T'
          ? { x: 2 * cx - lastCtrlX, y: 2 * cy - lastCtrlY }
          : { x: cx, y: cy };
      const p2 = { x: (isRel ? cx : 0) + nextNum(), y: (isRel ? cy : 0) + nextNum() };
      for (let s = 1; s <= 10; s++) {
        const pt = quadPoint(p0, p1, p2, s / 10);
        pushPt(pt.x, pt.y);
      }
      lastCtrlX = p1.x;
      lastCtrlY = p1.y;
      cx = p2.x;
      cy = p2.y;
      lastCmd = upper;
    } else if (upper === 'Z') {
      if (Math.hypot(sx - cx, sy - cy) > 0.2) {
        pushPt(sx, sy);
      }
      cx = sx;
      cy = sy;
      lastCmd = upper;
    } else {
      // Skip unsupported command numbers safely
      while (i < tokens.length && !isCmd(tokens[i])) i++;
    }
  }

  return raw.length > 0 ? raw : [{ x: 200, y: 130 }];
}

const CACHE = new Map<string, TrackPathCache>();

/**
 * Precomputes ~200 evenly distributed track points for a circuit SVG path.
 * Eliminates all DOM getPointAtLength() calls from animation loops.
 */
export function getTrackPathCache(svgPath: string, samples = 200): TrackPathCache {
  const key = `${samples}:${svgPath}`;
  const hit = CACHE.get(key);
  if (hit) return hit;

  const raw = sampleRawSvgPath(svgPath);
  if (raw.length < 2) {
    const single: TrackPathCache = { points: raw, cumLen: [0], totalLength: 0 };
    CACHE.set(key, single);
    return single;
  }

  const rawCum: number[] = [0];
  let total = 0;
  for (let i = 1; i < raw.length; i++) {
    total += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    rawCum.push(total);
  }

  if (total <= 0) {
    const single: TrackPathCache = { points: [raw[0]], cumLen: [0], totalLength: 0 };
    CACHE.set(key, single);
    return single;
  }

  const points: TrackPoint[] = [];
  const cumLen: number[] = [];
  let cursor = 0;
  for (let s = 0; s < samples; s++) {
    const target = (s / samples) * total;
    while (cursor < rawCum.length - 2 && rawCum[cursor + 1] < target) {
      cursor++;
    }
    const segLen = Math.max(1e-6, rawCum[cursor + 1] - rawCum[cursor]);
    const t = Math.max(0, Math.min(1, (target - rawCum[cursor]) / segLen));
    points.push({
      x: raw[cursor].x + (raw[cursor + 1].x - raw[cursor].x) * t,
      y: raw[cursor].y + (raw[cursor + 1].y - raw[cursor].y) * t,
    });
    cumLen.push(target);
  }

  const entry: TrackPathCache = { points, cumLen, totalLength: total };
  CACHE.set(key, entry);
  return entry;
}

/**
 * O(1) linear interpolation over precomputed evenly-spaced track points.
 */
export function interpolateTrackPoint(cache: TrackPathCache, normPos: number): TrackPoint {
  const n = cache.points.length;
  if (n === 0) return { x: 200, y: 130 };
  if (n === 1) return cache.points[0];
  const wrapped = ((normPos % 1) + 1) % 1;
  const f = wrapped * n;
  const idx0 = Math.floor(f) % n;
  const idx1 = (idx0 + 1) % n;
  const t = f - Math.floor(f);
  const p0 = cache.points[idx0];
  const p1 = cache.points[idx1];
  return {
    x: p0.x + (p1.x - p0.x) * t,
    y: p0.y + (p1.y - p0.y) * t,
  };
}
