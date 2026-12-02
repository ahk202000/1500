import { useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Dices,
  Download,
  Droplets,
  FileSpreadsheet,
  FlaskConical,
  Gauge,
  Layers,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Thermometer,
  Trash2,
  UploadCloud,
  Waves,
  Wind,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  buildTimeColumn,
  effectiveMeta,
  exportCsv,
  exportXlsx,
  extendWorkbook,
  generateForGroup,
  generateJoint,
  learnCoupling,
  makeDemoData,
  parseSpreadsheet,
  pooledStats,
  rowProfile,
} from "./lib/engine";
import type {
  ColKind,
  ColumnData,
  Coupling,
  GenColumn,
  ParsedWorkbook,
  RowProfile,
  Stats,
} from "./lib/engine";
import { DensityChart, ScatterChart, SeriesChart } from "./components/charts";
import type { SeriesDef } from "./components/charts";
import { Chip, fmt, Glass, GlowButton, SectionTitle, SliderRow, StatCompare } from "./components/widgets";

/* ================= constants ================= */

const GEN_COLOR = "#3ee6c4";
const ORIG_SCATTER = "#94a3b8";

const KIND_META: Record<
  ColKind,
  { label: string; title: string; icon: LucideIcon; text: string; box: string; base: string; chip: "amber" | "cyan" | "violet"; genName: string }
> = {
  temp: {
    label: "دما",
    title: "ستون‌های دما (شیت temp)",
    icon: Thermometer,
    text: "text-amber-300",
    box: "border-amber-400/20 bg-amber-400/10",
    base: "#ffb15e",
    chip: "amber",
    genName: "temp",
  },
  humidity: {
    label: "رطوبت",
    title: "ستون‌های رطوبت (شیت humidity)",
    icon: Droplets,
    text: "text-sky-300",
    box: "border-sky-400/20 bg-sky-400/10",
    base: "#7cc7ff",
    chip: "cyan",
    genName: "hum",
  },
  other: {
    label: "سایر مقادیر",
    title: "سایر ستون‌های عددی",
    icon: Gauge,
    text: "text-violet-300",
    box: "border-violet-400/20 bg-violet-400/10",
    base: "#c4b5fd",
    chip: "violet",
    genName: "other",
  },
};

interface GroupView {
  kind: ColKind;
  cols: ColumnData[];
  profile: RowProfile;
}

interface GenState {
  byKind: Partial<Record<ColKind, GenColumn[]>>;
  all: GenColumn[];
  ms: number;
  perKind: Partial<Record<ColKind, { orig: Stats | null; gen: Stats | null }>>;
  origPairCorr: number | null;
  genPairCorr: number | null;
  coupling: Coupling | null;
  params: { count: number; noise: number; smooth: number; couple: number; seed: number };
}

function flatSample(cols: { values: (number | null)[] }[], cap = 5000): number[] {
  const total = cols.reduce((s, c) => s + c.values.length, 0);
  const stride = Math.max(1, Math.ceil(total / cap));
  const out: number[] = [];
  for (const c of cols) {
    for (let i = 0; i < c.values.length; i += stride) {
      const v = c.values[i];
      if (v !== null && v !== undefined) out.push(v);
    }
  }
  return out;
}

/* ================= group chart card ================= */

function GroupChartCard({ view, gen }: { view: GroupView; gen?: GenColumn[] }) {
  const meta = KIND_META[view.kind];
  const Icon = meta.icon;

  const pooled = useMemo(() => pooledStats(view.cols), [view]);

  const series = useMemo<SeriesDef[]>(() => {
    const s: SeriesDef[] = [
      { name: "میانگین ردیف", color: "#e2e8f0", values: view.profile.mean, width: 1.7, opacity: 0.95, dashed: true },
    ];
    view.cols.slice(0, 8).forEach((c) =>
      s.push({ name: c.name, color: meta.base, values: c.values, width: 1.15, opacity: 0.55 }),
    );
    (gen ?? []).slice(0, 24).forEach((c) =>
      s.push({ name: c.name, color: GEN_COLOR, values: c.values, width: 1, opacity: 0.42 }),
    );
    return s;
  }, [view, gen, meta.base]);

  const origDist = useMemo(() => flatSample(view.cols), [view]);
  const genDist = useMemo(() => (gen ? flatSample(gen) : null), [gen]);

  return (
    <Glass className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`grid h-10 w-10 place-items-center rounded-xl border ${meta.box}`}>
            <Icon size={18} className={meta.text} />
          </div>
          <div>
            <h3 className="text-[14px] font-bold text-white">{meta.title}</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              <span className="tnum">{view.cols.length}</span> ستون پایه
              {gen ? (
                <>
                  {" "}
                  • <span className="tnum text-emerald-300">{gen.length}</span> ستون مصنوعی
                </>
              ) : (
                " • هنوز ستون مصنوعی ساخته نشده"
              )}
            </p>
          </div>
        </div>
        {pooled && (
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={meta.chip}>میانگین {fmt(pooled.mean)}</Chip>
            <Chip>انحراف معیار {fmt(pooled.std)}</Chip>
            <Chip>
              بازه {fmt(pooled.min)} تا {fmt(pooled.max)}
            </Chip>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-white/[0.05] pb-3 text-[10.5px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-[3px] w-4 rounded-full" style={{ background: meta.base }} />
          ستون‌های پایه
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-[3px] w-4 rounded-full border-t border-dashed border-slate-300" />
          میانگین ردیف
        </span>
        {gen && (
          <span className="flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full" style={{ background: GEN_COLOR }} />
            مصنوعی (۲۴ خط نخست)
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-slate-400/20 ring-1 ring-slate-400/30" />
          بازه کمینه تا بیشینه هر ردیف
        </span>
      </div>

      <div className="mt-2">
        <SeriesChart
          series={series}
          band={{ lo: view.profile.min, hi: view.profile.max }}
          profile={view.profile}
          height={300}
        />
      </div>

      <div className="mt-5 border-t border-white/[0.05] pt-4">
        <p className="mb-2 text-[11px] text-slate-500">توزیع مقادیر — تطابق شکل توزیع یعنی واقع‌گرایی آماری</p>
        <DensityChart
          a={{ label: "ستون‌های پایه", color: meta.base, values: origDist }}
          b={genDist ? { label: "ستون‌های مصنوعی", color: GEN_COLOR, values: genDist } : null}
          height={140}
        />
      </div>
    </Glass>
  );
}

/* ================= app ================= */

export default function App() {
  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const [count, setCount] = useState(50);
  const [noise, setNoise] = useState(0.35);
  const [smooth, setSmooth] = useState(0.55);
  const [couple, setCouple] = useState(0.8);
  const [seed, setSeed] = useState(20240501);
  const [gen, setGen] = useState<GenState | null>(null);
  const [busy, setBusy] = useState(false);

  /* زمان‌بندی خروجی */
  const [timeMode, setTimeMode] = useState<"original" | "generate">("generate");
  const [timeStart, setTimeStart] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  });
  const [timeInterval, setTimeInterval] = useState(15);
  const [timeUnit, setTimeUnit] = useState<"min" | "hour">("min");
  /* تعداد روز خروجی (۰ = به‌اندازه‌ی فایل) */
  const [days, setDays] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);

  /* ---------- تمدید روزها + داده‌ی مؤثر ---------- */
  const intervalMinutes = timeUnit === "hour" ? timeInterval * 60 : timeInterval;

  const rowsPerDay = Math.max(1, Math.round(1440 / Math.max(1, intervalMinutes)));
  const detectedDays = parsed ? parsed.rowCount / rowsPerDay : 0;

  const targetRows = (() => {
    if (!parsed || days <= 0) return parsed?.rowCount ?? 0;
    return Math.max(parsed.rowCount, days * rowsPerDay);
  })();

  const extended = parsed !== null && targetRows > parsed.rowCount;

  const full = useMemo(
    () => (parsed ? extendWorkbook(parsed, targetRows, (seed ^ 0x51ab3749) >>> 0) : null),
    [parsed, targetRows, seed],
  );

  const groups = useMemo<GroupView[]>(() => {
    if (!full) return [];
    const out: GroupView[] = [];
    if (full.temp.length)
      out.push({ kind: "temp", cols: full.temp, profile: rowProfile(full.temp, full.rowCount) });
    if (full.humidity.length)
      out.push({ kind: "humidity", cols: full.humidity, profile: rowProfile(full.humidity, full.rowCount) });
    if (full.other.length)
      out.push({ kind: "other", cols: full.other, profile: rowProfile(full.other, full.rowCount) });
    return out;
  }, [full]);

  /* پروفایل ردیفی + رابطه‌ی دما↔رطوبت و نقاط پراکندگی اصلی */
  const pairInfo = useMemo(() => {
    if (!full || !full.temp.length || !full.humidity.length) return null;
    const tp = rowProfile(full.temp, full.rowCount);
    const hp = rowProfile(full.humidity, full.rowCount);
    const coupling = learnCoupling(tp.mean, hp.mean);
    const stride = Math.max(1, Math.ceil(full.rowCount / 500));
    const pts: [number, number][] = [];
    for (let i = 0; i < full.rowCount; i += stride) pts.push([tp.mean[i], hp.mean[i]]);
    return { tp, hp, coupling, pts };
  }, [full]);

  const genScatterPts = useMemo(() => {
    if (!gen || !full) return null;
    const t = gen.byKind.temp;
    const h = gen.byKind.humidity;
    if (!t || !h) return null;
    const pts: [number, number][] = [];
    const maxCols = Math.min(t.length, h.length, 16);
    const stride = Math.max(1, Math.ceil(full.rowCount / 64));
    for (let k = 0; k < maxCols; k++) {
      for (let i = 0; i < full.rowCount; i += stride) {
        pts.push([t[k].values[i], h[k].values[i]]);
      }
    }
    return pts;
  }, [gen, full]);

  /* ---------- زمان خروجی ---------- */
  const genTimeCol = useMemo(
    () =>
      full && (timeMode === "generate" || extended)
        ? buildTimeColumn(full.rowCount, timeStart, intervalMinutes)
        : null,
    [full, timeMode, extended, timeStart, intervalMinutes],
  );

  const metaOut = useMemo(() => (full ? effectiveMeta(full, genTimeCol) : []), [full, genTimeCol]);

  const durationText = useMemo(() => {
    if (!full) return "";
    const totalMin = intervalMinutes * Math.max(0, full.rowCount - 1);
    if (totalMin >= 1440) return `${fmt(totalMin / 1440)} روز`;
    if (totalMin >= 60) return `${fmt(totalMin / 60)} ساعت`;
    return `${fmt(totalMin, 0)} دقیقه`;
  }, [full, intervalMinutes]);

  const timeInvalid = parsed !== null && genTimeCol === null;

  /* تعداد ستون مصنوعی هر گروه — گروه کم‌تعداد ستونِ اضافه می‌گیرد تا دو شیت هم‌تعداد شوند */
  const genCountFor = (kind: ColKind): number => {
    if (!full) return count;
    const oT = full.temp.length;
    const oH = full.humidity.length;
    if (kind === "temp") return oH > 0 ? count + Math.max(0, oH - oT) : count;
    if (kind === "humidity") return oT > 0 ? count + Math.max(0, oT - oH) : count;
    return count;
  };

  const imbalance =
    full && full.temp.length > 0 && full.humidity.length > 0
      ? full.temp.length - full.humidity.length
      : 0;

  const stale =
    gen !== null &&
    (gen.params.count !== count ||
      gen.params.noise !== noise ||
      gen.params.smooth !== smooth ||
      gen.params.couple !== couple ||
      gen.params.seed !== seed);

  /* ---------- io handlers ---------- */

  const readFile = async (file: File) => {
    setError("");
    setBusy(true);
    try {
      const p = await parseSpreadsheet(file);
      setParsed(p);
      setFileName(file.name);
      setGen(null);
    } catch {
      setParsed(null);
      setGen(null);
      setError(
        "فایل خوانده نشد؛ مطمئن شوید فایل اکسل معتبر است. ساختار ایده‌آل: دو شیت به نام‌های temp و humidity با سرستون در ردیف نخست و ستون‌های عددی.",
      );
    } finally {
      setBusy(false);
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) void readFile(f);
    e.target.value = "";
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void readFile(f);
  };

  const onZoneKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  const useDemo = () => {
    const p = makeDemoData();
    setParsed(p);
    setFileName("demo-climate.xlsx (دو شیت temp و humidity)");
    setGen(null);
    setError("");
  };

  const reset = () => {
    setParsed(null);
    setGen(null);
    setFileName("");
    setError("");
  };

  const runGenerate = () => {
    if (!full || !groups.length) return;
    setBusy(true);
    window.setTimeout(() => {
      const t0 = performance.now();
      const opts = { count, noise, smooth, couple, seed };
      const byKind: Partial<Record<ColKind, GenColumn[]>> = {};
      let origPairCorr: number | null = null;
      let genPairCorr: number | null = null;
      let coupling: Coupling | null = null;

      if (full.temp.length && full.humidity.length) {
        const res = generateJoint(full.temp, full.humidity, full.rowCount, {
          ...opts,
          countT: genCountFor("temp"),
          countH: genCountFor("humidity"),
        });
        byKind.temp = res.temp;
        byKind.humidity = res.humidity;
        origPairCorr = res.origCorr;
        genPairCorr = res.genCorr;
        coupling = res.coupling;
      } else {
        if (full.temp.length)
          byKind.temp = generateForGroup(full.temp, full.rowCount, opts, KIND_META.temp.genName);
        if (full.humidity.length)
          byKind.humidity = generateForGroup(
            full.humidity,
            full.rowCount,
            opts,
            KIND_META.humidity.genName,
          );
      }
      if (full.other.length)
        byKind.other = generateForGroup(full.other, full.rowCount, opts, KIND_META.other.genName);

      const all = [...(byKind.temp ?? []), ...(byKind.humidity ?? []), ...(byKind.other ?? [])];
      const perKind: GenState["perKind"] = {};
      (["temp", "humidity", "other"] as ColKind[]).forEach((kind) => {
        const origCols = kind === "temp" ? full.temp : kind === "humidity" ? full.humidity : full.other;
        const genCols = byKind[kind];
        if (origCols.length || (genCols && genCols.length)) {
          perKind[kind] = {
            orig: pooledStats(origCols),
            gen: genCols && genCols.length ? pooledStats(genCols) : null,
          };
        }
      });

      setGen({
        byKind,
        all,
        ms: performance.now() - t0,
        perKind,
        origPairCorr,
        genPairCorr,
        coupling,
        params: opts,
      });
      setBusy(false);
    }, 60);
  };

  /* ---------- table ---------- */

  type Tone = "meta" | ColKind | "gen";
  const TONE_DOT: Record<Tone, string> = {
    meta: "bg-slate-500",
    temp: "bg-amber-400",
    humidity: "bg-sky-400",
    other: "bg-violet-400",
    gen: "bg-emerald-300",
  };

  const table = useMemo(() => {
    if (!full) return null;
    const cols: { key: string; label: string; tone: Tone; values: (string | number | null)[] }[] = [];
    metaOut.slice(0, 2).forEach((c, i) =>
      cols.push({ key: `m${i}`, label: c.name, tone: "meta", values: c.values }),
    );
    full.temp.slice(0, 3).forEach((c, i) =>
      cols.push({ key: `t${i}`, label: c.name, tone: "temp", values: c.values }),
    );
    full.humidity.slice(0, 2).forEach((c, i) =>
      cols.push({ key: `h${i}`, label: c.name, tone: "humidity", values: c.values }),
    );
    (gen?.byKind.temp ?? []).slice(0, 3).forEach((c, i) =>
      cols.push({ key: `gt${i}`, label: c.name, tone: "gen", values: c.values }),
    );
    (gen?.byKind.humidity ?? []).slice(0, 3).forEach((c, i) =>
      cols.push({ key: `gh${i}`, label: c.name, tone: "gen", values: c.values }),
    );
    return { cols, rows: Math.min(12, full.rowCount) };
  }, [full, gen, metaOut]);

  const step = !parsed ? 1 : gen ? 3 : 2;
  const steps = ["بارگذاری فایل", "تنظیم و تولید", "دریافت خروجی"];
  const outCols = full
    ? metaOut.length +
      full.temp.length +
      full.humidity.length +
      full.other.length +
      groups.reduce((s, g) => s + genCountFor(g.kind), 0)
    : 0;

  /* ================= render ================= */

  return (
    <div className="relative min-h-screen overflow-x-clip">
      {/* ======= background ======= */}
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute inset-0 bg-[#05070d]" />
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(75%_55%_at_50%_0%,black,transparent)]" />
        <div className="animate-blob absolute -top-36 right-[8%] h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle_at_center,rgba(255,145,60,0.16),transparent_65%)] blur-2xl" />
        <div className="animate-blob2 absolute left-[5%] top-[32%] h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle_at_center,rgba(70,190,255,0.13),transparent_65%)] blur-2xl" />
        <div className="noise-layer absolute inset-0" />
      </div>

      {/* ======= header ======= */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#05070d]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-400 to-rose-500 shadow-[0_8px_30px_-8px_rgba(255,150,60,0.65)]">
                <Thermometer size={19} strokeWidth={2.4} className="text-slate-950" />
              </div>
              <div className="absolute -bottom-1.5 -left-1.5 grid h-5 w-5 place-items-center rounded-full border-2 border-[#05070d] bg-cyan-300">
                <Droplets size={10} strokeWidth={3} className="text-slate-950" />
              </div>
            </div>
            <div>
              <p className="text-[15px] font-black leading-5 text-white">اقلیم‌ساز</p>
              <p className="text-[10px] text-slate-500">آزمایشگاه داده مصنوعی دما و رطوبت</p>
            </div>
          </div>

          <nav className="hidden items-center gap-2 md:flex">
            {steps.map((label, i) => {
              const n = i + 1;
              const done = n < step;
              const active = n === step;
              return (
                <div key={label} className="flex items-center gap-2">
                  <span
                    className={`tnum grid h-6 w-6 place-items-center rounded-full border text-[10px] font-bold transition-colors ${
                      done
                        ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300"
                        : active
                          ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
                          : "border-white/10 text-slate-600"
                    }`}
                  >
                    {done ? <Check size={11} /> : n}
                  </span>
                  <span className={`text-[11.5px] ${active ? "text-slate-100" : "text-slate-500"}`}>{label}</span>
                  {i < steps.length - 1 && <span className="mx-1 h-px w-6 bg-white/10" />}
                </div>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onPick} />

        <AnimatePresence mode="wait">
          {!parsed ? (
            /* ================= HERO ================= */
            <motion.section
              key="hero"
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -18 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
              className="pt-14 sm:pt-20"
            >
              <div className="mx-auto max-w-3xl text-center">
                <Chip tone="amber">
                  <Sparkles size={12} />
                  تولید داده مصنوعی سری‌های اقلیمی
                </Chip>
                <h1 className="mt-6 text-4xl font-black leading-[1.3] text-white sm:text-[52px] sm:leading-[1.25]">
                  از چند ستون،{" "}
                  <span className="bg-gradient-to-l from-amber-300 via-orange-300 to-rose-300 bg-clip-text text-transparent">
                    صدها ستون
                  </span>{" "}
                  واقع‌گرایانه بسازید
                </h1>
                <p className="mx-auto mt-5 max-w-2xl text-[13.5px] leading-8 text-slate-400">
                  فایل اکسل شامل دو شیت <b className="text-slate-200">temp</b> (دما) و{" "}
                  <b className="text-slate-200">humidity</b> (رطوبت) را بارگذاری کنید. اقلیم‌ساز الگوی هر ردیف و
                  رابطه‌ی دما↔رطوبت را از داده‌های شما یاد می‌گیرد و جفت‌های مصنوعی می‌سازد که{" "}
                  <b className="text-slate-200">سلول‌به‌سلول نزدیک</b> مقادیر شما و در همان بازه‌ی واقعی می‌مانند —
                  مثلاً کنار دمای ۲۶٫۲ درجه، رطوبتی نزدیک همان ۶۰٪ واقعی قرار می‌گیرد.
                </p>
              </div>

              <Glass
                className={`mx-auto mt-10 max-w-3xl p-1.5 transition-colors duration-300 ${dragging ? "border-amber-300/40" : ""}`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="بارگذاری فایل"
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={onZoneKey}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={`relative cursor-pointer rounded-[14px] border-2 border-dashed px-6 py-14 text-center transition-all duration-300 ${
                    dragging
                      ? "border-amber-300/70 bg-amber-300/[0.06]"
                      : "border-white/15 hover:border-white/30 hover:bg-white/[0.02]"
                  }`}
                >
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-amber-300/25 bg-gradient-to-br from-amber-400/15 to-cyan-400/10 text-amber-300">
                    {busy ? <Loader2 size={28} className="animate-spin" /> : <UploadCloud size={30} />}
                  </div>
                  <p className="mt-5 text-[15px] font-bold text-slate-100">فایل اکسل یا CSV را اینجا رها کنید</p>
                  <p className="mt-2 text-[12px] text-slate-500">
                    یا برای انتخاب فایل کلیک کنید — فرمت‌های xlsx ،xls و csv پشتیبانی می‌شوند
                  </p>
                  <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                    <Chip tone="amber">
                      <Thermometer size={11} />
                      شیت temp
                    </Chip>
                    <Chip tone="cyan">
                      <Droplets size={11} />
                      شیت humidity
                    </Chip>
                    <Chip>
                      <Table2 size={11} />
                      سرستون در ردیف نخست
                    </Chip>
                    <Chip tone="emerald">
                      <ShieldCheck size={11} />
                      پردازش کاملاً محلی
                    </Chip>
                  </div>
                </div>
              </Glass>

              <div className="mt-6 text-center">
                <GlowButton tone="ghost" onClick={useDemo}>
                  <FlaskConical size={15} />
                  آزمایش با داده نمونه (دو شیت temp و humidity)
                </GlowButton>
              </div>

              {error && (
                <p className="mx-auto mt-5 flex max-w-2xl items-center justify-center gap-2 rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-[12px] text-rose-200">
                  <AlertTriangle size={14} className="shrink-0" />
                  {error}
                </p>
              )}

              <div className="mx-auto mt-14 grid max-w-5xl gap-4 sm:grid-cols-3">
                {[
                  {
                    icon: Waves,
                    title: "حفظ الگوی ردیفی",
                    desc: "مقدار هر ستون جدید حول میانگین همان ردیف از ستون‌های پایه ساخته می‌شود؛ شکل منحنی زمانی دست‌نخورده باقی می‌ماند.",
                  },
                  {
                    icon: Link2,
                    title: "پیوند دما و رطوبت",
                    desc: "رابطه‌ی آماری دما↔رطوبت از داده‌های شما یاد گرفته می‌شود؛ هر رطوبت مصنوعی با دمای جفتِ خودش سازگار است.",
                  },
                  {
                    icon: Download,
                    title: "خروجی آماده اکسل",
                    desc: "ستون‌های اصلی و مصنوعی در دو شیت جداگانه (temp و humidity) قرار می‌گیرند و با یک کلیک دانلود می‌شوند.",
                  },
                ].map((f, i) => (
                  <motion.div
                    key={f.title}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 + i * 0.08, duration: 0.5 }}
                  >
                    <Glass className="h-full p-5 transition-colors duration-300 hover:border-white/[0.14]">
                      <div className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-300">
                        <f.icon size={17} />
                      </div>
                      <h3 className="mt-4 text-[13.5px] font-bold text-slate-100">{f.title}</h3>
                      <p className="mt-2 text-[11.5px] leading-6 text-slate-500">{f.desc}</p>
                    </Glass>
                  </motion.div>
                ))}
              </div>
            </motion.section>
          ) : (
            /* ================= WORKSPACE ================= */
            <motion.section
              key="workspace"
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
              className="pt-8"
            >
              {/* file bar */}
              <Glass className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-400/20 bg-amber-400/10">
                    <FileSpreadsheet size={18} className="text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <p dir="ltr" className="truncate text-[13px] font-bold text-slate-100">
                      {fileName}
                    </p>
                    {parsed.tempSheet && parsed.humiditySheet ? (
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        شیت‌های «<span dir="ltr">{parsed.tempSheet}</span>» و «
                        <span dir="ltr">{parsed.humiditySheet}</span>»
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-slate-500">تشخیص خودکار ستون‌ها بر اساس نام</p>
                    )}
                  </div>
                  <div className="mr-2 hidden items-center gap-2 sm:flex">
                    <Chip>
                      <span className="tnum">{fmt(parsed.rowCount, 0)}</span> ردیف
                    </Chip>
                    {parsed.temp.length > 0 && (
                      <Chip tone="amber">
                        <Thermometer size={11} />
                        <span className="tnum">{parsed.temp.length}</span> ستون دما
                      </Chip>
                    )}
                    {parsed.humidity.length > 0 && (
                      <Chip tone="cyan">
                        <Droplets size={11} />
                        <span className="tnum">{parsed.humidity.length}</span> ستون رطوبت
                      </Chip>
                    )}
                    {parsed.meta.length > 0 && (
                      <Chip>
                        <span className="tnum">{parsed.meta.length}</span> ستون تاریخ/متن (خوانده شد)
                      </Chip>
                    )}
                    {extended && (
                      <Chip tone="emerald">
                        تمدید به <span className="tnum">{days}</span> روز —{" "}
                        <span className="tnum">{fmt(targetRows, 0)}</span> ردیف
                      </Chip>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <GlowButton tone="ghost" onClick={() => inputRef.current?.click()}>
                    <RefreshCw size={14} />
                    تعویض فایل
                  </GlowButton>
                  <button
                    onClick={reset}
                    title="حذف فایل"
                    className="grid h-10 w-10 cursor-pointer place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400 transition hover:border-rose-400/40 hover:text-rose-300"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </Glass>

              <div className="mt-6 grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
                {/* ========== sidebar ========== */}
                <div className="self-start space-y-4 lg:sticky lg:top-24">
                  <Glass className="p-5">
                    <SectionTitle icon={SlidersHorizontal} title="تنظیمات تولید" sub="پارامترهای موتور شبیه‌سازی" />

                    <div className="mt-4 space-y-2">
                      {groups.map((g) => {
                        const M = KIND_META[g.kind];
                        return (
                          <div
                            key={g.kind}
                            className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
                          >
                            <span className="flex items-center gap-2 text-[12px] text-slate-300">
                              <M.icon size={14} className={M.text} />
                              {M.label}
                            </span>
                            <span className="tnum text-[11px] text-slate-500">
                              <span className="font-semibold text-slate-300">{g.cols.length}</span> پایه +{" "}
                              <span className="font-semibold text-emerald-300">{genCountFor(g.kind)}</span> مصنوعی
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {imbalance !== 0 && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-cyan-400/20 bg-cyan-400/10 px-2.5 py-2 text-[10.5px] leading-5 text-cyan-200">
                        <Check size={12} className="mt-0.5 shrink-0" />
                        متعادل‌سازی خودکار: چون فایل شما{" "}
                        {imbalance > 0
                          ? `دما ${fmt(Math.abs(imbalance), 0)} ستون بیشتر از رطوبت دارد`
                          : `رطوبت ${fmt(Math.abs(imbalance), 0)} ستون بیشتر از دما دارد`}
                        ، به گروه کمتر {fmt(Math.abs(imbalance), 0)} ستون اضافه می‌شود تا خروجی هر دو شیت دقیقاً
                        هم‌تعداد شود.
                      </p>
                    )}

                    <div className="mt-5 space-y-5">
                      <SliderRow
                        icon={Layers}
                        label="تعداد جفت مصنوعی (مبنا)"
                        value={count}
                        display={String(count)}
                        min={1}
                        max={200}
                        step={1}
                        onChange={setCount}
                      />
                      <SliderRow
                        icon={Wind}
                        label="فاصله از داده‌های اصلی"
                        value={noise}
                        display={`${Math.round(noise * 100)}٪`}
                        min={0.05}
                        max={1.5}
                        step={0.05}
                        onChange={setNoise}
                      />
                      <div className="-mt-3 flex flex-wrap gap-1.5">
                        {[
                          { l: "خیلی نزدیک", v: 0.15 },
                          { l: "نزدیک", v: 0.35 },
                          { l: "متعادل", v: 0.6 },
                          { l: "متنوع", v: 1 },
                        ].map((p) => (
                          <button
                            key={p.l}
                            onClick={() => setNoise(p.v)}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[10.5px] font-medium transition-all ${
                              noise === p.v
                                ? "border-amber-300/50 bg-amber-400/15 text-amber-200"
                                : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
                            }`}
                          >
                            {p.l}
                            <span className="tnum mr-1 text-[9.5px] opacity-70">{Math.round(p.v * 100)}٪</span>
                          </button>
                        ))}
                      </div>
                      <p className="-mt-2 text-[10.5px] leading-5 text-slate-500">
                        هر سلول مصنوعی از یکی از مقادیر واقعیِ همان ردیف مبنا می‌گیرد؛ این اسلایدر تعیین می‌کند
                        چقدر از آن فاصله بگیرد — کمتر یعنی نزدیک‌تر سلول‌به‌سلول.
                      </p>
                      <SliderRow
                        icon={Waves}
                        label="هموارسازی سری"
                        value={smooth}
                        display={`${Math.round(smooth * 100)}٪`}
                        min={0}
                        max={0.9}
                        step={0.05}
                        onChange={setSmooth}
                        hint="پیوستگی زمانی نویز (مدل AR(1))؛ مقدار بیشتر یعنی منحنی نرم‌تر و شبیه‌تر به سنسور واقعی."
                      />
                      <SliderRow
                        icon={Link2}
                        label="پیوند دما و رطوبت"
                        value={couple}
                        display={`${Math.round(couple * 100)}٪`}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={setCouple}
                        hint="چقدر رطوبتِ ساخته‌شده به دمای جفتِ خودش وابسته باشد؛ ۱۰۰٪ یعنی تطابق کامل با رابطه‌ی یادگرفته‌شده از فایل شما."
                      />
                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <label className="flex items-center gap-2 text-[12px] font-medium text-slate-300">
                            <Dices size={14} className="text-slate-500" />
                            بذر تصادفی (تکرارپذیری)
                          </label>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            dir="ltr"
                            type="number"
                            value={seed}
                            onChange={(e) => setSeed(Math.floor(Number(e.target.value) || 0))}
                            className="tnum w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[13px] text-slate-200 outline-none transition focus:border-amber-300/40 focus:bg-white/[0.07]"
                          />
                          <button
                            onClick={() => setSeed(Math.floor(Math.random() * 1_000_000_000))}
                            title="بذر تصادفی جدید"
                            className="grid h-9 w-10 shrink-0 cursor-pointer place-items-center rounded-lg border border-white/10 bg-white/5 text-slate-400 transition hover:border-amber-300/40 hover:text-amber-300"
                          >
                            <Dices size={15} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-center text-[11px] text-slate-400">
                      خروجی: <span className="tnum font-bold text-slate-200">{fmt(full?.rowCount ?? 0, 0)}</span> ردیف ×{" "}
                      <span className="tnum font-bold text-emerald-300">{fmt(outCols, 0)}</span> ستون
                    </div>

                    <GlowButton tone="warm" className="mt-4 w-full" onClick={runGenerate} disabled={busy}>
                      {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                      {gen ? "تولید مجدد ستون‌ها" : "تولید ستون‌های مصنوعی"}
                    </GlowButton>
                    <p className="mt-3 text-[10.5px] leading-5 text-slate-500">
                      روش: هر سلولِ مصنوعی از یکی از مقادیر واقعیِ همان ردیف مبنا می‌گیرد و اندکی جابه‌جا می‌شود؛
                      جفت دما↔رطوبت با رابطه‌ی یادگرفته‌شده هماهنگ می‌ماند و هیچ مقداری از بازه‌ی واقعیِ فایلِ
                      شما خارج نمی‌شود. با بذر ثابت، خروجی هر بار دقیقاً یکسان است.
                    </p>
                  </Glass>

                  <Glass className="p-5">
                    <SectionTitle icon={Clock} title="زمان‌بندی خروجی" sub="ستون زمان در فایل دانلودی" />

                    <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1">
                      {(["original", "generate"] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => setTimeMode(m)}
                          className={`cursor-pointer rounded-lg px-2 py-2 text-[11.5px] font-semibold transition-all ${
                            timeMode === m
                              ? "bg-gradient-to-l from-cyan-300 to-sky-300 text-slate-950 shadow-[0_6px_20px_-8px_rgba(80,200,255,0.6)]"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {m === "original" ? "زمانِ خودِ فایل" : "ساخت زمان جدید"}
                        </button>
                      ))}
                    </div>

                    {timeMode === "generate" ? (
                      <div className="mt-4 space-y-4">
                        <div>
                          <label className="mb-1.5 block text-[11.5px] font-medium text-slate-400">
                            زمان شروع (ردیف اول)
                          </label>
                          <input
                            type="datetime-local"
                            dir="ltr"
                            value={timeStart}
                            onChange={(e) => setTimeStart(e.target.value)}
                            className="tnum w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[12.5px] text-slate-200 outline-none transition [color-scheme:dark] focus:border-cyan-300/40 focus:bg-white/[0.07]"
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[11.5px] font-medium text-slate-400">
                            فاصلهٔ بین ردیف‌ها (interval)
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              dir="ltr"
                              min={1}
                              value={timeInterval}
                              onChange={(e) => setTimeInterval(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                              className="tnum w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[13px] text-slate-200 outline-none transition focus:border-cyan-300/40 focus:bg-white/[0.07]"
                            />
                            <div className="flex shrink-0 gap-0.5 rounded-lg border border-white/10 bg-white/[0.03] p-1">
                              {(["min", "hour"] as const).map((u) => (
                                <button
                                  key={u}
                                  onClick={() => setTimeUnit(u)}
                                  className={`cursor-pointer rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
                                    timeUnit === u ? "bg-cyan-300 text-slate-950" : "text-slate-400 hover:text-slate-200"
                                  }`}
                                >
                                  {u === "min" ? "دقیقه" : "ساعت"}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[11.5px] font-medium text-slate-400">
                            تعداد روز خروجی (تمدید داده)
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={0}
                            max={30}
                            value={days}
                            onChange={(e) => setDays(Math.max(0, Math.min(30, Math.floor(Number(e.target.value) || 0))))}
                            className="tnum w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[13px] text-slate-200 outline-none transition focus:border-cyan-300/40 focus:bg-white/[0.07]"
                          />
                          <p className="mt-1.5 text-[10.5px] leading-5 text-slate-500">
                            ۰ = به‌اندازه‌ی فایل (≈ <span className="tnum">{fmt(detectedDays)}</span> روز) • هر روز ={" "}
                            <span className="tnum">{rowsPerDay}</span> ردیف بر اساس بازه‌ی زمانی بالا
                          </p>
                          {extended && (
                            <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-2 text-[10.5px] leading-5 text-emerald-200">
                              <Check size={12} className="mt-0.5 shrink-0" />
                              روزهای فراتر از فایل: خودِ ستون‌های اصلی هم با الگوی روزانه + تغییرات ملایم
                              شبیه‌سازی می‌شوند و ستون‌های مصنوعی کل بازه را می‌پوشانند.
                            </p>
                          )}
                        </div>

                        {genTimeCol && full ? (
                          <div className="space-y-1 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[10.5px] leading-5 text-slate-400">
                            <div>
                              از <span className="tnum font-semibold text-slate-200">{String(genTimeCol.values[0])}</span>
                            </div>
                            <div>
                              تا{" "}
                              <span className="tnum font-semibold text-slate-200">
                                {String(genTimeCol.values[full.rowCount - 1])}
                              </span>
                            </div>
                            <div className="pt-0.5 text-slate-500">
                              <span className="tnum">{full.rowCount}</span> ردیف، هر{" "}
                              <span className="tnum">{timeInterval}</span> {timeUnit === "min" ? "دقیقه" : "ساعت"} →
                              بازه‌ی کلی: <span className="tnum">{durationText}</span>
                            </div>
                          </div>
                        ) : timeInvalid ? (
                          <p className="flex items-center gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/10 px-2.5 py-2 text-[10.5px] leading-5 text-amber-200">
                            <AlertTriangle size={12} className="shrink-0" />
                            زمان شروع معتبر نیست؛ تاریخ و ساعت را کامل انتخاب کنید.
                          </p>
                        ) : null}
                        <p className="text-[10.5px] leading-5 text-slate-500">
                          ستون‌های زمانیِ قبلی فایل در خروجی حذف و با این ستون جدید جایگزین می‌شوند.
                        </p>
                      </div>
                    ) : (
                      <p className="mt-4 text-[10.5px] leading-5 text-slate-500">
                        {parsed.meta.length > 0
                          ? `ستون‌های «${parsed.meta.map((m) => m.name).join("»، «")}» از فایل شما همان‌طور که هست در خروجی می‌آیند.`
                          : "در فایل شما ستون زمانی پیدا نشد؛ با انتخاب «ساخت زمان جدید» می‌توانید یک ستون زمان با فاصلهٔ دلخواه بسازید."}
                      </p>
                    )}
                  </Glass>

                  {pairInfo && (
                    <Glass className="p-4">
                      <div className="flex items-center gap-2 text-[12px] font-bold text-slate-200">
                        <Link2 size={14} className="text-cyan-300" />
                        رابطه‌ی یادگرفته‌شده از فایل شما
                      </div>
                      <p className="mt-2 text-[11.5px] leading-6 text-slate-400">
                        به‌ازای هر <b>۱ درجهٔ</b> افزایش دما، رطوبت به‌طور میانگین{" "}
                        <span className="tnum font-bold text-slate-200" dir="ltr">
                          {fmt(Math.abs(pairInfo.coupling.b), 2)}٪
                        </span>{" "}
                        {pairInfo.coupling.b < 0 ? "کاهش" : "افزایش"} می‌یابد.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Chip tone="cyan">
                          <span dir="ltr">R² = {pairInfo.coupling.r2.toFixed(2)}</span>
                        </Chip>
                        {pairInfo.coupling.r2 < 0.05 && <Chip tone="amber">رابطه‌ی خطی ضعیف — رطوبت تقریباً مستقل می‌شود</Chip>}
                      </div>
                      <p className="mt-2 text-[10.5px] leading-5 text-slate-500">
                        جفت‌های مصنوعی با همین شیب و پراکندگی باقی‌مانده ساخته می‌شوند.
                      </p>
                    </Glass>
                  )}

                  {gen && (
                    <Glass className="p-5">
                      <SectionTitle
                        icon={Download}
                        title="دریافت خروجی"
                        sub={`${fmt(gen.all.length, 0)} ستون مصنوعی در ${fmt(gen.ms, 0)} میلی‌ثانیه ساخته شد`}
                      />
                      {stale && (
                        <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/10 px-2.5 py-2 text-[10.5px] leading-5 text-amber-200">
                          <AlertTriangle size={12} className="shrink-0" />
                          تنظیمات پس از آخرین تولید تغییر کرده؛ برای اعمال، «تولید مجدد» را بزنید.
                        </p>
                      )}
                      <div className="mt-4 space-y-2.5">
                        <GlowButton
                          tone="cool"
                          className="w-full"
                          onClick={() =>
                            full &&
                            exportXlsx("climate-synthetic.xlsx", full, { ...gen.byKind, all: gen.all }, metaOut)
                          }
                        >
                          <FileSpreadsheet size={15} />
                          دانلود اکسل (دو شیت)
                        </GlowButton>
                        <GlowButton
                          tone="ghost"
                          className="w-full"
                          onClick={() =>
                            full &&
                            exportCsv("climate-synthetic.csv", full, { ...gen.byKind, all: gen.all }, metaOut)
                          }
                        >
                          <Download size={15} />
                          دانلود CSV (یک فایل)
                        </GlowButton>
                      </div>
                    </Glass>
                  )}
                </div>

                {/* ========== main column ========== */}
                <div className="min-w-0 space-y-6">
                  {gen && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                      {gen.perKind.temp?.orig && gen.perKind.temp.gen && (
                        <>
                          <StatCompare
                            icon={Sigma}
                            label="میانگین دما"
                            from={gen.perKind.temp.orig.mean}
                            to={gen.perKind.temp.gen.mean}
                          />
                          <StatCompare
                            icon={Activity}
                            label="انحراف معیار دما"
                            from={gen.perKind.temp.orig.std}
                            to={gen.perKind.temp.gen.std}
                          />
                        </>
                      )}
                      {gen.perKind.humidity?.orig && gen.perKind.humidity.gen && (
                        <>
                          <StatCompare
                            icon={Droplets}
                            label="میانگین رطوبت"
                            from={gen.perKind.humidity.orig.mean}
                            to={gen.perKind.humidity.gen.mean}
                          />
                          <StatCompare
                            icon={Waves}
                            label="انحراف معیار رطوبت"
                            from={gen.perKind.humidity.orig.std}
                            to={gen.perKind.humidity.gen.std}
                          />
                        </>
                      )}
                      {gen.origPairCorr !== null && gen.genPairCorr !== null && (
                        <Glass className="col-span-2 p-4 sm:col-span-1">
                          <div className="flex items-center gap-2 text-slate-500">
                            <Link2 size={13} />
                            <span className="text-[11px]">همبستگی جفت دما×رطوبت</span>
                          </div>
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div>
                              <div className="text-[10px] text-slate-500">اصلی</div>
                              <div className="tnum mt-0.5 text-[15px] font-semibold text-slate-300" dir="ltr">
                                {gen.origPairCorr.toFixed(2)}
                              </div>
                            </div>
                            <ArrowLeft size={15} className="text-slate-600" />
                            <div className="text-left">
                              <div className="text-[10px] text-slate-500">مصنوعی</div>
                              <div className="tnum mt-0.5 text-[15px] font-bold text-cyan-300" dir="ltr">
                                {gen.genPairCorr.toFixed(2)}
                              </div>
                            </div>
                          </div>
                        </Glass>
                      )}
                    </div>
                  )}

                  {pairInfo && (
                    <Glass className="p-5">
                      <SectionTitle
                        icon={Link2}
                        title="هم‌خوانی جفت دما × رطوبت"
                        sub="هر نقطه یک ردیف است؛ ابر مصنوعی باید روی همان الگوی اصلی بنشیند — نزدیک هر دمای مشخص، رطوبت مشخص."
                      />
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-white/[0.05] pb-3">
                        <Chip>
                          <span className="h-2 w-2 rounded-full" style={{ background: ORIG_SCATTER }} />
                          داده‌های اصلی
                          <span className="tnum" dir="ltr">
                            (r = {pairInfo.coupling.r.toFixed(2)})
                          </span>
                        </Chip>
                        {genScatterPts && gen?.genPairCorr !== null && gen?.genPairCorr !== undefined && (
                          <Chip tone="emerald">
                            <span className="h-2 w-2 rounded-full" style={{ background: GEN_COLOR }} />
                            جفت‌های مصنوعی
                            <span className="tnum" dir="ltr">
                              (r̄ = {gen.genPairCorr.toFixed(2)})
                            </span>
                          </Chip>
                        )}
                        <Chip>خط رابطه‌ی یادگرفته‌شده</Chip>
                      </div>
                      <div className="mt-2">
                        <ScatterChart
                          original={{ label: "اصلی", color: ORIG_SCATTER, pts: pairInfo.pts, opacity: 0.34, r: 2.7 }}
                          generated={
                            genScatterPts
                              ? { label: "مصنوعی", color: GEN_COLOR, pts: genScatterPts, opacity: 0.36, r: 2.3 }
                              : null
                          }
                          line={{ a: pairInfo.coupling.a, b: pairInfo.coupling.b }}
                          height={290}
                        />
                      </div>
                    </Glass>
                  )}

                  {groups.map((g) => (
                    <GroupChartCard key={g.kind} view={g} gen={gen?.byKind[g.kind]} />
                  ))}

                  {table && (
                    <Glass className="p-5">
                      <SectionTitle
                        icon={Table2}
                        title="پیش‌نمایش داده‌ها"
                        sub={`۱۲ ردیف نخست از ${fmt(full?.rowCount ?? 0, 0)} ردیف • خروجی کامل ${fmt(outCols, 0)} ستون دارد`}
                      />
                      <div className="pretty-scroll mt-4 overflow-x-auto rounded-xl border border-white/[0.06]">
                        <table className="w-full min-w-[760px] border-collapse text-[12px]">
                          <thead>
                            <tr className="bg-[#0a0f1a]">
                              <th className="border-b border-white/[0.07] px-3 py-2.5 text-right text-[10px] font-medium text-slate-600">
                                #
                              </th>
                              {table.cols.map((c) => (
                                <th
                                  key={c.key}
                                  className="border-b border-white/[0.07] px-3 py-2.5 text-right font-semibold text-slate-300"
                                >
                                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                                    <span className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT[c.tone]}`} />
                                    {c.label}
                                    {c.tone === "gen" && (
                                      <span className="rounded bg-emerald-400/10 px-1 py-px text-[9px] font-bold text-emerald-300">
                                        مصنوعی
                                      </span>
                                    )}
                                  </span>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {Array.from({ length: table.rows }, (_, i) => (
                              <tr key={i} className="transition-colors odd:bg-white/[0.015] hover:bg-white/[0.04]">
                                <td className="tnum border-b border-white/[0.04] px-3 py-2 text-[10px] text-slate-600">
                                  {i + 1}
                                </td>
                                {table.cols.map((c) => {
                                  const v = c.values[i];
                                  return (
                                    <td
                                      key={c.key}
                                      className={`tnum whitespace-nowrap border-b border-white/[0.04] px-3 py-2 ${
                                        c.tone === "gen" ? "text-emerald-200/90" : "text-slate-300"
                                      }`}
                                    >
                                      {v === null || v === undefined ? (
                                        <span className="text-slate-700">—</span>
                                      ) : typeof v === "number" ? (
                                        fmt(v, 2)
                                      ) : (
                                        String(v)
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-3 text-[10.5px] text-slate-600">
                        فقط بخشی از ستون‌ها نمایش داده می‌شود؛ برای داده کامل، خروجی را دانلود کنید.
                      </p>
                    </Glass>
                  )}
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      <footer className="relative z-10 border-t border-white/[0.05] py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 text-[11px] text-slate-600">
          <span>اقلیم‌ساز — آزمایشگاه داده مصنوعی دما و رطوبت</span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={13} />
            تمام پردازش‌ها در مرورگر شما انجام می‌شود؛ هیچ داده‌ای به جایی ارسال نمی‌شود.
          </span>
        </div>
      </footer>
    </div>
  );
}
