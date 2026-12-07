// 日付・月まわりのユーティリティ。すべて Asia/Tokyo 前提のローカル日付文字列で扱う。

export const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"];

/** "YYYY-MM" 形式の当月を返す */
export function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** "YYYY-MM" の翌月を返す */
export function nextYearMonth(ym?: string): string {
  const base = ym ?? currentYearMonth();
  const [y, m] = base.split("-").map(Number);
  const d = new Date(y, m, 1); // m は 0-indexed なので翌月
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "YYYY-MM" の全日付を "YYYY-MM-DD" 配列で返す */
export function daysInMonth(ym: string): string[] {
  const [y, m] = ym.split("-").map(Number);
  const count = new Date(y, m, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= count; d++) {
    out.push(`${ym}-${String(d).padStart(2, "0")}`);
  }
  return out;
}

/** "YYYY-MM-DD" の曜日(0=日..6=土)を返す */
export function weekdayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** "HH:MM:SS" → "HH:MM" に短縮 */
export function shortTime(t: string): string {
  return t.slice(0, 5);
}

/** "YYYY-MM-DD" を "M/D(曜)" に整形 */
export function formatDateLabel(dateStr: string): string {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${m}/${d}(${WEEKDAY_LABELS[weekdayOf(dateStr)]})`;
}

/** "YYYY-MM" の妥当性チェック */
export function isValidYearMonth(ym: string): boolean {
  return /^\d{4}-\d{2}$/.test(ym);
}

/** "YYYY-MM-DD" の妥当性チェック */
export function isValidDate(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d);
}

/** 今日の日付 "YYYY-MM-DD"（JST） */
export function todayStr(): string {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" に日数を加算 */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** from〜to（両端含む）の全日付を返す */
export function daysInRange(from: string, to: string): string[] {
  const out: string[] = [];
  let d = from;
  while (d <= to) {
    out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

/** "YYYY-MM-DD" × 2 を "M/D〜M/D" に整形 */
export function formatRangeLabel(from: string, to: string): string {
  const [, fm, fd] = from.split("-").map(Number);
  const [, tm, td] = to.split("-").map(Number);
  return `${fm}/${fd}〜${tm}/${td}`;
}
