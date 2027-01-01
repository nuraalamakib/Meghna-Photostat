import {
  ArrowDownRight,
  ArrowUpRight,
  Pencil,
  Printer,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  DigitMode,
  PAYMENT_LABEL_MAP,
  SECTION_META,
  SectionKey,
  TransactionRecord,
} from '../types';
import {
  formatMoney,
  formatNumber,
  getRecordDueAmount,
  getRecordPaymentMethod,
  isoToDisplay,
  sortNewestFirst,
} from '../utils/format';

interface RecordListProps {
  records: TransactionRecord[];
  digitMode: DigitMode;
  pageSize?: number;
  emptyText?: string;
  onEdit?: (record: TransactionRecord) => void;
  onDelete?: (record: TransactionRecord) => void;
  onRestore?: (record: TransactionRecord) => void;
  onReceipt?: (record: TransactionRecord) => void;
  showRecycleMode?: boolean;
}

const SECTION_VISUAL: Record<SectionKey, { iconBg: string; icon: React.ReactNode }> = {
  sales: {
    iconBg: 'bg-emerald-50 text-emerald-700 border border-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-900/50',
    icon: <ArrowUpRight className="h-4 w-4" />,
  },
  expense: {
    iconBg: 'bg-rose-50 text-rose-700 border border-rose-100 dark:bg-rose-950/50 dark:text-rose-400 dark:border-rose-900/50',
    icon: <ArrowDownRight className="h-4 w-4" />,
  },
  purchase: {
    iconBg: 'bg-amber-50 text-amber-700 border border-amber-100 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-900/50',
    icon: <ShoppingBag className="h-4 w-4" />,
  },
  fixed: {
    iconBg: 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    icon: <Wallet className="h-4 w-4" />,
  },
};

export function RecordList({
  records,
  digitMode,
  pageSize = 30,
  emptyText = 'এই সময়ে কোনো এন্ট্রি পাওয়া যায়নি',
  onEdit,
  onDelete,
  onRestore,
  onReceipt,
  showRecycleMode = false,
}: RecordListProps) {
  const [visibleCount, setVisibleCount] = useState(pageSize);

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [records.length, pageSize]);

  const sorted = [...records].sort(sortNewestFirst);
  const shown = sorted.slice(0, visibleCount);
  const remaining = sorted.length - shown.length;

  if (!sorted.length) {
    return (
      <div className="py-10 text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-900/30">
          <Wallet className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{emptyText}</p>
      </div>
    );
  }

  return (
    <div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {shown.map((r, idx) => {
          const meta = SECTION_META[r.section];
          const visual = SECTION_VISUAL[r.section];
          const pm = getRecordPaymentMethod(r);
          const due = getRecordDueAmount(r);
          const titleText = r.name || r.details || meta.label;
          const amountColor = meta.isIncome
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-rose-600 dark:text-rose-400';

          return (
            <li
              key={r.transactionId}
              style={{ animationDelay: `${Math.min(idx * 25, 220)}ms` }}
              className="animate-fade-up flex items-start gap-3 py-3.5 transition-colors hover:bg-slate-50/70 sm:px-2 sm:rounded-xl dark:hover:bg-slate-800/40"
            >
              {/* Colorful category icon tile for instant visual recognition */}
              <div
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${visual.iconBg}`}
              >
                {visual.icon}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span className="break-words text-sm font-bold text-slate-900 dark:text-slate-100">
                      {titleText}
                    </span>
                    <span className="text-[11px] font-medium" style={{ color: meta.colorHex }}>
                      · {meta.shortLabel}
                    </span>
                  </div>

                  {r.name && r.details && (
                    <p className="mt-0.5 break-words text-xs text-slate-600 dark:text-slate-300">
                      {r.details}
                    </p>
                  )}

                  {r.note && (
                    <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">
                      নোট: {r.note}
                    </p>
                  )}

                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="tabular-nums">{isoToDisplay(r.date)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{PAYMENT_LABEL_MAP[pm]}</span>
                    {r.mobile && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{r.mobile}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {r.pendingSync ? 'সিঙ্ক বাকি' : r.createdAtDisplay || 'সংরক্ষিত'}
                    </span>
                    {due > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          বাকি {formatMoney(due, digitMode)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end sm:justify-center">
                  <div className={`whitespace-nowrap text-base font-bold tabular-nums ${amountColor}`}>
                    {meta.isIncome ? '+' : '−'}
                    {formatMoney(r.amount, digitMode)}
                  </div>

                  {(onEdit || onDelete || onRestore || onReceipt) && (
                    <div className="flex items-center gap-1">
                      {!showRecycleMode && onReceipt && r.section === 'sales' && (
                        <button
                          type="button"
                          onClick={() => onReceipt(r)}
                          title="রশিদ প্রিন্ট"
                          aria-label="রশিদ প্রিন্ট করুন"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-brand-50 hover:text-brand-700 active:scale-95 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-brand-400"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {!showRecycleMode && onEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(r)}
                          title="সম্পাদনা করুন"
                          aria-label="এন্ট্রি সম্পাদনা করুন"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-brand-50 hover:text-brand-700 active:scale-95 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-brand-400"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {!showRecycleMode && onDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(r)}
                          title="রিসাইকেল বিনে সরান"
                          aria-label="এন্ট্রি রিসাইকেল বিনে সরান"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 active:scale-95 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {showRecycleMode && onRestore && (
                        <button
                          type="button"
                          onClick={() => onRestore(r)}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100 active:scale-95 dark:bg-brand-900/40 dark:text-brand-300"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          ফেরত আনুন
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {remaining > 0 && (
        <div className="mt-4 flex flex-col items-center gap-1.5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 50)}
            className="min-h-[42px] rounded-xl bg-brand-50 px-5 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-100 active:scale-95 dark:bg-brand-900/40 dark:text-brand-300"
          >
            আরো দেখুন ({formatNumber(remaining, digitMode)}টি বাকি)
          </button>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            দেখানো হচ্ছে {formatNumber(shown.length, digitMode)} / মোট {formatNumber(sorted.length, digitMode)}টি এন্ট্রি
          </span>
        </div>
      )}
    </div>
  );
}
