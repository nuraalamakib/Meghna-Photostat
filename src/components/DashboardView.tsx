import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronUp,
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

type PresetId = 'today' | 'yesterday' | '7d' | 'month' | 'prevMonth' | 'all' | 'custom';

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
  const [activePreset, setActivePreset] = useState<PresetId>('today');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [showInsights, setShowInsights] = useState(true);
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

  const cashSalesIn = sales
    .filter((r) => getRecordPaymentMethod(r) === 'cash')
    .reduce((acc, r) => acc + getRecordPaidAmount(r), 0);
  const cashOut = [...expense, ...purchase, ...fixed]
    .filter((r) => getRecordPaymentMethod(r) === 'cash')
    .reduce((acc, r) => acc + Number(r.amount || 0), 0);
  const expectedCashDrawer = openingCash + cashSalesIn - cashOut;

  const paymentBreakdown = PAYMENT_METHODS.map((m) => ({
    ...m,
    amount:
      m.key === 'due'
        ? totalDueFiltered
        : sales
            .filter((r) => getRecordPaymentMethod(r) === m.key)
            .reduce((acc, r) => acc + getRecordPaidAmount(r), 0),
  })).filter((m) => m.amount > 0);

  const currentMonthPrefix = todayIso().slice(0, 7);
  const hasFixedThisMonth = allActiveRecords.some(
    (r) => r.section === 'fixed' && String(r.date || '').startsWith(currentMonthPrefix)
  );

  const rangeText =
    !filter.from && !filter.to
      ? 'সকল তারিখের হিসাব'
      : filter.from === filter.to
        ? `${isoToDisplay(filter.from)} তারিখের হিসাব`
        : `${isoToDisplay(filter.from)} থেকে ${isoToDisplay(filter.to)}`;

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
    setActivePreset('custom');
    onApplyFilter({ from: f, to: t });
  };

  const applyPreset = (preset: Exclude<PresetId, 'custom'>) => {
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
    setActivePreset(preset);
    if (range.from) setFromDisplay(isoToDisplay(range.from));
    if (range.to) setToDisplay(isoToDisplay(range.to));
    onApplyFilter(range);
  };

  const kpis: Array<{
    key: SectionKey;
    label: string;
    value: number;
    count: number;
    valueColor: string;
    iconBg: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'sales',
      label: 'মোট বিক্রয়',
      value: sSum,
      count: sales.length,
      valueColor: 'text-emerald-700 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
      icon: <ArrowUpRight className="h-4 w-4" />,
    },
    {
      key: 'expense',
      label: 'দৈনিক খরচ',
      value: eSum,
      count: expense.length,
      valueColor: 'text-rose-700 dark:text-rose-400',
      iconBg: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400',
      icon: <ArrowDownRight className="h-4 w-4" />,
    },
    {
      key: 'purchase',
      label: 'মাল ক্রয়',
      value: pSum,
      count: purchase.length,
      valueColor: 'text-amber-700 dark:text-amber-400',
      iconBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
      icon: <ShoppingBag className="h-4 w-4" />,
    },
    {
      key: 'fixed',
      label: 'স্থায়ী খরচ',
      value: fSum,
      count: fixed.length,
      valueColor: 'text-slate-800 dark:text-slate-200',
      iconBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      icon: <Wallet className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Clean Header */}
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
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
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <BarChart3 className="h-4 w-4 text-brand-600 dark:text-slate-300" />
          মাসিক রিপোর্ট
        </button>
      </div>

      {/* Fixed Expense Monthly Reminder */}
      {!hasFixedThisMonth && !dismissFixedReminder && (
        <div className="animate-fade-up flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>চলতি মাসে এখনো ভাড়া, বিদ্যুৎ বা ইন্টারনেট বিল এন্ট্রি হয়নি।</span>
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

      {/* Calm Quick Date Chips */}
      <div className="animate-fade-up stagger-1 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {([
              { id: 'today', label: 'আজ' },
              { id: 'yesterday', label: 'গতকাল' },
              { id: '7d', label: '৭ দিন' },
              { id: 'month', label: 'এই মাস' },
              { id: 'prevMonth', label: 'গত মাস' },
              { id: 'all', label: 'সব' },
            ] as Array<{ id: Exclude<PresetId, 'custom'>; label: string }>).map((chip) => {
              const active = activePreset === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => applyPreset(chip.id)}
                  className={`min-h-[32px] rounded-lg px-3 text-xs font-medium transition active:scale-95 ${
                    active
                      ? 'bg-brand-600 font-semibold text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowCustomDate((s) => !s)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            অন্য তারিখ
            {showCustomDate ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {showCustomDate && (
          <div className="animate-pop-in rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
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
                className="col-span-2 min-h-[40px] rounded-xl bg-brand-600 px-5 text-xs font-semibold text-white transition hover:bg-brand-700 active:scale-95 sm:col-span-1"
              >
                হিসাব দেখুন
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Calm Executive Net Balance Card */}
      <div
        className={`animate-fade-up stagger-2 rounded-2xl p-5 text-white shadow-sm sm:p-6 ${
          net >= 0
            ? 'bg-[#132946] dark:bg-slate-800'
            : 'bg-[#7f1d1d]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              {net >= 0 ? <TrendingUp className="h-4 w-4 text-emerald-400" /> : <TrendingDown className="h-4 w-4 text-rose-300" />}
              <span>{net >= 0 ? 'নিট হিসাব · লাভ / উদ্বৃত্ত' : 'নিট হিসাব · ঘাটতি'}</span>
            </div>
            <p className="mt-1.5 text-3xl font-bold tabular-nums tracking-tight sm:text-4xl">
              {formatMoney(net, mode)}
            </p>
            <p className="mt-1 text-xs text-slate-300/85">
              বিক্রয় − দৈনিক খরচ − মাল ক্রয় − স্থায়ী খরচ
            </p>
          </div>

          {totalDueFiltered > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('dues')}
              className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-left transition hover:bg-white/15 active:scale-95"
            >
              <span className="block text-[11px] text-slate-200">মোট বাকি</span>
              <span className="text-base font-bold tabular-nums text-white">
                {formatMoney(totalDueFiltered, mode)}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Clean White KPI Cards (Gentle Tint Icons Only — Easy on Eyes!) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((item, idx) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onOpenDetail(item.key)}
            style={{ animationDelay: `${120 + idx * 45}ms` }}
            className="animate-fade-up flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {item.label}
              </span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${item.iconBg}`}>
                {item.icon}
              </span>
            </div>
            <p className={`mt-2.5 text-xl font-bold tabular-nums ${item.valueColor}`}>
              {formatMoney(item.value, mode)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
              {formatNumber(item.count, mode)}টি এন্ট্রি · বিস্তারিত
            </p>
          </button>
        ))}
      </div>

      {/* Recent Entries */}
      <div className="animate-fade-up stagger-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">সাম্প্রতিক হিসাব</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              সবুজ (+) বিক্রয় · লাল (−) খরচ ও ক্রয়
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isSyncing}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 active:scale-95 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'আপডেট হচ্ছে...' : 'রিফ্রেশ'}
          </button>
        </div>

        <RecordList
          records={filteredRecords}
          digitMode={mode}
          pageSize={12}
          onEdit={onEdit}
          onDelete={onDelete}
          onReceipt={onReceipt}
          emptyText="এই সময়ে এখনো কোনো হিসাব যোগ করা হয়নি"
        />
      </div>

      {/* Toggleable Cash Drawer, Payment Breakdown, Charts */}
      <div className="animate-fade-up stagger-5 space-y-3">
        <button
          type="button"
          onClick={() => setShowInsights((s) => !s)}
          className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <span>ক্যাশ ড্রয়ার, পেমেন্ট মাধ্যম ও গ্রাফ</span>
          {showInsights ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
        </button>

        {showInsights && (
          <div className="animate-fade-up space-y-3">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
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
                      className="text-[11px] font-semibold text-brand-600 hover:underline dark:text-slate-300"
                    >
                      ওপেনিং বদলান
                    </button>
                  )}
                </div>

                {editingOpening ? (
                  <form
                    className="mt-3 flex items-center gap-2"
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
                      className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums outline-none focus:border-brand-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] shrink-0 rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white"
                    >
                      সেভ
                    </button>
                  </form>
                ) : (
                  <div className="mt-3">
                    <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(expectedCashDrawer, mode)}
                    </p>
                    <p className="mt-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      ওপেনিং {formatMoney(openingCash, mode)} · ক্যাশ +{formatMoney(cashSalesIn, mode)} · −{formatMoney(cashOut, mode)}
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  পেমেন্ট মাধ্যম অনুযায়ী বিক্রয়
                </p>
                {paymentBreakdown.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-400">এই সময়ে কোনো বিক্রয় নেই</p>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {paymentBreakdown.map((p) => (
                      <div
                        key={p.key}
                        className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="h-2 w-2 rounded-full" style={{ background: p.colorHex }} />
                          <span>{PAYMENT_LABEL_MAP[p.key]}</span>
                        </div>
                        <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatMoney(p.amount, mode)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                  বিক্রয় বনাম মোট ব্যয়
                </h3>
                <IncomeExpenseBarChart records={filteredRecords} digitMode={mode} />
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                  খরচের ধরন অনুযায়ী ব্রেকডাউন
                </h3>
                <ExpenseBreakdownChart records={filteredRecords} digitMode={mode} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
