import * as XLSX from "xlsx";

/* ================= types ================= */

export type ColKind = "temp" | "humidity" | "other";

export interface Stats {
  n: number;
  mean: number;
  std: number;
  min: number;
  max: number;
}

export interface ColumnData {
  index: number;
  name: string;
  kind: ColKind;
  sheet: string;
  values: (number | null)[];
  stats: Stats | null;
}

export interface MetaColumn {
  index: number;
  name: string;
  values: (string | number | null)[];
}

export interface ParsedWorkbook {
  rowCount: number;
  meta: MetaColumn[];
  temp: ColumnData[];
  humidity: ColumnData[];
  other: ColumnData[];
  tempSheet?: string;
  humiditySheet?: string;
}

export interface RowProfile {
  mean: number[];
  std: number[];
  min: number[];
  max: number[];
}

/** رابطه خطی یادگرفته‌شده: humidity ≈ a + b × temp */
export interface Coupling {
  a: number;
  b: number;
  r: number;
  r2: number;
  residStd: number;
}

export interface GenColumn {
  name: string;
  kind: ColKind;
  values: number[];
  stats: Stats;
  corr: number;
}

export interface GenOptions {
  count: number;
  noise: number;
  smooth: number;
  couple: number;
  seed: number;
}

export interface GenBundle {
  temp?: GenColumn[];
  humidity?: GenColumn[];
  other?: GenColumn[];
  all: GenColumn[];
}

/* ================= RNG ================= */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* ================= statistics ================= */

export function computeStats(values: (number | null)[]): Stats | null {
  let n = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v === null || !Number.isFinite(v)) continue;
    n++;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (n === 0) return null;
  const mean = sum / n;
  let ss = 0;
  for (const v of values) {
    if (v === null || !Number.isFinite(v)) continue;
    const d = v - mean;
    ss += d * d;
  }
  const std = Math.sqrt(ss / Math.max(1, n - 1));
  return { n, mean, std, min, max };
}

export function pooledStats(items: { stats: Stats | null }[]): Stats | null {
  const valid = items.map((i) => i.stats).filter((s): s is Stats => s !== null);
  if (!valid.length) return null;
  const mean = valid.reduce((s, v) => s + v.mean, 0) / valid.length;
  const std = valid.reduce((s, v) => s + v.std, 0) / valid.length;
  let min = Infinity;
  let max = -Infinity;
  for (const v of valid) {
    if (v.min < min) min = v.min;
    if (v.max > max) max = v.max;
  }
  return { n: valid.reduce((s, v) => s + v.n, 0), mean, std, min, max };
}

export function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 3) return 0;
  let sa = 0;
  let sb = 0;
  for (let i = 0; i < n; i++) {
    sa += a[i];
    sb += b[i];
  }
  const ma = sa / n;
  const mb = sb / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  if (da === 0 || db === 0) return 0;
  return num / Math.sqrt(da * db);
}

/* ================= detection ================= */

export function detectKind(name: string): ColKind {
  const s = name.toLowerCase();
  if (/دما|temp|°|درجه|t_in|t_out/.test(s)) return "temp";
  if (/رطوب|hum|\brh\b|moist/.test(s)) return "humidity";
  return "other";
}

function sheetKind(name: string): ColKind | null {
  const s = name.toLowerCase();
  if (/temp|دما/.test(s)) return "temp";
  if (/hum|رطوب/.test(s)) return "humidity";
  return null;
}

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function normalizeDigits(s: string): string {
  return s.replace(/[۰-۹٠-٩]/g, (ch) => {
    const fa = FA_DIGITS.indexOf(ch);
    if (fa >= 0) return String(fa);
    const ar = AR_DIGITS.indexOf(ch);
    return ar >= 0 ? String(ar) : ch;
  });
}

function coerceNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const s = normalizeDigits(v)
      .replace(/[,\s٪%]/g, "")
      .replace("−", "-");
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/* ---------- date handling ---------- */

/** سرستون‌هایی که همیشه متادیتا هستند، حتی اگر محتوایشان عددی باشد */
const META_NAME_RE =
  /تاریخ|date|زمان|time|ساعت|hour|ردیف|شماره|\bindex\b|\bidx\b|\brow\b|^no\.?$|^#$|datetime|timestamp/i;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** قالب خوانا برای سلول‌های تاریخی اکسل */
export function formatDate(d: Date): string {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return String(d);
  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  // فقط زمان (سلول‌های ساعتِ اکسل سال ۱۹۰۰ دارند)
  if (d.getFullYear() < 1950) return time;
  const date = `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
  return d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0
    ? date
    : `${date} ${time}`;
}

/** تبدیل عدد سریال اکسل به متن تاریخ، اگر منطقی باشد */
function serialToText(n: number): string | null {
  if (!Number.isFinite(n)) return null;
  // فقط ساعت (کسری از روز)
  if (n > 0 && n < 1) {
    const mins = Math.round(n * 24 * 60);
    return `${pad2(Math.floor(mins / 60) % 24)}:${pad2(mins % 60)}`;
  }
  // محدوده‌ی سال‌های ۱۹۵۴ تا ۲۱۵۰
  if (n < 20000 || n > 90000) return null;
  const d = new Date(Math.round((n - 25569) * 86400000));
  return Number.isNaN(d.getTime()) ? null : formatDate(d);
}

/* ================= parsing ================= */

interface RawCol {
  index: number;
  name: string;
  values: (number | null)[];
}

interface SheetParsed {
  name: string;
  num: RawCol[];
  meta: MetaColumn[];
  rowCount: number;
}

function parseSheet(ws: XLSX.WorkSheet, name: string): SheetParsed | null {
  const aoa = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: null,
    raw: true,
  }) as (string | number | Date | null)[][];

  let headerIdx = 0;
  while (headerIdx < aoa.length) {
    const row = aoa[headerIdx] ?? [];
    if (row.filter((c) => c !== null && c !== "").length >= 1) break;
    headerIdx++;
  }
  if (headerIdx >= aoa.length) return null;

  const headerRow = aoa[headerIdx] ?? [];
  const colCount = Math.max(headerRow.length, 1);
  const headers: string[] = [];
  for (let c = 0; c < colCount; c++) {
    const v = headerRow[c];
    headers.push(v === null || v === "" || v === undefined ? `ستون ${c + 1}` : String(v));
  }

  const body = aoa
    .slice(headerIdx + 1)
    .filter((r) => r && r.some((c) => c !== null && c !== ""));
  const rowCount = body.length;
  if (rowCount === 0) return null;

  const num: RawCol[] = [];
  const meta: MetaColumn[] = [];
  for (let c = 0; c < colCount; c++) {
    const metaByName = META_NAME_RE.test(headers[c]);
    const rawNums = new Array<number | null>(rowCount);
    let nonEmpty = 0;
    let numeric = 0;
    let dateCells = 0;
    for (let r = 0; r < rowCount; r++) {
      const cell = body[r][c] ?? null;
      if (cell === null || cell === "") continue;
      nonEmpty++;
      if (cell instanceof Date) {
        dateCells++;
        continue;
      }
      const n = coerceNumber(cell);
      rawNums[r] = n;
      if (n !== null) numeric++;
    }
    const ratio = nonEmpty === 0 ? 0 : numeric / nonEmpty;
    // ستون عددی فقط اگر: تاریخچه/متادیتا نباشد، سلول تاریخ نداشته باشد و عمدتاً عددی باشد
    if (!metaByName && dateCells === 0 && numeric >= 3 && ratio >= 0.6) {
      num.push({ index: c, name: headers[c], values: rawNums });
    } else {
      const vals = new Array<string | number | null>(rowCount);
      for (let r = 0; r < rowCount; r++) {
        const cell = body[r][c] ?? null;
        if (cell instanceof Date) {
          vals[r] = formatDate(cell);
        } else if (typeof cell === "number" && (metaByName || dateCells > 0)) {
          // عددهای سریالِ ستون‌های تاریخی به متن خوانا تبدیل می‌شوند
          vals[r] = serialToText(cell) ?? cell;
        } else {
          vals[r] = cell === "" ? null : cell;
        }
      }
      meta.push({ index: c, name: headers[c], values: vals });
    }
  }
  return { name, num, meta, rowCount };
}

export async function parseSpreadsheet(file: File): Promise<ParsedWorkbook> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });

  const sheets: SheetParsed[] = [];
  for (const sname of wb.SheetNames) {
    const sp = parseSheet(wb.Sheets[sname], sname);
    if (sp) sheets.push(sp);
  }
  if (!sheets.length) throw new Error("empty-sheet");
  const totalNumeric = sheets.reduce((s, p) => s + p.num.length, 0);
  if (!totalNumeric) throw new Error("no-numeric-columns");

  const useSheetNames = sheets.some((p) => sheetKind(p.name) !== null);
  const rowCount = Math.min(...sheets.map((s) => s.rowCount));

  const temp: ColumnData[] = [];
  const humidity: ColumnData[] = [];
  const other: ColumnData[] = [];
  let tempSheet: string | undefined;
  let humiditySheet: string | undefined;
  let meta: MetaColumn[] = [];
  let metaSheetName = "";

  const considerMeta = (sp: SheetParsed) => {
    if (!meta.length && sp.meta.length) {
      meta = sp.meta.map((m) => ({ ...m, values: m.values.slice(0, rowCount) }));
      metaSheetName = sp.name;
    }
  };

  for (const sp of sheets) {
    const sKind = useSheetNames ? (sheetKind(sp.name) ?? "other") : null;
    if (sKind === "temp" && !tempSheet) tempSheet = sp.name;
    if (sKind === "humidity" && !humiditySheet) humiditySheet = sp.name;

    for (const rc of sp.num) {
      const kind: ColKind = sKind ?? detectKind(rc.name);
      const trim = rc.values.slice(0, rowCount);
      const col: ColumnData = {
        index: rc.index,
        name: rc.name,
        kind,
        sheet: sp.name,
        values: trim,
        stats: computeStats(trim),
      };
      if (kind === "temp") temp.push(col);
      else if (kind === "humidity") humidity.push(col);
      else other.push(col);
      if (sKind === "temp" && !tempSheet) tempSheet = sp.name;
    }
    // اولویت متن (زمان/تاریخ) با شیت دماست
    if (sKind === "temp") considerMeta(sp);
  }
  if (!meta.length) {
    for (const sp of sheets) considerMeta(sp);
  }
  void metaSheetName;

  return { rowCount, meta, temp, humidity, other, tempSheet, humiditySheet };
}

/* ================= row profile ================= */

export function rowProfile(cols: { values: (number | null)[] }[], rowCount: number): RowProfile {
  const sum = new Float64Array(rowCount);
  const cnt = new Float64Array(rowCount);
  const min = new Float64Array(rowCount).fill(Infinity);
  const max = new Float64Array(rowCount).fill(-Infinity);

  for (const col of cols) {
    const vs = col.values;
    for (let i = 0; i < rowCount; i++) {
      const v = vs[i];
      if (v === null || v === undefined) continue;
      sum[i] += v;
      cnt[i] += 1;
      if (v < min[i]) min[i] = v;
      if (v > max[i]) max[i] = v;
    }
  }

  const mean = new Array<number>(rowCount);
  for (let i = 0; i < rowCount; i++) mean[i] = cnt[i] > 0 ? sum[i] / cnt[i] : 0;

  let gSum = 0;
  let gN = 0;
  for (let i = 0; i < rowCount; i++) {
    if (cnt[i] > 0) {
      gSum += mean[i];
      gN++;
    }
  }
  const gMean = gN > 0 ? gSum / gN : 0;
  let gMin = Infinity;
  let gMax = -Infinity;
  for (let i = 0; i < rowCount; i++) {
    if (cnt[i] === 0) continue;
    if (min[i] < gMin) gMin = min[i];
    if (max[i] > gMax) gMax = max[i];
  }
  if (!Number.isFinite(gMin)) gMin = 0;
  if (!Number.isFinite(gMax)) gMax = 1;

  for (let i = 0; i < rowCount; i++) {
    if (cnt[i] === 0) {
      mean[i] = gMean;
      min[i] = gMin;
      max[i] = gMax;
    }
  }

  const ss = new Float64Array(rowCount);
  for (const col of cols) {
    const vs = col.values;
    for (let i = 0; i < rowCount; i++) {
      const v = vs[i];
      if (v === null || v === undefined) continue;
      const d = v - mean[i];
      ss[i] += d * d;
    }
  }
  const std = new Array<number>(rowCount);
  for (let i = 0; i < rowCount; i++) {
    std[i] = cnt[i] > 1 ? Math.sqrt(ss[i] / (cnt[i] - 1)) : 0;
  }

  return { mean, std, min: Array.from(min), max: Array.from(max) };
}

function flatCols(cols: { values: (number | null)[] }[]): (number | null)[] {
  const out: (number | null)[] = [];
  for (const c of cols) for (const v of c.values) out.push(v);
  return out;
}

/* ================= coupling (temp → humidity) ================= */

export function learnCoupling(tMean: number[], hMean: number[]): Coupling {
  const n = Math.min(tMean.length, hMean.length);
  if (n < 3) return { a: 0, b: 0, r: 0, r2: 0, residStd: 0 };

  let st = 0;
  let sh = 0;
  for (let i = 0; i < n; i++) {
    st += tMean[i];
    sh += hMean[i];
  }
  const mt = st / n;
  const mh = sh / n;
  let cov = 0;
  let vt = 0;
  let vh = 0;
  for (let i = 0; i < n; i++) {
    const dt = tMean[i] - mt;
    const dh = hMean[i] - mh;
    cov += dt * dh;
    vt += dt * dt;
    vh += dh * dh;
  }
  if (vt < 1e-12 || vh < 1e-12) {
    return { a: mh, b: 0, r: 0, r2: 0, residStd: Math.sqrt(vh / n) };
  }
  const b = cov / vt;
  const a = mh - b * mt;
  const r = cov / Math.sqrt(vt * vh);
  let rs = 0;
  for (let i = 0; i < n; i++) {
    const e = hMean[i] - (a + b * tMean[i]);
    rs += e * e;
  }
  return { a, b, r, r2: r * r, residStd: Math.sqrt(rs / n) };
}

/* ================= generation ================= */

/**
 * تولید مستقل برای یک گروه — هر سلول مصنوعی از یکی از مقادیر واقعیِ
 * همان ردیف مبنا می‌گیرد (نزدیکی سلول‌به‌سلول) و فقط یک جابه‌جایی
 * کوچکِ هموارشده روی آن اعمال می‌شود.
 */
export function generateForGroup(
  cols: ColumnData[],
  rowCount: number,
  opts: GenOptions,
  nameBase: string,
): GenColumn[] {
  const profile = rowProfile(cols, rowCount);
  const pooled = computeStats(flatCols(cols)) ?? { n: 0, mean: 0, std: 1, min: 0, max: 1 };
  const baseSigma = Math.max(pooled.std, 0.001);
  const clamp = (v: number) => Math.min(pooled.max, Math.max(pooled.min, v));

  const rho = Math.min(0.95, Math.max(0, opts.smooth));
  const amp = Math.sqrt(Math.max(0, 1 - rho * rho));

  const out: GenColumn[] = [];
  for (let k = 0; k < opts.count; k++) {
    const rng = mulberry32((opts.seed + Math.imul(k + 1, 1013904223)) >>> 0);
    const values = new Array<number>(rowCount);
    let prev = gaussian(rng);
    for (let i = 0; i < rowCount; i++) {
      if (i > 0) prev = rho * prev + amp * gaussian(rng);
      const src = cols[(rng() * cols.length) | 0].values[i];
      const anchor = src === null || src === undefined ? profile.mean[i] : src;
      const s = Math.max(profile.std[i] * 0.6, baseSigma * 0.05, 0.01);
      values[i] = Math.round(clamp(anchor + prev * s * opts.noise) * 10) / 10;
    }
    const stats = computeStats(values) as Stats;
    out.push({
      name: `${nameBase}${k + 1}`,
      kind: cols[0]?.kind ?? "other",
      values,
      stats,
      corr: pearson(values, profile.mean),
    });
  }
  return out;
}

export interface JointResult {
  temp: GenColumn[];
  humidity: GenColumn[];
  coupling: Coupling;
  origCorr: number;
  genCorr: number;
}

/**
 * تولید جفت‌های هماهنگ دما × رطوبت — مدل مبنا + جابه‌جایی:
 * هر سلولِ دما از یکی از مقادیر واقعیِ همان ردیف انتخاب می‌شود و با نویزِ
 * کوچکِ هموارشده جابه‌جا می‌شود (نزدیکی سلول‌به‌سلول). رطوبتِ جفت نیز
 * سهمی از انحراف دمای خودش می‌گیرد (رابطه‌ی خطیِ یادگرفته‌شده از فایل)
 * و سهم مستقلش با اسلایدر «پیوند» کنترل می‌شود. همه‌ی مقادیر داخل
 * بازه‌ی واقعی داده‌های ورودی باقی می‌مانند.
 */
export function generateJoint(
  tempCols: ColumnData[],
  humCols: ColumnData[],
  rowCount: number,
  opts: GenOptions & { countT?: number; countH?: number },
): JointResult {
  const tP = rowProfile(tempCols, rowCount);
  const hP = rowProfile(humCols, rowCount);
  const tPool = computeStats(flatCols(tempCols)) ?? { n: 0, mean: 0, std: 1, min: 0, max: 1 };
  const hPool = computeStats(flatCols(humCols)) ?? { n: 0, mean: 0, std: 1, min: 0, max: 1 };
  const coupling = learnCoupling(tP.mean, hP.mean);
  const origCorr = pearson(tP.mean, hP.mean);

  const clampT = (v: number) => Math.min(tPool.max, Math.max(tPool.min, v));
  const clampH = (v: number) => Math.min(hPool.max, Math.max(hPool.min, v));
  const tBase = Math.max(tPool.std, 0.001);
  const hBase = Math.max(hPool.std, 0.001);

  const rho = Math.min(0.95, Math.max(0, opts.smooth));
  const amp = Math.sqrt(Math.max(0, 1 - rho * rho));
  const couple = Math.min(1, Math.max(0, opts.couple));
  const indepW = Math.sqrt(Math.max(0, 1 - couple));

  const countT = opts.countT ?? opts.count;
  const countH = opts.countH ?? opts.count;
  const loops = Math.max(countT, countH);
  const paired = Math.max(1, Math.min(countT, countH));

  const temp: GenColumn[] = [];
  const humidity: GenColumn[] = [];
  let corrSum = 0;

  for (let k = 0; k < loops; k++) {
    /* --- دما: مبنا از سلول‌های واقعی همان ردیف --- */
    let tv: number[] | null = null;
    if (k < countT) {
      const rngT = mulberry32((opts.seed + Math.imul(k + 1, 1013904223)) >>> 0);
      tv = new Array<number>(rowCount);
      let prevT = gaussian(rngT);
      for (let i = 0; i < rowCount; i++) {
        if (i > 0) prevT = rho * prevT + amp * gaussian(rngT);
        const src = tempCols[(rngT() * tempCols.length) | 0].values[i];
        const anchor = src === null || src === undefined ? tP.mean[i] : src;
        const s = Math.max(tP.std[i] * 0.6, tBase * 0.05, 0.01);
        tv[i] = Math.round(clampT(anchor + prevT * s * opts.noise) * 10) / 10;
      }
      temp.push({
        name: `temp${k + 1}`,
        kind: "temp",
        values: tv,
        stats: computeStats(tv) as Stats,
        corr: pearson(tv, tP.mean),
      });
    }

    /* --- رطوبتِ جفت: سهم همراه با دما + سهم مستقلِ کوچک --- */
    if (k < countH) {
      const seed2 = (((opts.seed ^ 0x9e3779b9) >>> 0) + Math.imul(k + 1, 2654435761)) >>> 0;
      const rngH = mulberry32(seed2);
      const hv = new Array<number>(rowCount);
      let prevH = gaussian(rngH);
      for (let i = 0; i < rowCount; i++) {
        if (i > 0) prevH = rho * prevH + amp * gaussian(rngH);
        const src = humCols[(rngH() * humCols.length) | 0].values[i];
        const anchorDev = src === null || src === undefined ? 0 : src - hP.mean[i];
        const deltaT = tv !== null ? tv[i] - tP.mean[i] : 0;
        const s = Math.max(hP.std[i] * 0.5, hBase * 0.04, 0.01);
        hv[i] = Math.round(
          clampH(
            hP.mean[i] +
              couple * coupling.b * deltaT +
              indepW * anchorDev +
              prevH * s * opts.noise * indepW,
          ) * 10,
        ) / 10;
      }
      humidity.push({
        name: `hum${k + 1}`,
        kind: "humidity",
        values: hv,
        stats: computeStats(hv) as Stats,
        corr: pearson(hv, hP.mean),
      });

      if (tv !== null) corrSum += pearson(tv, hv);
    }
  }

  return {
    temp,
    humidity,
    coupling,
    origCorr,
    genCorr: corrSum / paired,
  };
}

/* ================= day extension ================= */

/**
 * تمدید داده‌ها به چند روز: برای ردیف‌های فراتر از طول فایل، الگوی روزانه‌ی
 * ستون‌های اصلی تکرار می‌شود و با یک دریفت ملایمِ هموارشده، نسخه‌ی شبیه‌سازی‌شده‌ی
 * همان روز ساخته می‌شود (خودِ روزهای ابتدایی دست‌نخورده می‌مانند).
 */
function extendColumns(
  cols: ColumnData[],
  sourceRows: number,
  targetRows: number,
  seed: number,
): ColumnData[] {
  if (targetRows <= sourceRows || !cols.length) return cols;
  const profile = rowProfile(cols, sourceRows);
  const pooled = computeStats(flatCols(cols)) ?? { n: 0, mean: 0, std: 1, min: 0, max: 1 };
  const clamp = (v: number) => Math.min(pooled.max, Math.max(pooled.min, v));
  return cols.map((c, k) => {
    const rng = mulberry32((seed + Math.imul(k + 1, 2971215073)) >>> 0);
    const vals = new Array<number | null>(targetRows);
    let prev = gaussian(rng);
    for (let i = 0; i < targetRows; i++) {
      if (i < sourceRows) {
        vals[i] = c.values[i] ?? null;
        continue;
      }
      prev = 0.5 * prev + Math.sqrt(0.75) * gaussian(rng);
      const j = i % sourceRows;
      const src = c.values[j];
      const base = src === null || src === undefined ? profile.mean[j] : src;
      const s = Math.max(profile.std[j] * 0.3, 0.02);
      vals[i] = Math.round(clamp(base + prev * s) * 10) / 10;
    }
    return { ...c, values: vals, stats: computeStats(vals) };
  });
}

export function extendWorkbook(wb: ParsedWorkbook, targetRows: number, seed: number): ParsedWorkbook {
  if (targetRows <= wb.rowCount) return wb;
  const src = wb.rowCount;
  const meta: MetaColumn[] = wb.meta.map((m) => {
    const vals = new Array<string | number | null>(targetRows);
    for (let i = 0; i < targetRows; i++) vals[i] = m.values[i % src];
    return { ...m, values: vals };
  });
  return {
    rowCount: targetRows,
    meta,
    temp: extendColumns(wb.temp, src, targetRows, (seed ^ 0x9e3779b9) >>> 0),
    humidity: extendColumns(wb.humidity, src, targetRows, (seed ^ 0x85ebca6b) >>> 0),
    other: extendColumns(wb.other, src, targetRows, (seed ^ 0xc2b2ae35) >>> 0),
    tempSheet: wb.tempSheet,
    humiditySheet: wb.humiditySheet,
  };
}

/* ================= output time column ================= */

export function isMetaName(name: string): boolean {
  return META_NAME_RE.test(name);
}

/** ساخت ستون زمان با بازه‌ی دلخواه: زمان شروع + گام ثابت برای هر ردیف */
export function buildTimeColumn(
  rowCount: number,
  startISO: string,
  intervalMinutes: number,
): MetaColumn | null {
  const start = new Date(startISO);
  if (Number.isNaN(start.getTime()) || !Number.isFinite(intervalMinutes) || intervalMinutes <= 0)
    return null;
  const withTime = intervalMinutes < 1440; // بازه‌های زیر یک روز همیشه ساعت را هم نشان می‌دهند
  const values: (string | number | null)[] = new Array(rowCount);
  for (let i = 0; i < rowCount; i++) {
    const d = new Date(start.getTime() + i * intervalMinutes * 60000);
    const date = `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
    values[i] = withTime ? `${date} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : date;
  }
  return { index: -1, name: "زمان", values };
}

/** متادیتای خروجی: ستون زمانِ ساخته‌شده جایگزین ستون‌های زمانیِ فایل می‌شود */
export function effectiveMeta(wb: ParsedWorkbook, timeCol: MetaColumn | null): MetaColumn[] {
  if (!timeCol) return wb.meta;
  return [timeCol, ...wb.meta.filter((m) => !isMetaName(m.name))];
}

/* ================= export ================= */

function sheetAOA(
  meta: MetaColumn[],
  orig: ColumnData[],
  gen: GenColumn[] | undefined,
  rowCount: number,
): (string | number | null)[][] {
  const header = [
    ...meta.map((c) => c.name),
    ...orig.map((c) => c.name),
    ...(gen ?? []).map((g) => g.name),
  ];
  const rows: (string | number | null)[][] = [header];
  for (let i = 0; i < rowCount; i++) {
    const row: (string | number | null)[] = [];
    for (const c of meta) row.push(c.values[i]);
    for (const c of orig) row.push(c.values[i]);
    for (const g of gen ?? []) row.push(g.values[i]);
    rows.push(row);
  }
  return rows;
}

export function exportXlsx(
  filename: string,
  wb: ParsedWorkbook,
  gen: GenBundle,
  metaOverride?: MetaColumn[],
): void {
  const metaOut = metaOverride ?? wb.meta;
  const book = XLSX.utils.book_new();
  const addSheet = (name: string, orig: ColumnData[], g: GenColumn[] | undefined) => {
    if (!orig.length && !(g && g.length)) return;
    const ws = XLSX.utils.aoa_to_sheet(sheetAOA(metaOut, orig, g, wb.rowCount));
    XLSX.utils.book_append_sheet(book, ws, name.slice(0, 31));
  };
  addSheet(wb.tempSheet ?? "temp", wb.temp, gen.temp);
  addSheet(wb.humiditySheet ?? "humidity", wb.humidity, gen.humidity);
  addSheet("other", wb.other, gen.other);
  if (!book.SheetNames.length) {
    const ws = XLSX.utils.aoa_to_sheet(sheetAOA(metaOut, [], gen.temp ?? gen.all, wb.rowCount));
    XLSX.utils.book_append_sheet(book, ws, "data");
  }
  XLSX.writeFile(book, filename);
}

export function exportCsv(
  filename: string,
  wb: ParsedWorkbook,
  gen: GenBundle,
  metaOverride?: MetaColumn[],
): void {
  const metaOut = metaOverride ?? wb.meta;
  const cols: { name: string; get: (i: number) => string | number | null }[] = [];
  for (const m of metaOut) cols.push({ name: m.name, get: (i) => m.values[i] });
  for (const c of wb.temp) cols.push({ name: c.name, get: (i) => c.values[i] });
  for (const c of wb.humidity) cols.push({ name: c.name, get: (i) => c.values[i] });
  for (const c of wb.other) cols.push({ name: c.name, get: (i) => c.values[i] });
  for (const g of gen.temp ?? []) cols.push({ name: g.name, get: (i) => g.values[i] });
  for (const g of gen.humidity ?? []) cols.push({ name: g.name, get: (i) => g.values[i] });
  for (const g of gen.other ?? []) cols.push({ name: g.name, get: (i) => g.values[i] });

  const esc = (v: string | number | null): string => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [cols.map((c) => esc(c.name)).join(",")];
  for (let i = 0; i < wb.rowCount; i++) {
    lines.push(cols.map((c) => esc(c.get(i))).join(","));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ================= demo data ================= */

export function makeDemoData(): ParsedWorkbook {
  const rng = mulberry32(987654321);
  const rows = 96;
  const time: (string | number | null)[] = [];
  const tIn: (number | null)[] = [];
  const tOut: (number | null)[] = [];
  const tAmb: (number | null)[] = [];
  const tRoof: (number | null)[] = [];
  const hIn: (number | null)[] = [];
  const hAmb: (number | null)[] = [];

  const n = (a: number) => gaussian(rng) * a;

  for (let i = 0; i < rows; i++) {
    const minutes = 6 * 60 + i * 15;
    const hh = String(Math.floor(minutes / 60) % 24).padStart(2, "0");
    const mm = String(minutes % 60).padStart(2, "0");
    time.push(`${hh}:${mm}`);
    const phase = (i / rows) * 2 * Math.PI - Math.PI / 2;
    const base = 26 + 7 * Math.sin(phase);
    // رابطه‌ی واقع‌گرایانه: دمای بیشتر ⇒ رطوبت کمتر (b ≈ -1.86)
    const hum = 55 - (13 / 7) * (base - 26);
    tIn.push(Math.round((base + 0.9 + n(0.35)) * 100) / 100);
    tOut.push(Math.round((base - 0.7 + n(0.45)) * 100) / 100);
    tAmb.push(Math.round((base + 0.2 + n(0.6)) * 100) / 100);
    tRoof.push(Math.round((base + 1.8 + n(0.5)) * 100) / 100);
    hIn.push(Math.round((hum + 2.5 + n(1.2)) * 100) / 100);
    hAmb.push(Math.round((hum - 1.5 + n(1.6)) * 100) / 100);
  }

  const col = (
    index: number,
    name: string,
    kind: ColKind,
    sheet: string,
    values: (number | null)[],
  ): ColumnData => ({ index, name, kind, sheet, values, stats: computeStats(values) });

  return {
    rowCount: rows,
    meta: [{ index: 0, name: "زمان", values: time }],
    tempSheet: "temp",
    humiditySheet: "humidity",
    other: [],
    temp: [
      col(1, "temp_in", "temp", "temp", tIn),
      col(2, "temp_out", "temp", "temp", tOut),
      col(3, "temp_ambient", "temp", "temp", tAmb),
      col(4, "temp_roof", "temp", "temp", tRoof),
    ],
    humidity: [
      col(1, "humidity_in", "humidity", "humidity", hIn),
      col(2, "humidity_ambient", "humidity", "humidity", hAmb),
    ],
  };
}
