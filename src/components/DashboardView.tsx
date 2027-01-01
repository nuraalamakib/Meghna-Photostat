import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Plus,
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

  const quickActions: Array<{
    view: SectionKey;
    label: string;
    gradient: string;
    icon: React.ReactNode;
  }> = [
    {
      view: 'sales',
      label: 'বিক্রয় লিখুন',
      gradient: 'from-emerald-500 to-green-600 shadow-emerald-600/20',
      icon: <Plus className="h-4 w-4" />,
    },
    {
      view: 'expense',
      label: 'খরচ লিখুন',
      gradient: 'from-rose-500 to-pink-600 shadow-rose-600/20',
      icon: <Plus className="h-4 w-4" />,
    },
    {
      view: 'purchase',
      label: 'মাল ক্রয়',
      gradient: 'from-amber-500 to-orange-500 shadow-amber-500/20',
      icon: <Plus className="h-4 w-4" />,
    },
    {
      view: 'fixed',
      label: 'স্থায়ী খরচ',
      gradient: 'from-indigo-500 to-violet-600 shadow-indigo-600/20',
      icon: <Plus className="h-4 w-4" />,
    },
  ];

  const kpis: Array<{
    key: SectionKey;
    label: string;
    value: number;
    count: number;
    cardGradient: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'sales',
      label: 'মোট বিক্রয়',
      value: sSum,
      count: sales.length,
      cardGradient: 'from-emerald-500 to-green-600 shadow-emerald-600/20',
      icon: <ArrowUpRight className="h-5 w-5" />,
    },
    {
      key: 'expense',
      label: 'দৈনিক খরচ',
      value: eSum,
      count: expense.length,
      cardGradient: 'from-rose-500 to-pink-600 shadow-rose-600/20',
      icon: <ArrowDownRight className="h-5 w-5" />,
    },
    {
      key: 'purchase',
      label: 'মাল ক্রয়',
      value: pSum,
      count: purchase.length,
      cardGradient: 'from-amber-500 to-orange-500 shadow-amber-500/20',
      icon: <ShoppingBag className="h-5 w-5" />,
    },
    {
      key: 'fixed',
      label: 'স্থায়ী খরচ',
      value: fSum,
      count: fixed.length,
      cardGradient: 'from-indigo-500 to-violet-600 shadow-indigo-600/20',
      icon: <Wallet className="h-5 w-5" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Friendly Welcome Hero + Quick Add Row */}
      <div className="animate-fade-up rounded-3xl border border-brand-100 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="./assets/aistudio/Untitled-1_493c81d9.jpg"
              alt={settings.businessName}
              referrerPolicy="no-referrer"
              className="hidden h-12 w-12 rounded-full border border-brand-100 bg-white object-cover shadow-sm sm:block"
            />
            <div>
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
                আসসালামু আলাইকুম, শুভ দিন!
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {rangeText}
                {lastSyncedText ? ` · শেষ সিঙ্ক: ${lastSyncedText}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('summary')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 text-xs font-bold text-brand-700 transition hover:bg-brand-100 active:scale-95 dark:bg-brand-900/40 dark:text-brand-300"
          >
            <BarChart3 className="h-4 w-4" />
            মাসিক রিপোর্ট
          </button>
        </div>

        {/* 1-Tap Friendly Quick Add Buttons */}
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            দ্রুত নতুন হিসাব যোগ করুন
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {quickActions.map((act) => (
              <button
                key={act.view}
                type="button"
                onClick={() => onNavigate(act.view)}
                className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r px-3 text-xs font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-105 active:scale-[0.97] sm:text-sm ${act.gradient}`}
              >
                {act.icon}
                <span>{act.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Fixed Expense Monthly Reminder */}
      {!hasFixedThisMonth && !dismissFixedReminder && (
        <div className="animate-fade-up flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>চলতি মাসে এখনো ভাড়া, বিদ্যুৎ বা ইন্টারনেট বিল এন্ট্রি হয়নি।</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('fixed')}
              className="font-bold underline hover:no-underline"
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

      {/* Simple Quick Date Chips */}
      <div className="animate-fade-up stagger-1 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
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
                  className={`min-h-[36px] rounded-xl px-3.5 text-xs font-bold transition active:scale-95 ${
                    active
                      ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/25'
                      : 'bg-white text-slate-600 shadow-xs hover:bg-brand-50 hover:text-brand-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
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
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            অন্য তারিখ
            {showCustomDate ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {showCustomDate && (
          <div className="animate-pop-in rounded-2xl border border-brand-100 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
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
                className="col-span-2 min-h-[40px] rounded-xl bg-brand-600 px-5 text-xs font-bold text-white transition hover:bg-brand-700 active:scale-95 sm:col-span-1"
              >
                হিসাব দেখুন
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Big Friendly Net Balance Hero Card (Royal Blue -> Green from Logo!) */}
      <div
        className={`animate-fade-up stagger-2 relative overflow-hidden rounded-3xl p-5 text-white shadow-xl sm:p-6 ${
          net >= 0
            ? 'bg-gradient-to-r from-[#003d91] via-[#0068c9] to-[#129927] shadow-brand-800/20'
            : 'bg-gradient-to-r from-rose-700 via-rose-600 to-orange-500 shadow-rose-800/20'
        }`}
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-xl" />
        <div className="pointer-events-none absolute -bottom-14 left-12 h-36 w-36 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white/90">
              {net >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
              <span>
                {net >= 0 ? 'নিট লাভ / উদ্বৃত্ত হিসাব' : 'নিট ঘাটতি / খরচ বেশি'}
              </span>
            </div>
            <p className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl">
              {formatMoney(net, mode)}
            </p>
            <p className="mt-1 text-xs text-white/85">
              সহজ হিসাব: মোট বিক্রয় থেকে সব খরচ ও ক্রয় বাদ দিয়ে এই টাকা
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {totalDueFiltered > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('dues')}
                className="rounded-2xl bg-white/20 px-4 py-2.5 text-left backdrop-blur-sm transition hover:bg-white/30 active:scale-95"
              >
                <span className="block text-[10px] font-medium text-white/90">কাস্টমারের বাকি</span>
                <span className="text-base font-bold tabular-nums">
                  {formatMoney(totalDueFiltered, mode)}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 Vibrant Colorful Category Stat Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((item, idx) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onOpenDetail(item.key)}
            style={{ animationDelay: `${140 + idx * 55}ms` }}
            className={`animate-fade-up group relative flex flex-col overflow-hidden rounded-3xl bg-gradient-to-br p-4 text-left text-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:p-5 ${item.cardGradient}`}
          >
            <div className="pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" />
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/90">{item.label}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur-xs">
                {item.icon}
              </span>
            </div>
            <p className="relative mt-3 text-xl font-bold tabular-nums sm:text-2xl">
              {formatMoney(item.value, mode)}
            </p>
            <p className="relative mt-1 text-[11px] text-white/85">
              {formatNumber(item.count, mode)}টি এন্ট্রি · বিস্তারিত দেখুন
            </p>
          </button>
        ))}
      </div>

      {/* Recent Entries (Immediately Easy to Scan!) */}
      <div className="animate-fade-up stagger-4 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">সাম্প্রতিক হিসাব</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              সবুজ = আয় · লাল = খরচ · কমলা = ক্রয় · বেগুনি = স্থায়ী খরচ
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isSyncing}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 text-xs font-bold text-brand-700 transition hover:bg-brand-100 active:scale-95 disabled:opacity-60 dark:bg-brand-900/40 dark:text-brand-300"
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
          emptyText="আজ এখনো কোনো হিসাব যোগ করা হয়নি — উপরের রঙিন বাটন থেকে শুরু করুন!"
        />
      </div>

      {/* Toggleable Advanced Details: Cash Drawer, Payment Breakdown, Charts */}
      <div className="animate-fade-up stagger-5 space-y-3">
        <button
          type="button"
          onClick={() => setShowInsights((s) => !s)}
          className="flex min-h-[44px] w-full items-center justify-between rounded-2xl border border-brand-100 bg-white px-4 text-sm font-bold text-brand-800 shadow-xs transition hover:bg-brand-50/50 dark:border-slate-800 dark:bg-slate-900 dark:text-brand-300"
        >
          <span>ক্যাশ ড্রয়ার, পেমেন্ট মাধ্যম ও গ্রাফ দেখুন</span>
          {showInsights ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showInsights && (
          <div className="animate-fade-up space-y-3">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* Cash Drawer Card */}
              <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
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
                      className="rounded-lg bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 hover:bg-brand-100 dark:bg-brand-900/40 dark:text-brand-300"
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
                      className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] shrink-0 rounded-xl bg-brand-600 px-4 text-xs font-bold text-white"
                    >
                      সেভ
                    </button>
                  </form>
                ) : (
                  <div className="mt-3">
                    <p className="text-3xl font-bold tabular-nums text-brand-700 dark:text-brand-300">
                      {formatMoney(expectedCashDrawer, mode)}
                    </p>
                    <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      ওপেনিং {formatMoney(openingCash, mode)} · ক্যাশ +{formatMoney(cashSalesIn, mode)} · −{formatMoney(cashOut, mode)}
                    </p>
                  </div>
                )}
              </div>

              {/* Payment Breakdown */}
              <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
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
                        className="rounded-2xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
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

            {/* Charts */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                  বিক্রয় বনাম মোট ব্যয়
                </h3>
                <IncomeExpenseBarChart records={filteredRecords} digitMode={mode} />
              </div>
              <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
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
