import { Copy, Download, Printer, Share2, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  MONTH_NAMES_BN,
  PAYMENT_LABEL_MAP,
  PAYMENT_METHODS,
  ShopSettings,
  TransactionRecord,
} from '../types';
import {
  buildSummaryText,
  downloadCsv,
  formatMoney,
  formatNumber,
  getRecordDueAmount,
  getRecordPaidAmount,
  getRecordPaymentMethod,
  monthLabelBn,
  pad2,
  sumAmount,
} from '../utils/format';
import { ExpenseBreakdownChart, IncomeExpenseBarChart } from './Charts';
import { RecordList } from './RecordList';

interface SummaryViewProps {
  allActiveRecords: TransactionRecord[];
  deletedRecords: TransactionRecord[];
  settings: ShopSettings;
  onEdit: (record: TransactionRecord) => void;
  onDelete: (record: TransactionRecord) => void;
  onRestore: (record: TransactionRecord) => void;
  onReceipt: (record: TransactionRecord) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SummaryView({
  allActiveRecords,
  deletedRecords,
  settings,
  onEdit,
  onDelete,
  onRestore,
  onReceipt,
  onNotify,
}: SummaryViewProps) {
  const now = new Date();
  const mode = settings.digitMode;
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(pad2(now.getMonth() + 1));
  const [showBin, setShowBin] = useState(false);

  const years = useMemo(() => {
    const cur = new Date().getFullYear();
    const list: string[] = [];
    for (let i = cur + 1; i >= cur - 10; i--) list.push(String(i));
    return list;
  }, []);

  const prefix = month ? `${year}-${month}` : `${year}-`;
  const title = month ? `${monthLabelBn(month)} ${year} — সারসংক্ষেপ` : `${year} সালের সারসংক্ষেপ`;

  const filtered = useMemo(
    () => allActiveRecords.filter((r) => String(r.date || '').startsWith(prefix)),
    [allActiveRecords, prefix]
  );

  // Previous period comparison
  const prevPrefix = useMemo(() => {
    if (!month) return `${Number(year) - 1}-`;
    const m = Number(month);
    if (m === 1) return `${Number(year) - 1}-12`;
    return `${year}-${pad2(m - 1)}`;
  }, [year, month]);

  const prevNet = useMemo(() => {
    const prev = allActiveRecords.filter((r) => String(r.date || '').startsWith(prevPrefix));
    const s = sumAmount(prev.filter((r) => r.section === 'sales'));
    const o = sumAmount(prev.filter((r) => r.section !== 'sales'));
    return s - o;
  }, [allActiveRecords, prevPrefix]);

  const sales = filtered.filter((r) => r.section === 'sales');
  const expense = filtered.filter((r) => r.section === 'expense');
  const purchase = filtered.filter((r) => r.section === 'purchase');
  const fixed = filtered.filter((r) => r.section === 'fixed');

  const sSum = sumAmount(sales);
  const eSum = sumAmount(expense);
  const pSum = sumAmount(purchase);
  const fSum = sumAmount(fixed);
  const net = sSum - eSum - pSum - fSum;
  const diffNet = net - prevNet;

  const paymentSummary = PAYMENT_METHODS.map((m) => ({
    ...m,
    amount:
      m.key === 'due'
        ? sales.reduce((acc, r) => acc + getRecordDueAmount(r), 0)
        : sales
            .filter((r) => getRecordPaymentMethod(r) === m.key)
            .reduce((acc, r) => acc + getRecordPaidAmount(r), 0),
  }));

  const handleCopySummary = async () => {
    const text = buildSummaryText(title, filtered, settings);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('সামারি কপি হয়েছে — WhatsApp/SMS-এ পেস্ট করতে পারবেন', 'success');
    } catch {
      onNotify('কপি করা যায়নি', 'error');
    }
  };

  const handleShareWhatsApp = () => {
    const text = buildSummaryText(title, filtered, settings);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleExportCsv = () => {
    if (!filtered.length) {
      onNotify('এক্সপোর্ট করার মতো কোনো এন্ট্রি নেই', 'error');
      return;
    }
    const name = `meghna-hisab-${month ? `${year}-${month}` : year}.csv`;
    downloadCsv(name, filtered);
    onNotify('Excel/CSV ফাইল ডাউনলোড হয়েছে', 'success');
  };

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-[#003d91] via-[#0068c9] to-[#129927] p-5 text-white shadow-lg shadow-brand-700/20">
        <div>
          <h2 className="text-2xl font-bold">সামারি ও রিপোর্ট</h2>
          <p className="mt-0.5 text-xs text-white/90">
            নির্দিষ্ট বছর ও মাসের সম্পূর্ণ হিসাব, তুলনা ও এক্সপোর্ট
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBin((s) => !s)}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition active:scale-95 ${
            showBin
              ? 'bg-rose-600 text-white shadow-md'
              : 'bg-white/20 text-white backdrop-blur-xs hover:bg-white/30'
          }`}
        >
          <Trash2 className="h-3.5 w-3.5" />
          রিসাইকেল বিন ({formatNumber(deletedRecords.length, mode)})
        </button>
      </div>

      {showBin ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-xs sm:p-5 dark:border-rose-900/60 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                রিসাইকেল বিন (ডিলিট করা এন্ট্রি)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                কোনো ডাটা স্থায়ীভাবে মুছে যায় না — যেকোনো সময় ফেরত আনতে পারবেন।
              </p>
            </div>
          </div>
          <RecordList
            records={deletedRecords}
            digitMode={mode}
            showRecycleMode
            onRestore={onRestore}
            emptyText="রিসাইকেল বিন খালি আছে"
          />
        </div>
      ) : (
        <>
          {/* Filter + Export Actions */}
          <div className="no-print rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[140px_180px_1fr] sm:items-end">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  বছর
                </label>
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  মাস
                </label>
                <select
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">পুরো বছর</option>
                  {MONTH_NAMES_BN.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:justify-end">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white transition hover:bg-brand-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Excel (CSV)
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Printer className="h-3.5 w-3.5" />
                  প্রিন্ট / PDF
                </button>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                  কপি
                </button>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  WhatsApp
                </button>
              </div>
            </div>
          </div>

          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">মোট বিক্রয়</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatMoney(sSum, mode)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">দৈনিক খরচ</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {formatMoney(eSum, mode)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">মাল ক্রয়</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
                {formatMoney(pSum, mode)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">স্থায়ী খরচ</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-violet-700 dark:text-violet-400">
                {formatMoney(fSum, mode)}
              </p>
            </div>
            <div
              className={`col-span-2 rounded-2xl border p-4 sm:col-span-1 ${
                net >= 0
                  ? 'border-brand-200 bg-brand-50/70 dark:border-brand-800 dark:bg-brand-950/30'
                  : 'border-rose-200 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30'
              }`}
            >
              <p className="text-xs text-slate-600 dark:text-slate-300">
                নিট হিসাব ({net >= 0 ? 'লাভ' : 'ঘাটতি'})
              </p>
              <p
                className={`mt-1 text-lg font-bold tabular-nums ${
                  net >= 0
                    ? 'text-brand-700 dark:text-brand-300'
                    : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                {formatMoney(net, mode)}
              </p>
              <p className="mt-0.5 text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                আগের সময়ের তুলনায় {diffNet >= 0 ? '+' : '−'}
                {formatMoney(Math.abs(diffNet), mode)}
              </p>
            </div>
          </div>

          {/* Payment Method Grid */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
              বিক্রয়ের পেমেন্ট মাধ্যম অনুযায়ী হিসাব
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {paymentSummary.map((p) => (
                <div
                  key={p.key}
                  className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60"
                >
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {PAYMENT_LABEL_MAP[p.key]}
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(p.amount, mode)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                দৈনিক আয়-ব্যয় তুলনা
              </h3>
              <IncomeExpenseBarChart records={filtered} digitMode={mode} />
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                খরচ ও ক্রয়ের অনুপাত
              </h3>
              <ExpenseBreakdownChart records={filtered} digitMode={mode} />
            </div>
          </div>

          {/* Full List with Pagination */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-1 text-base font-bold text-slate-900 dark:text-white">{title}</h3>
            <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
              মোট {formatNumber(filtered.length, mode)}টি এন্ট্রি (সব এন্ট্রি “আরো দেখুন” দিয়ে দেখা যাবে)
            </p>
            <RecordList
              records={filtered}
              digitMode={mode}
              pageSize={40}
              onEdit={onEdit}
              onDelete={onDelete}
              onReceipt={onReceipt}
            />
          </div>
        </>
      )}
    </div>
  );
}
