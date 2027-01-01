import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  RefreshCw,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import {
  DateRange,
  PAYMENT_LABEL_MAP,
  PAYMENT_METHODS,
  SectionKey,
  ShopSettings,
  TransactionRecord,
  ViewKey,
} from '../types';
import {
  displayToIso,
  enDigits,
  formatMoney,
  formatNumber,
  getRecordDueAmount,
  getRecordPaidAmount,
  getRecordPaymentMethod,
  isoToDisplay,
  monthRange,
  offsetIso,
  sumAmount,
  todayIso,
} from '../utils/format';
import { ExpenseBreakdownChart, IncomeExpenseBarChart } from './Charts';
import { DateField } from './DateField';
import { RecordList } from './RecordList';

interface DashboardViewProps {
  allActiveRecords: TransactionRecord[];
  filteredRecords: TransactionRecord[];
  filter: DateRange;
  settings: ShopSettings;
  openingCash: number;
  lastSyncedText: string;
  isSyncing: boolean;
  onApplyFilter: (range: DateRange) => void;
  onOpenDetail: (section: SectionKey) => void;
  onNavigate: (view: ViewKey) => void;
  onRefresh: () => void;
  onUpdateOpeningCash: (value: number) => void;
  onEdit: (record: TransactionRecord) => void;
  onDelete: (record: TransactionRecord) => void;
  onReceipt: (record: TransactionRecord) => void;
  onNotify: (msg: string, tone?: 'error' | 'warning' | 'success') => void;
}

export function DashboardView({
  allActiveRecords,
  filteredRecords,
  filter,
  settings,
  openingCash,
  lastSyncedText,
  isSyncing,
  onApplyFilter,
  onOpenDetail,
  onNavigate,
  onRefresh,
  onUpdateOpeningCash,
  onEdit,
  onDelete,
  onReceipt,
  onNotify,
}: DashboardViewProps) {
  const mode = settings.digitMode;
  const [fromDisplay, setFromDisplay] = useState(isoToDisplay(filter.from || todayIso()));
  const [toDisplay, setToDisplay] = useState(isoToDisplay(filter.to || todayIso()));
  const [dismissFixedReminder, setDismissFixedReminder] = useState(false);
  const [editingOpening, setEditingOpening] = useState(false);
  const [openingDraft, setOpeningDraft] = useState(String(openingCash || ''));

  const sales = filteredRecords.filter((r) => r.section === 'sales');
  const expense = filteredRecords.filter((r) => r.section === 'expense');
  const purchase = filteredRecords.filter((r) => r.section === 'purchase');
  const fixed = filteredRecords.filter((r) => r.section === 'fixed');

  const sSum = sumAmount(sales);
  const eSum = sumAmount(expense);
  const pSum = sumAmount(purchase);
  const fSum = sumAmount(fixed);
  const net = sSum - eSum - pSum - fSum;
  const totalDueFiltered = sales.reduce((acc, r) => acc + getRecordDueAmount(r), 0);

  // Cash drawer calculation (Opening + Cash Sales Collected - Cash Expenses/Purchases/Fixed)
  const cashSalesIn = sales
    .filter((r) => getRecordPaymentMethod(r) === 'cash')
    .reduce((acc, r) => acc + getRecordPaidAmount(r), 0);
  const cashOut = [...expense, ...purchase, ...fixed]
    .filter((r) => getRecordPaymentMethod(r) === 'cash')
    .reduce((acc, r) => acc + Number(r.amount || 0), 0);
  const expectedCashDrawer = openingCash + cashSalesIn - cashOut;

  // Payment breakdown for filtered sales
  const paymentBreakdown = PAYMENT_METHODS.map((m) => ({
    ...m,
    amount:
      m.key === 'due'
        ? totalDueFiltered
        : sales
            .filter((r) => getRecordPaymentMethod(r) === m.key)
            .reduce((acc, r) => acc + getRecordPaidAmount(r), 0),
  })).filter((m) => m.amount > 0);

  // Monthly fixed expense reminder
  const currentMonthPrefix = todayIso().slice(0, 7);
  const hasFixedThisMonth = allActiveRecords.some(
    (r) => r.section === 'fixed' && String(r.date || '').startsWith(currentMonthPrefix)
  );

  const rangeText =
    !filter.from && !filter.to
      ? 'সকল তারিখের হিসাব'
      : `${isoToDisplay(filter.from)} থেকে ${isoToDisplay(filter.to)} পর্যন্ত`;

  const applyManual = () => {
    const f = displayToIso(fromDisplay);
    const t = displayToIso(toDisplay);
    if (!f || !t) {
      onNotify('শুরু ও শেষের সঠিক তারিখ দিন (dd/mm/yy)', 'error');
      return;
    }
    if (f > t) {
      onNotify('শুরুর তারিখ শেষের তারিখের পরে হতে পারে না', 'error');
      return;
    }
    onApplyFilter({ from: f, to: t });
  };

  const applyPreset = (preset: 'today' | 'yesterday' | '7d' | 'month' | 'prevMonth' | 'all') => {
    const now = new Date();
    let range: DateRange;
    if (preset === 'today') {
      const t = todayIso();
      range = { from: t, to: t };
    } else if (preset === 'yesterday') {
      const y = offsetIso(-1);
      range = { from: y, to: y };
    } else if (preset === '7d') {
      range = { from: offsetIso(-6), to: todayIso() };
    } else if (preset === 'month') {
      range = monthRange(now.getFullYear(), now.getMonth());
    } else if (preset === 'prevMonth') {
      range = monthRange(now.getFullYear(), now.getMonth() - 1);
    } else {
      range = { from: '', to: '' };
    }
    if (range.from) setFromDisplay(isoToDisplay(range.from));
    if (range.to) setToDisplay(isoToDisplay(range.to));
    onApplyFilter(range);
  };

  const kpis: Array<{
    key: SectionKey;
    label: string;
    value: number;
    count: number;
    colorClass: string;
    iconBg: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'sales',
      label: 'মোট বিক্রয়',
      value: sSum,
      count: sales.length,
      colorClass: 'text-emerald-700 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
      icon: <ArrowUpRight className="h-4 w-4" />,
    },
    {
      key: 'expense',
      label: 'দৈনিক খরচ',
      value: eSum,
      count: expense.length,
      colorClass: 'text-rose-600 dark:text-rose-400',
      iconBg: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
      icon: <ArrowDownRight className="h-4 w-4" />,
    },
    {
      key: 'purchase',
      label: 'মাল ক্রয়',
      value: pSum,
      count: purchase.length,
      colorClass: 'text-amber-700 dark:text-amber-400',
      iconBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
      icon: <ShoppingBag className="h-4 w-4" />,
    },
    {
      key: 'fixed',
      label: 'স্থায়ী খরচ',
      value: fSum,
      count: fixed.length,
      colorClass: 'text-violet-700 dark:text-violet-400',
      iconBg: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-400',
      icon: <Wallet className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">ড্যাশবোর্ড</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {rangeText}
            {lastSyncedText ? ` · শেষ সিঙ্ক: ${lastSyncedText}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('summary')}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100 dark:bg-brand-900/40 dark:text-brand-300"
        >
          <BarChart3 className="h-4 w-4" />
          সামারি রিপোর্ট
        </button>
      </div>

      {/* Fixed Expense Monthly Reminder */}
      {!hasFixedThisMonth && !dismissFixedReminder && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>চলতি মাসে এখনো কোনো স্থায়ী খরচ (ভাড়া, বিদ্যুৎ, ইন্টারনেট) এন্ট্রি করা হয়নি।</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('fixed')}
              className="font-semibold underline hover:no-underline"
            >
              এখনই লিখুন
            </button>
            <button
              type="button"
              onClick={() => setDismissFixedReminder(true)}
              className="text-amber-700/80 hover:text-amber-900 dark:text-amber-300"
            >
              বন্ধ
            </button>
          </div>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onOpenDetail(item.key)}
            className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-xs transition hover:border-brand-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:p-4 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {item.label}
              </span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${item.iconBg}`}>
                {item.icon}
              </span>
            </div>
            <p className={`mt-2 text-lg font-bold tabular-nums sm:text-xl ${item.colorClass}`}>
              {formatMoney(item.value, mode)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
              {formatNumber(item.count, mode)}টি এন্ট্রি · বিস্তারিত দেখুন
            </p>
          </button>
        ))}
      </div>

      {/* Net Profit/Loss Banner + Cash Closing */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div
          className={`flex items-center justify-between gap-4 rounded-2xl p-5 text-white shadow-md lg:col-span-2 ${
            net >= 0
              ? 'bg-gradient-to-br from-brand-700 to-brand-500 shadow-brand-900/20'
              : 'bg-gradient-to-br from-rose-700 to-rose-500 shadow-rose-900/20'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-white/85">
              {net >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
              <span>নিট হিসাব · {net >= 0 ? 'লাভ / উদ্বৃত্ত' : 'ক্ষতি / ঘাটতি'}</span>
            </div>
            <p className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl">
              {formatMoney(net, mode)}
            </p>
            <p className="mt-1 text-[11px] text-white/80">
              বিক্রয় − দৈনিক খরচ − মাল ক্রয় − স্থায়ী খরচ
            </p>
          </div>
          {totalDueFiltered > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('dues')}
              className="shrink-0 rounded-xl bg-white/15 px-3 py-2 text-right backdrop-blur-xs transition hover:bg-white/25"
            >
              <span className="block text-[10px] text-white/85">মোট বাকি</span>
              <span className="text-sm font-bold tabular-nums">
                {formatMoney(totalDueFiltered, mode)}
              </span>
            </button>
          )}
        </div>

        {/* Daily Cash Drawer Closing Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                ক্যাশ ড্রয়ার হিসাব
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                ওপেনিং + ক্যাশ জমা − ক্যাশ খরচ
              </p>
            </div>
            {!editingOpening && (
              <button
                type="button"
                onClick={() => {
                  setOpeningDraft(String(openingCash || ''));
                  setEditingOpening(true);
                }}
                className="text-[11px] font-semibold text-brand-700 hover:underline dark:text-brand-400"
              >
                ওপেনিং বদলান
              </button>
            )}
          </div>

          {editingOpening ? (
            <form
              className="mt-2 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const val = Number(enDigits(openingDraft).replace(/,/g, '') || 0);
                onUpdateOpeningCash(Math.max(0, val));
                setEditingOpening(false);
              }}
            >
              <input
                type="text"
                inputMode="decimal"
                value={openingDraft}
                onChange={(e) => setOpeningDraft(enDigits(e.target.value))}
                placeholder="ওপেনিং ক্যাশ"
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="min-h-[38px] shrink-0 rounded-xl bg-brand-600 px-3 text-xs font-semibold text-white"
              >
                সেভ
              </button>
            </form>
          ) : (
            <div className="mt-2">
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoney(expectedCashDrawer, mode)}
              </p>
              <p className="mt-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                ওপেনিং {formatMoney(openingCash, mode)} · ক্যাশ +{formatMoney(cashSalesIn, mode)} · −{formatMoney(cashOut, mode)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Compact Date Filter + Quick Chips */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            তারিখ অনুযায়ী হিসাব
          </span>
          <div className="flex flex-wrap gap-1">
            {[
              { id: 'today' as const, label: 'আজ' },
              { id: 'yesterday' as const, label: 'গতকাল' },
              { id: '7d' as const, label: '৭ দিন' },
              { id: 'month' as const, label: 'এই মাস' },
              { id: 'prevMonth' as const, label: 'গত মাস' },
              { id: 'all' as const, label: 'সব' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => applyPreset(chip.id)}
                className="min-h-[30px] rounded-lg bg-slate-100 px-2.5 text-[11px] font-medium text-slate-700 transition hover:bg-brand-50 hover:text-brand-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-brand-900/40"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <DateField
            id="dash-from"
            label="শুরুর তারিখ"
            value={fromDisplay}
            onChange={setFromDisplay}
            compact
          />
          <DateField
            id="dash-to"
            label="শেষের তারিখ"
            value={toDisplay}
            onChange={setToDisplay}
            compact
          />
          <button
            type="button"
            onClick={applyManual}
            className="col-span-2 min-h-[40px] rounded-xl bg-brand-600 px-5 text-xs font-bold text-white transition hover:bg-brand-700 sm:col-span-1"
          >
            হিসাব দেখুন
          </button>
        </div>
      </div>

      {/* Payment Breakdown Strip */}
      {paymentBreakdown.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="font-semibold text-slate-600 dark:text-slate-300">বিক্রয় মাধ্যম:</span>
          {paymentBreakdown.map((p) => (
            <div key={p.key} className="flex items-center gap-1.5 tabular-nums">
              <span className="h-2 w-2 rounded-full" style={{ background: p.colorHex }} />
              <span className="text-slate-500 dark:text-slate-400">{PAYMENT_LABEL_MAP[p.key]}</span>
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {formatMoney(p.amount, mode)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
            বিক্রয় বনাম মোট ব্যয়
          </h3>
          <IncomeExpenseBarChart records={filteredRecords} digitMode={mode} />
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
            খরচের ধরন অনুযায়ী ব্রেকডাউন
          </h3>
          <ExpenseBreakdownChart records={filteredRecords} digitMode={mode} />
        </div>
      </div>

      {/* Recent Entries */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">সাম্প্রতিক এন্ট্রি</h3>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isSyncing}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-brand-50 px-3 text-xs font-semibold text-brand-700 transition hover:bg-brand-100 disabled:opacity-60 dark:bg-brand-900/40 dark:text-brand-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'আপডেট হচ্ছে...' : 'শিট থেকে আপডেট'}
          </button>
        </div>

        <RecordList
          records={filteredRecords}
          digitMode={mode}
          pageSize={15}
          onEdit={onEdit}
          onDelete={onDelete}
          onReceipt={onReceipt}
        />
      </div>
    </div>
  );
}
