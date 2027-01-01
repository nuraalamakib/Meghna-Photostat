import { useState } from 'react';
import { DigitMode, SECTION_META, TransactionRecord } from '../types';
import { formatMoney, formatNumber, isoToDisplay, sumAmount } from '../utils/format';

interface ChartProps {
  records: TransactionRecord[];
  digitMode: DigitMode;
}

export function IncomeExpenseBarChart({ records, digitMode }: ChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Group last 7 active dates (or up to 10 dates inside filtered range)
  const byDate = new Map<string, { income: number; out: number }>();
  for (const r of records) {
    if (!r.date) continue;
    const prev = byDate.get(r.date) || { income: 0, out: 0 };
    if (r.section === 'sales') prev.income += Number(r.amount || 0);
    else prev.out += Number(r.amount || 0);
    byDate.set(r.date, prev);
  }

  const days = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-10)
    .map(([date, vals]) => ({ date, label: isoToDisplay(date).slice(0, 5), ...vals }));

  if (days.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-slate-400 dark:text-slate-500">
        চার্ট দেখার জন্য এই সময়ে কোনো ডাটা নেই
      </div>
    );
  }

  const maxVal = Math.max(1, ...days.map((d) => Math.max(d.income, d.out)));
  const active = hoveredIdx != null ? days[hoveredIdx] : null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
            বিক্রয়
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
            মোট ব্যয়
          </span>
        </div>
        {active && (
          <div className="text-[11px] font-medium tabular-nums text-slate-700 dark:text-slate-200">
            {isoToDisplay(active.date)}: বিক্রয় {formatMoney(active.income, digitMode)} · ব্যয়{' '}
            {formatMoney(active.out, digitMode)}
          </div>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="flex h-44 min-w-[260px] items-end justify-between gap-2 border-b border-slate-200 px-1 dark:border-slate-800">
          {days.map((d, idx) => {
            const incPct = Math.max(d.income > 0 ? 4 : 0, (d.income / maxVal) * 100);
            const outPct = Math.max(d.out > 0 ? 4 : 0, (d.out / maxVal) * 100);
            const isHovered = hoveredIdx === idx;
            return (
              <div
                key={d.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx === hoveredIdx ? null : idx)}
                className={`flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1 rounded-t-lg px-0.5 pt-2 transition-colors ${
                  isHovered ? 'bg-slate-100/80 dark:bg-slate-800/60' : ''
                }`}
              >
                <div className="flex h-full w-full items-end justify-center gap-1">
                  <div
                    className="w-2.5 max-w-[14px] flex-1 rounded-t-sm bg-emerald-600 transition-all duration-200 sm:w-3.5"
                    style={{ height: `${incPct}%` }}
                    title={`বিক্রয়: ${formatMoney(d.income, digitMode)}`}
                  />
                  <div
                    className="w-2.5 max-w-[14px] flex-1 rounded-t-sm bg-rose-500 transition-all duration-200 sm:w-3.5"
                    style={{ height: `${outPct}%` }}
                    title={`মোট ব্যয়: ${formatMoney(d.out, digitMode)}`}
                  />
                </div>
                <span className="pb-1 text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                  {d.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ExpenseBreakdownChart({ records, digitMode }: ChartProps) {
  const parts = (['expense', 'purchase', 'fixed'] as const).map((key) => ({
    key,
    label: SECTION_META[key].label,
    color: SECTION_META[key].colorHex,
    value: sumAmount(records.filter((r) => r.section === key)),
  }));
  const total = parts.reduce((acc, p) => acc + p.value, 0);

  if (total <= 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-slate-400 dark:text-slate-500">
        এই সময়ে কোনো খরচ বা ক্রয়ের ডাটা নেই
      </div>
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-around">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90">
          <circle
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="16"
            className="text-slate-100 dark:text-slate-800"
          />
          {parts.map((p) => {
            if (p.value <= 0) return null;
            const len = (p.value / total) * circumference;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={p.key}
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke={p.color}
                strokeWidth="16"
                strokeDasharray={`${len} ${circumference - len}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] text-slate-500 dark:text-slate-400">মোট ব্যয়</span>
          <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatMoney(total, digitMode)}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5 sm:max-w-[220px]">
        {parts.map((p) => {
          const pct = total > 0 ? Math.round((p.value / total) * 100) : 0;
          return (
            <div key={p.key} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
                <span>{p.label}</span>
              </div>
              <div className="text-right tabular-nums">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatMoney(p.value, digitMode)}
                </span>
                <span className="ml-1.5 text-[11px] text-slate-400">
                  ({formatNumber(pct, digitMode)}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
