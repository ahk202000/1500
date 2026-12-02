import { useId, useMemo, useState } from "react";
import type { MouseEvent } from "react";

export interface SeriesDef {
  name: string;
  color: string;
  values: (number | null)[];
  width?: number;
  opacity?: number;
  dashed?: boolean;
}

export interface BandDef {
  lo: number[];
  hi: number[];
}

export interface ProfilePeek {
  mean: number[];
  min: number[];
  max: number[];
}

const W = 920;
const H = 320;
const PL = 46;
const PR = 14;
const PT = 18;
const PB = 26;
const MAX_PTS = 360;

function decimateIdx(length: number): number[] {
  const step = Math.max(1, Math.ceil(length / MAX_PTS));
  const idx: number[] = [];
  for (let i = 0; i < length; i += step) idx.push(i);
  if (length > 1 && idx[idx.length - 1] !== length - 1) idx.push(length - 1);
  return idx;
}

function fmtTick(v: number, span: number): string {
  return Math.abs(v) >= 100 || span >= 40 ? v.toFixed(0) : v.toFixed(1);
}

/* ================= series chart ================= */

export function SeriesChart({
  series,
  band,
  profile,
  height = 300,
}: {
  series: SeriesDef[];
  band?: BandDef | null;
  profile?: ProfilePeek | null;
  height?: number;
}) {
  const n =
    profile?.mean.length ?? band?.lo.length ?? series[0]?.values.length ?? 0;

  const idx = useMemo(() => decimateIdx(n), [n]);

  const { lo, hi } = useMemo(() => {
    let mn = Infinity;
    let mx = -Infinity;
    const scan = (arr: (number | null)[]) => {
      for (const i of idx) {
        const v = arr[i];
        if (v === null || v === undefined || !Number.isFinite(v)) continue;
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
    };
    if (band) {
      scan(band.lo);
      scan(band.hi);
    }
    series.forEach((s) => scan(s.values));
    if (!Number.isFinite(mn) || !Number.isFinite(mx)) {
      mn = 0;
      mx = 1;
    }
    const pad = (mx - mn) * 0.12 || 1;
    return { lo: mn - pad, hi: mx + pad };
  }, [series, band, idx]);

  const [tip, setTip] = useState<{ fx: number; i: number } | null>(null);

  if (n === 0) return null;

  const x = (i: number) => PL + (i / Math.max(1, n - 1)) * (W - PL - PR);
  const y = (v: number) => PT + (1 - (v - lo) / (hi - lo || 1)) * (H - PT - PB);

  const linePath = (vals: (number | null)[]) => {
    let d = "";
    let open = false;
    for (const i of idx) {
      const v = vals[i];
      if (v === null || v === undefined || !Number.isFinite(v)) {
        open = false;
        continue;
      }
      d += `${open ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`;
      open = true;
    }
    return d;
  };

  const bandPath = (() => {
    if (!band) return "";
    const fwd: string[] = [];
    const bwd: string[] = [];
    let started = false;
    for (const i of idx) {
      const hv = band.hi[i];
      const lv = band.lo[i];
      if (!Number.isFinite(hv) || !Number.isFinite(lv)) continue;
      fwd.push(`${started ? "L" : "M"}${x(i).toFixed(2)} ${y(hv).toFixed(2)}`);
      bwd.unshift(`L${x(i).toFixed(2)} ${y(lv).toFixed(2)}`);
      started = true;
    }
    return fwd.join("") + bwd.join("") + "Z";
  })();

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) * (W / r.width);
    const frac = Math.min(1, Math.max(0, (px - PL) / (W - PL - PR)));
    setTip({ fx: frac, i: Math.round(frac * (n - 1)) });
  };

  const span = hi - lo;
  const ticks = [0, 1, 2, 3].map((t) => hi - (span * t) / 3);

  return (
    <div className="relative w-full" dir="ltr">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block w-full"
        style={{ height }}
        onMouseMove={onMove}
        onMouseLeave={() => setTip(null)}
      >
        {/* grid */}
        {ticks.map((v, t) => (
          <g key={t}>
            <line
              x1={PL}
              x2={W - PR}
              y1={y(v)}
              y2={y(v)}
              stroke="rgba(148,163,184,0.12)"
              strokeDasharray="2 5"
              vectorEffect="non-scaling-stroke"
            />
            <text x={8} y={y(v) + 3.5} fontSize="10" fill="#5b6b80">
              {fmtTick(v, span)}
            </text>
          </g>
        ))}

        {/* min-max band */}
        {band && (
          <path d={bandPath} fill="rgba(148,163,184,0.10)" stroke="rgba(148,163,184,0.22)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        )}

        {/* series */}
        {series.map((s, i) => (
          <path
            key={`${s.name}-${i}`}
            d={linePath(s.values)}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width ?? 1.2}
            strokeOpacity={s.opacity ?? 0.6}
            strokeDasharray={s.dashed ? "6 5" : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {/* hover cursor */}
        {tip && (
          <line
            x1={PL + tip.fx * (W - PL - PR)}
            x2={PL + tip.fx * (W - PL - PR)}
            y1={PT}
            y2={H - PB + 4}
            stroke="rgba(255,255,255,0.35)"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <text x={PL} y={H - 8} fontSize="10" fill="#475569">
          rows: {n}
        </text>
      </svg>

      {tip && profile && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-white/10 bg-[#0b101c]/95 px-3 py-1.5 shadow-xl backdrop-blur"
          style={{ left: `${Math.min(88, Math.max(12, tip.fx * 100))}%`, top: 4 }}
        >
          <div dir="rtl" className="whitespace-nowrap text-[11px] leading-5 text-slate-400">
            ردیف <span className="tnum font-bold text-white">{tip.i + 1}</span>
            <span className="mx-1.5 text-slate-700">|</span>
            میانگین <span className="tnum font-bold text-amber-300">{profile.mean[tip.i]?.toFixed(1)}</span>
            <span className="mx-1.5 text-slate-700">|</span>
            بازه{" "}
            <span className="tnum text-slate-300">
              {profile.min[tip.i]?.toFixed(1)} تا {profile.max[tip.i]?.toFixed(1)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= density chart ================= */

export interface DistDef {
  label: string;
  color: string;
  values: number[];
}

const DH = 150;
const DPT = 16;
const DPB = 24;
const DPL = 12;
const DPR = 12;
const BINS = 32;

export function DensityChart({ a, b, height = 150 }: { a: DistDef; b?: DistDef | null; height?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");

  const { lo, hi } = useMemo(() => {
    let mn = Infinity;
    let mx = -Infinity;
    const scan = (arr: number[]) => {
      for (const v of arr) {
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
    };
    scan(a.values);
    if (b) scan(b.values);
    if (!Number.isFinite(mn) || !Number.isFinite(mx)) {
      mn = 0;
      mx = 1;
    }
    if (mx - mn < 1e-6) mx = mn + 1;
    return { lo: mn, hi: mx };
  }, [a, b]);

  const paths = useMemo(() => {
    const mk = (vals: number[]) => {
      const counts = new Array<number>(BINS).fill(0);
      const bw = (hi - lo) / BINS;
      for (const v of vals) {
        const k = Math.min(BINS - 1, Math.max(0, Math.floor((v - lo) / bw)));
        counts[k]++;
      }
      let s = counts.slice();
      for (let p = 0; p < 2; p++) {
        const t = s.slice();
        for (let i = 0; i < BINS; i++) {
          t[i] = (s[Math.max(0, i - 1)] + 2 * s[i] + s[Math.min(BINS - 1, i + 1)]) / 4;
        }
        s = t;
      }
      let maxD = 1e-9;
      for (const d of s) if (d > maxD) maxD = d;
      const xs = (i: number) => DPL + (i / (BINS - 1)) * (W - DPL - DPR);
      const ys = (d: number) => DH - DPB - (d / maxD) * (DH - DPT - DPB);
      let line = "";
      for (let i = 0; i < BINS; i++) {
        line += `${i === 0 ? "M" : "L"}${xs(i).toFixed(1)} ${ys(s[i]).toFixed(1)}`;
      }
      const area = `${line}L${xs(BINS - 1).toFixed(1)} ${ys(0).toFixed(1)}L${xs(0).toFixed(1)} ${ys(0).toFixed(1)}Z`;
      return { line, area };
    };
    return { a: mk(a.values), b: b ? mk(b.values) : null };
  }, [a, b, lo, hi]);

  const mid = (lo + hi) / 2;

  return (
    <div className="w-full" dir="ltr">
      <svg viewBox={`0 0 ${W} ${DH}`} preserveAspectRatio="none" className="block w-full" style={{ height }}>
        <defs>
          <linearGradient id={`${uid}-a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={a.color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={a.color} stopOpacity="0.02" />
          </linearGradient>
          {b && (
            <linearGradient id={`${uid}-b`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={b.color} stopOpacity="0.30" />
              <stop offset="100%" stopColor={b.color} stopOpacity="0.02" />
            </linearGradient>
          )}
        </defs>
        <line x1={DPL} x2={W - DPR} y1={DH - DPB} y2={DH - DPB} stroke="rgba(148,163,184,0.2)" vectorEffect="non-scaling-stroke" />
        <path d={paths.a.area} fill={`url(#${uid}-a)`} />
        <path d={paths.a.line} fill="none" stroke={a.color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
        {b && paths.b && (
          <>
            <path d={paths.b.area} fill={`url(#${uid}-b)`} />
            <path d={paths.b.line} fill="none" stroke={b.color} strokeWidth="1.6" strokeDasharray="1 0" vectorEffect="non-scaling-stroke" />
          </>
        )}
        <text x={DPL} y={DH - 8} fontSize="10" fill="#475569">{fmtTick(lo, hi - lo)}</text>
        <text x={(DPL + W - DPR) / 2} y={DH - 8} fontSize="10" fill="#475569" textAnchor="middle">{fmtTick(mid, hi - lo)}</text>
        <text x={W - DPR} y={DH - 8} fontSize="10" fill="#475569" textAnchor="end">{fmtTick(hi, hi - lo)}</text>
      </svg>
      <div dir="rtl" className="mt-1 flex items-center gap-4 px-1">
        {[{ d: a }, ...(b ? [{ d: b }] : [])].map(({ d }) => (
          <span key={d.label} className="flex items-center gap-1.5 text-[10.5px] text-slate-500">
            <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ================= scatter chart (temp × humidity) ================= */

export interface ScatterDef {
  label: string;
  color: string;
  pts: [number, number][];
  opacity?: number;
  r?: number;
}

const SW = 920;
const SH = 320;
const SPL = 48;
const SPR = 18;
const SPT = 16;
const SPB = 32;

export function ScatterChart({
  original,
  generated,
  line,
  height = 280,
}: {
  original: ScatterDef;
  generated?: ScatterDef | null;
  line?: { a: number; b: number } | null;
  height?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");

  const { x0, x1, y0, y1 } = useMemo(() => {
    let xa = Infinity;
    let xb = -Infinity;
    let ya = Infinity;
    let yb = -Infinity;
    const scan = (pts: [number, number][]) => {
      for (const [x, y] of pts) {
        if (x < xa) xa = x;
        if (x > xb) xb = x;
        if (y < ya) ya = y;
        if (y > yb) yb = y;
      }
    };
    scan(original.pts);
    if (generated) scan(generated.pts);
    if (!Number.isFinite(xa)) {
      xa = 0;
      xb = 1;
      ya = 0;
      yb = 1;
    }
    if (line) {
      ya = Math.min(ya, line.a + line.b * xa, line.a + line.b * xb);
      yb = Math.max(yb, line.a + line.b * xa, line.a + line.b * xb);
    }
    const px = (xb - xa) * 0.07 || 1;
    const py = (yb - ya) * 0.09 || 1;
    return { x0: xa - px, x1: xb + px, y0: ya - py, y1: yb + py };
  }, [original, generated, line]);

  const X = (v: number) => SPL + ((v - x0) / (x1 - x0 || 1)) * (SW - SPL - SPR);
  const Y = (v: number) => SPT + (1 - (v - y0) / (y1 - y0 || 1)) * (SH - SPT - SPB);

  const yTicks = [0, 1, 2].map((i) => y0 + ((y1 - y0) * i) / 2);
  const xTicks = [0, 1, 2].map((i) => x0 + ((x1 - x0) * i) / 2);

  const dots = (s: ScatterDef, key: string) =>
    s.pts.map(([x, y], i) => (
      <circle
        key={`${key}${i}`}
        cx={X(x)}
        cy={Y(y)}
        r={s.r ?? 2.4}
        fill={s.color}
        fillOpacity={s.opacity ?? 0.35}
      />
    ));

  return (
    <div className="w-full" dir="ltr">
      <svg viewBox={`0 0 ${SW} ${SH}`} preserveAspectRatio="none" className="block w-full" style={{ height }}>
        <defs>
          <clipPath id={`${uid}-clip`}>
            <rect x={SPL} y={SPT} width={SW - SPL - SPR} height={SH - SPT - SPB} />
          </clipPath>
        </defs>

        {/* grid + ticks */}
        {yTicks.map((v, i) => (
          <g key={`y${i}`}>
            <line
              x1={SPL}
              x2={SW - SPR}
              y1={Y(v)}
              y2={Y(v)}
              stroke="rgba(148,163,184,0.12)"
              strokeDasharray="2 5"
              vectorEffect="non-scaling-stroke"
            />
            <text x={6} y={Y(v) + 3.5} fontSize="10" fill="#5b6b80">
              {v.toFixed(0)}%
            </text>
          </g>
        ))}
        {xTicks.map((v, i) => (
          <text key={`x${i}`} x={X(v)} y={SH - 12} fontSize="10" fill="#5b6b80" textAnchor="middle">
            {v.toFixed(1)}°
          </text>
        ))}
        <text x={SPL} y={SPT - 4} fontSize="10" fill="#475569">
          humidity ↑
        </text>
        <text x={SW - SPR} y={SH - 2} fontSize="10" fill="#475569" textAnchor="end">
          temp →
        </text>

        {/* points + regression line (clipped) */}
        <g clipPath={`url(#${uid}-clip)`}>
          {dots(original, "o")}
          {generated && dots(generated, "g")}
          {line && (
            <line
              x1={X(x0)}
              y1={Y(line.a + line.b * x0)}
              x2={X(x1)}
              y2={Y(line.a + line.b * x1)}
              stroke="rgba(255,255,255,0.55)"
              strokeWidth="1.4"
              strokeDasharray="7 6"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </g>
        <rect
          x={SPL}
          y={SPT}
          width={SW - SPL - SPR}
          height={SH - SPT - SPB}
          fill="none"
          stroke="rgba(148,163,184,0.16)"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
