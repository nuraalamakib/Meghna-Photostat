import { ChevronDown, ChevronUp, Plus, Search, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  DigitMode,
  PAYMENT_METHODS,
  PaymentMethod,
  SECTION_META,
  SectionKey,
  TransactionRecord,
} from '../types';
import {
  displayToIso,
  enDigits,
  formatMoney,
  formatNumber,
  getRecordPaymentMethod,
  isoToDisplay,
  safeJsonGet,
  safeJsonSet,
  sumAmount,
  todayIso,
} from '../utils/format';
import { DateField } from './DateField';
import { ConfirmDraft } from './Modals';
import { RecordList } from './RecordList';

const PRESET_STATS_KEY = 'ds_v6_preset_stats';

type PresetStatsMap = Partial<Record<SectionKey, Record<string, number>>>;

function splitDetailTokens(text: string): string[] {
  return text
    .split(/[,،]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 40);
}

interface EntryFormViewProps {
  section: SectionKey;
  records: TransactionRecord[];
  rangeText: string;
  digitMode: DigitMode;
  onRequestSave: (draft: ConfirmDraft, onSavedReset: () => void) => void;
  onEdit: (record: TransactionRecord) => void;
  onDelete: (record: TransactionRecord) => void;
  onReceipt: (record: TransactionRecord) => void;
  onNotify: (msg: string, tone?: 'error' | 'warning' | 'success') => void;
}

export function EntryFormView({
  section,
  records,
  rangeText,
  digitMode,
  onRequestSave,
  onEdit,
  onDelete,
  onReceipt,
  onNotify,
}: EntryFormViewProps) {
  const meta = SECTION_META[section];

  // Preserves selected date across submissions for past-date bookkeeping!
  const [dateDisplay, setDateDisplay] = useState(() => isoToDisplay(todayIso()));
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [amount, setAmount] = useState('');
  const [details, setDetails] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidNow, setPaidNow] = useState('');
  const [showCustomer, setShowCustomer] = useState(false);

  // Smart presets: learns new entries & auto-sorts most frequently used items first
  const [presetStats, setPresetStats] = useState<PresetStatsMap>(() =>
    safeJsonGet<PresetStatsMap>(PRESET_STATS_KEY, {})
  );

  // List search & filter
  const [search, setSearch] = useState('');
  const [pmFilter, setPmFilter] = useState<'all' | PaymentMethod>('all');

  const sortedPresets = useMemo(() => {
    const counts = presetStats[section] ?? {};
    const seen = new Map<string, { label: string; count: number; order: number }>();
    let order = 0;

    // Add default presets first for stable tie ordering
    for (const label of meta.presets) {
      const clean = label.trim();
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, { label: clean, count: counts[clean] ?? 0, order: order++ });
      }
    }

    // Merge learned custom presets and counts (case-insensitive match keeps canonical label)
    for (const [rawLabel, count] of Object.entries(counts)) {
      const clean = rawLabel.trim();
      if (!clean || !(count > 0)) continue;
      const key = clean.toLowerCase();
      const existing = seen.get(key);
      if (existing) {
        existing.count = Math.max(existing.count, count);
      } else {
        seen.set(key, { label: clean, count, order: order++ });
      }
    }

    return Array.from(seen.values())
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.order - b.order;
      })
      .map(({ label, count }) => ({ label, count }));
  }, [meta.presets, presetStats, section]);

  const recordPresetUsage = (text: string, incrementBy = 1) => {
    const tokens = splitDetailTokens(text);
    if (tokens.length === 0) return;

    setPresetStats((prev) => {
      const current = { ...(prev[section] ?? {}) };
      for (const token of tokens) {
        const matchKey = Object.keys(current).find((k) => k.toLowerCase() === token.toLowerCase());
        const targetKey = matchKey ?? token;
        current[targetKey] = (current[targetKey] ?? 0) + incrementBy;
      }
      const next: PresetStatsMap = { ...prev, [section]: current };
      safeJsonSet(PRESET_STATS_KEY, next);
      return next;
    });
  };

  const hasNewTokenInDetails = useMemo(() => {
    const tokens = splitDetailTokens(details);
    if (tokens.length === 0) return false;
    const existingKeys = new Set(sortedPresets.map((p) => p.label.toLowerCase()));
    return tokens.some((t) => !existingKeys.has(t.toLowerCase()));
  }, [details, sortedPresets]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (pmFilter !== 'all' && getRecordPaymentMethod(r) !== pmFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.mobile.toLowerCase().includes(q) ||
        r.details.toLowerCase().includes(q) ||
        r.note.toLowerCase().includes(q)
      );
    });
  }, [records, search, pmFilter]);

  const handlePresetClick = (preset: string) => {
    setDetails((prev) => {
      if (!prev.trim()) return preset;
      const parts = prev.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.some((p) => p.toLowerCase() === preset.toLowerCase())) return prev;
      return `${prev.trim()}, ${preset}`;
    });
  };

  const handleAddCustomPresetNow = () => {
    const tokens = splitDetailTokens(details);
    if (tokens.length === 0) return;
    recordPresetUsage(details, 1);
    onNotify('নতুন দ্রুত বাটন উপরে যোগ হয়েছে', 'success');
  };

  const isCustomerOpen =
    showCustomer || paymentMethod === 'due' || Boolean(name.trim() || mobile.trim());

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const iso = displayToIso(dateDisplay);
    if (!iso) {
      onNotify('সঠিক তারিখ দিন (dd/mm/yy)', 'error');
      return;
    }
    const cleanAmt = Number(enDigits(amount).replace(/,/g, ''));
    if (!(cleanAmt > 0)) {
      onNotify('সঠিক টাকার পরিমাণ দিন', 'error');
      return;
    }
    if (section !== 'sales' && !details.trim()) {
      onNotify('বিবরণ লেখা প্রয়োজন', 'error');
      return;
    }
    if (section === 'sales' && paymentMethod === 'due' && !name.trim()) {
      setShowCustomer(true);
      onNotify('বাকির জন্য কাস্টমারের নাম লেখা প্রয়োজন', 'error');
      return;
    }

    const savedDetailsText = details.trim();
    const paidAmount =
      section === 'sales'
        ? paymentMethod === 'due'
          ? Math.min(Math.max(0, Number(enDigits(paidNow).replace(/,/g, '') || 0)), cleanAmt)
          : cleanAmt
        : cleanAmt;

    onRequestSave(
      {
        section,
        date: iso,
        dateDisplay,
        name: name.trim(),
        mobile: enDigits(mobile).trim(),
        details: savedDetailsText,
        note: note.trim(),
        amount: cleanAmt,
        paymentMethod,
        paidAmount,
      },
      () => {
        if (savedDetailsText) {
          recordPresetUsage(savedDetailsText, 1);
        }
        // Keep dateDisplay intact so entering multiple past-date rows stays effortless!
        setName('');
        setMobile('');
        setAmount('');
        setDetails('');
        setNote('');
        setPaidNow('');
        setPaymentMethod('cash');
        setShowCustomer(false);
      }
    );
  };

  const numAmount = Number(enDigits(amount).replace(/,/g, '') || 0);
  const numPaid = Number(enDigits(paidNow).replace(/,/g, '') || 0);
  const previewDue = paymentMethod === 'due' && numAmount > 0 ? Math.max(0, numAmount - numPaid) : 0;

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{meta.label}</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{meta.subtitle}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{rangeText} · মোট</p>
          <p
            className={`text-xl font-bold tabular-nums ${
              meta.isIncome
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatMoney(sumAmount(records), digitMode)}
          </p>
        </div>
      </div>

      {/* Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <DateField
            id={`${section}-date`}
            label="তারিখ"
            value={dateDisplay}
            onChange={setDateDisplay}
            required
          />

          <div>
            <label
              htmlFor={`${section}-amount`}
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              {meta.amountLabel}
            </label>
            <input
              id={`${section}-amount`}
              type="text"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => setAmount(enDigits(e.target.value))}
              placeholder="0"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-base font-bold tabular-nums text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-brand-900/50"
            />
          </div>

          {/* Payment Method */}
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
              পেমেন্ট মাধ্যম
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_METHODS.filter((m) => section === 'sales' || m.key !== 'due').map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setPaymentMethod(m.key)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition ${
                    paymentMethod === m.key
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {section === 'sales' && paymentMethod === 'due' && (
            <div className="sm:col-span-2">
              <label
                htmlFor="sales-paid"
                className="mb-1 block text-xs font-medium text-amber-700 dark:text-amber-400"
              >
                এখন জমা দিয়েছেন (আংশিক হলে লিখুন, সম্পূর্ণ বাকি থাকলে 0 রাখুন)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  id="sales-paid"
                  type="text"
                  inputMode="decimal"
                  value={paidNow}
                  onChange={(e) => setPaidNow(enDigits(e.target.value))}
                  placeholder="0"
                  className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-amber-500 sm:max-w-xs dark:border-amber-700/60 dark:bg-amber-950/20 dark:text-white"
                />
                <span className="text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                  অবশিষ্ট বাকি: {formatMoney(previewDue, digitMode)}
                </span>
              </div>
            </div>
          )}

          {/* Quick Service Presets paired directly above বিবরণ */}
          <div className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-3 sm:col-span-2 dark:border-slate-700/70 dark:bg-slate-800/40">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                দ্রুত নির্বাচন (এক ট্যাপে বিবরণে যোগ হবে)
              </p>
              {hasNewTokenInDetails && (
                <button
                  type="button"
                  onClick={handleAddCustomPresetNow}
                  className="inline-flex min-h-[26px] items-center gap-1 rounded-lg bg-brand-600 px-2 text-[11px] font-semibold text-white transition hover:bg-brand-700"
                >
                  <Plus className="h-3 w-3" />
                  বাটন হিসেবে যোগ করুন
                </button>
              )}
            </div>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {sortedPresets.map(({ label: preset, count }) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className={`min-h-[32px] rounded-lg border px-2.5 text-xs font-medium transition ${
                    count > 0
                      ? 'border-brand-200 bg-brand-50/70 text-brand-800 hover:border-brand-400 hover:bg-brand-100/80 dark:border-brand-700/70 dark:bg-brand-900/30 dark:text-brand-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-brand-600 dark:hover:bg-brand-900/30'
                  }`}
                >
                  + {preset}
                </button>
              ))}
            </div>

            <label
              htmlFor={`${section}-details`}
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              বিবরণ
            </label>
            <input
              id={`${section}-details`}
              type="text"
              required={section !== 'sales'}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={meta.detailsPlaceholder}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
              নতুন কিছু লিখে সেভ করলে তা অটো বাটন হিসেবে উপরে যোগ হবে এবং বেশি ব্যবহৃত আইটেম আগে থাকবে।
            </p>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`${section}-note`}
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              নোট (ঐচ্ছিক)
            </label>
            <textarea
              id={`${section}-note`}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="অতিরিক্ত কোনো তথ্য..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {/* Compact collapsible Customer Name & Mobile right above Submit button */}
          {section === 'sales' && (
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={() => setShowCustomer((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-[11px] font-medium text-slate-500 transition hover:border-slate-300 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <span>
                  কাস্টমারের নাম ও মোবাইল{' '}
                  {paymentMethod === 'due' ? '(বাকির জন্য আবশ্যক)' : '(ঐচ্ছিক)'}
                </span>
                {isCustomerOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {isCustomerOpen && (
                <div className="mt-2 grid grid-cols-1 gap-2 rounded-xl border border-slate-200/70 bg-slate-50/50 p-2.5 sm:grid-cols-2 dark:border-slate-700/70 dark:bg-slate-800/40">
                  <div>
                    <label
                      htmlFor="sales-name"
                      className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                    >
                      কাস্টমারের নাম {paymentMethod === 'due' ? '(আবশ্যক)' : '(ঐচ্ছিক)'}
                    </label>
                    <input
                      id="sales-name"
                      type="text"
                      required={paymentMethod === 'due'}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="কাস্টমারের নাম"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sales-mobile"
                      className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                    >
                      মোবাইল (ঐচ্ছিক)
                    </label>
                    <input
                      id="sales-mobile"
                      type="tel"
                      inputMode="tel"
                      value={mobile}
                      onChange={(e) => setMobile(enDigits(e.target.value))}
                      placeholder="01XXXXXXXXX"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs tabular-nums text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="submit"
          className="mt-4 min-h-[46px] w-full rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition hover:bg-brand-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          {meta.label} সংরক্ষণ করুন
        </button>
      </form>

      {/* Search + Payment Filter + List */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="নাম, মোবাইল বা বিবরণ দিয়ে খুঁজুন..."
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 text-xs text-slate-900 outline-none transition focus:border-brand-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="সার্চ মুছুন"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setPmFilter('all')}
              className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium ${
                pmFilter === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              সব
            </button>
            {PAYMENT_METHODS.filter((m) => section === 'sales' || m.key !== 'due').map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setPmFilter(m.key)}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium ${
                  pmFilter === m.key
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <p className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">
          {formatNumber(filteredRecords.length, digitMode)}টি এন্ট্রি · মোট{' '}
          <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">
            {formatMoney(sumAmount(filteredRecords), digitMode)}
          </span>
        </p>

        <RecordList
          records={filteredRecords}
          digitMode={digitMode}
          onEdit={onEdit}
          onDelete={onDelete}
          onReceipt={onReceipt}
        />
      </div>
    </div>
  );
}
