import { Search, X } from 'lucide-react';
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
  sumAmount,
  todayIso,
} from '../utils/format';
import { DateField } from './DateField';
import { ConfirmDraft } from './Modals';
import { RecordList } from './RecordList';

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

  // List search & filter
  const [search, setSearch] = useState('');
  const [pmFilter, setPmFilter] = useState<'all' | PaymentMethod>('all');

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
      if (parts.includes(preset)) return prev;
      return `${prev.trim()}, ${preset}`;
    });
  };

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
        details: details.trim(),
        note: note.trim(),
        amount: cleanAmt,
        paymentMethod,
        paidAmount,
      },
      () => {
        // Keep dateDisplay intact so entering multiple past-date rows stays effortless!
        setName('');
        setMobile('');
        setAmount('');
        setDetails('');
        setNote('');
        setPaidNow('');
        setPaymentMethod('cash');
      }
    );
  };

  const numAmount = Number(enDigits(amount).replace(/,/g, '') || 0);
  const numPaid = Number(enDigits(paidNow).replace(/,/g, '') || 0);
  const previewDue = paymentMethod === 'due' && numAmount > 0 ? Math.max(0, numAmount - numPaid) : 0;

  const sectionGradient: Record<SectionKey, string> = {
    sales: 'from-emerald-500 to-green-600 shadow-emerald-600/20',
    expense: 'from-rose-500 to-pink-600 shadow-rose-600/20',
    purchase: 'from-amber-500 to-orange-500 shadow-amber-500/20',
    fixed: 'from-indigo-500 to-violet-600 shadow-indigo-600/20',
  };

  return (
    <div className="animate-fade-up space-y-5">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r p-5 text-white shadow-lg ${sectionGradient[section]}`}
      >
        <div>
          <h2 className="text-2xl font-bold">{meta.label}</h2>
          <p className="mt-0.5 text-xs text-white/90">{meta.subtitle}</p>
        </div>
        <div className="rounded-2xl bg-white/20 px-4 py-2 text-right backdrop-blur-xs">
          <p className="text-[11px] text-white/85">{rangeText} · মোট</p>
          <p className="text-xl font-bold tabular-nums">
            {formatMoney(sumAmount(records), digitMode)}
          </p>
        </div>
      </div>

      {/* Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Quick Service Presets */}
        <div className="mb-4">
          <p className="mb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            দ্রুত নির্বাচন (এক ট্যাপে বিবরণে যোগ হবে)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {meta.presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handlePresetClick(preset)}
                className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-brand-600 dark:hover:bg-brand-900/30"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>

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

          {section === 'sales' && (
            <>
              <div>
                <label
                  htmlFor="sales-name"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  কাস্টমারের নাম {paymentMethod === 'due' ? '(বাকির জন্য আবশ্যক)' : '(ঐচ্ছিক)'}
                </label>
                <input
                  id="sales-name"
                  type="text"
                  required={paymentMethod === 'due'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="কাস্টমারের নাম"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="sales-mobile"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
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
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </>
          )}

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

          <div className="sm:col-span-2">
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
        </div>

        <button
          type="submit"
          className={`mt-4 min-h-[48px] w-full rounded-2xl bg-gradient-to-r px-5 text-sm font-bold text-white shadow-md transition hover:brightness-105 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${sectionGradient[section]}`}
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
