import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import type { LucideIcon } from "lucide-react";

/* ---------- formatting ---------- */

export function fmt(v: number, d = 1): string {
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: d,
  });
}

/* ---------- glass card ---------- */

export function Glass({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={`rounded-2xl border border-white/[0.07] bg-white/[0.03] shadow-[0_24px_70px_-34px_rgba(0,0,0,0.9)] backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

/* ---------- chip ---------- */

type ChipTone = "slate" | "amber" | "cyan" | "violet" | "emerald";

export function Chip({ children, tone = "slate" }: { children: ReactNode; tone?: ChipTone }) {
  const tones: Record<ChipTone, string> = {
    slate: "border-white/10 bg-white/5 text-slate-300",
    amber: "border-amber-400/25 bg-amber-400/10 text-amber-200",
    cyan: "border-cyan-400/25 bg-cyan-400/10 text-cyan-200",
    violet: "border-violet-400/25 bg-violet-400/10 text-violet-200",
    emerald: "border-emerald-400/25 bg-emerald-400/10 text-emerald-200",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

/* ---------- section title ---------- */

export function SectionTitle({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 text-[13.5px] font-bold text-slate-100">
          <Icon size={15} className="text-amber-300" />
          {title}
        </h3>
        {sub && <p className="mt-1 text-[11px] leading-5 text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}

/* ---------- glow button ---------- */

export function GlowButton({
  tone = "warm",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "warm" | "cool" | "ghost" }) {
  const tones = {
    warm: "bg-gradient-to-l from-amber-400 via-orange-400 to-rose-400 text-slate-950 shadow-[0_10px_40px_-10px_rgba(255,150,60,0.55)] hover:shadow-[0_16px_50px_-10px_rgba(255,150,60,0.75)] hover:brightness-105",
    cool: "bg-gradient-to-l from-cyan-300 via-sky-300 to-teal-300 text-slate-950 shadow-[0_10px_40px_-10px_rgba(80,200,255,0.5)] hover:shadow-[0_16px_50px_-10px_rgba(80,200,255,0.65)] hover:brightness-105",
    ghost: "border border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/20 hover:bg-white/[0.08]",
  } as const;
  return (
    <button
      {...rest}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-bold transition-all duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

/* ---------- slider row ---------- */

export function SliderRow({
  icon: Icon,
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  hint?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label className="flex items-center gap-2 text-[12px] font-medium text-slate-300">
          <Icon size={14} className="text-slate-500" />
          {label}
        </label>
        <span className="tnum rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[12px] font-semibold text-amber-200">
          {display}
        </span>
      </div>
      <input
        type="range"
        dir="ltr"
        className="range w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ["--fill" as never]: `${pct}%` }}
      />
      {hint && <p className="mt-1.5 text-[10.5px] leading-5 text-slate-500">{hint}</p>}
    </div>
  );
}

/* ---------- stat compare card ---------- */

export function StatCompare({
  icon: Icon,
  label,
  from,
  to,
  fromLabel = "اصلی",
  toLabel = "مصنوعی",
}: {
  icon: LucideIcon;
  label: string;
  from: number;
  to: number;
  fromLabel?: string;
  toLabel?: string;
}) {
  const delta = from !== 0 ? ((to - from) / Math.abs(from)) * 100 : 0;
  const good = Math.abs(delta) < 6;
  return (
    <Glass className="p-4">
      <div className="flex items-center gap-2 text-slate-500">
        <Icon size={13} />
        <span className="text-[11px]">{label}</span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] text-slate-500">{fromLabel}</div>
          <div className="tnum mt-0.5 text-[15px] font-semibold text-slate-300">{fmt(from)}</div>
        </div>
        <div className="flex flex-col items-center gap-1">
          <ArrowLeft size={15} className="text-slate-600" />
          <span
            className={`tnum rounded px-1.5 py-px text-[10px] font-bold ${
              good ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"
            }`}
            dir="ltr"
          >
            {delta >= 0 ? "+" : ""}
            {fmt(delta)}٪
          </span>
        </div>
        <div className="text-left">
          <div className="text-[10px] text-slate-500">{toLabel}</div>
          <div className="tnum mt-0.5 text-[15px] font-bold text-cyan-300">{fmt(to)}</div>
        </div>
      </div>
    </Glass>
  );
}
