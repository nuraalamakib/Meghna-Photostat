import { Check, Printer, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  DigitMode,
  PAYMENT_LABEL_MAP,
  PAYMENT_METHODS,
  PaymentMethod,
  SECTION_META,
  ShopSettings,
  TransactionRecord,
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
  sumAmount,
} from '../utils/format';
import { DateField } from './DateField';
import { RecordList } from './RecordList';

export interface ConfirmDraft {
  section: TransactionRecord['section'];
  date: string;
  dateDisplay: string;
  name: string;
  mobile: string;
  details: string;
  note: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
}

function ModalShell({
  open,
  onClose,
  maxWidth = 'max-w-xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className={`animate-sheet-up max-h-[90vh] w-full ${maxWidth} overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:animate-pop-in sm:rounded-3xl sm:p-6 dark:bg-slate-900`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden dark:bg-slate-700" />
        {children}
      </div>
    </div>
  );
}

export function ConfirmSaveModal({
  draft,
  digitMode,
  saving,
  onCancel,
  onConfirm,
}: {
  draft: ConfirmDraft | null;
  digitMode: DigitMode;
  saving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!draft) return null;
  const meta = SECTION_META[draft.section];
  const due = draft.section === 'sales' ? Math.max(0, draft.amount - draft.paidAmount) : 0;

  return (
    <ModalShell open={Boolean(draft)} onClose={onCancel} maxWidth="max-w-md">
      <div className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
          <Check className="h-7 w-7" />
        </div>
        <h3 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
          এন্ট্রিটি সংরক্ষণ করবেন?
        </h3>
        <p className="mt-1 text-3xl font-bold tabular-nums text-brand-700 dark:text-brand-400">
          {formatMoney(draft.amount, digitMode)}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {meta.label} · {draft.dateDisplay} · {PAYMENT_LABEL_MAP[draft.paymentMethod]}
        </p>
      </div>

      <dl className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50/70 px-4 text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
        {draft.name && (
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">কাস্টমারের নাম</dt>
            <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">{draft.name}</dd>
          </div>
        )}
        {draft.mobile && (
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">মোবাইল</dt>
            <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{draft.mobile}</dd>
          </div>
        )}
        {draft.details && (
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">বিবরণ</dt>
            <dd className="max-w-[65%] break-words text-right font-semibold text-slate-900 dark:text-slate-100">
              {draft.details}
            </dd>
          </div>
        )}
        {draft.note && (
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">নোট</dt>
            <dd className="max-w-[65%] break-words text-right font-medium text-slate-700 dark:text-slate-200">
              {draft.note}
            </dd>
          </div>
        )}
        {due > 0 && (
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">পরিশোধ / বাকি</dt>
            <dd className="text-right font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {formatMoney(draft.paidAmount, digitMode)} জমা · {formatMoney(due, digitMode)} বাকি
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-[44px] rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          না, ফিরে যাই
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={saving}
          className="min-h-[44px] rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {saving ? 'সংরক্ষণ হচ্ছে...' : 'হ্যাঁ, সংরক্ষণ করুন'}
        </button>
      </div>
    </ModalShell>
  );
}

export function DetailListModal({
  section,
  records,
  rangeText,
  digitMode,
  onClose,
  onEdit,
  onDelete,
  onReceipt,
}: {
  section: TransactionRecord['section'] | null;
  records: TransactionRecord[];
  rangeText: string;
  digitMode: DigitMode;
  onClose: () => void;
  onEdit: (r: TransactionRecord) => void;
  onDelete: (r: TransactionRecord) => void;
  onReceipt: (r: TransactionRecord) => void;
}) {
  if (!section) return null;
  const meta = SECTION_META[section];
  return (
    <ModalShell open={Boolean(section)} onClose={onClose} maxWidth="max-w-2xl">
      <div className="mb-3 flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            {meta.label} — বিস্তারিত
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            মোট {formatMoney(sumAmount(records), digitMode)} · {formatNumber(records.length, digitMode)}টি এন্ট্রি · {rangeText}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <RecordList
        records={records}
        digitMode={digitMode}
        onEdit={(r) => {
          onClose();
          onEdit(r);
        }}
        onDelete={onDelete}
        onReceipt={(r) => {
          onClose();
          onReceipt(r);
        }}
      />
    </ModalShell>
  );
}

export function EditRecordModal({
  record,
  onClose,
  onSave,
}: {
  record: TransactionRecord | null;
  onClose: () => void;
  onSave: (updated: TransactionRecord) => void;
}) {
  const [dateDisplay, setDateDisplay] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [amount, setAmount] = useState('');
  const [details, setDetails] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidAmount, setPaidAmount] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!record) return;
    setDateDisplay(isoToDisplay(record.date));
    setName(record.name || '');
    setMobile(record.mobile || '');
    setAmount(String(record.amount || ''));
    setDetails(record.details || '');
    setNote(record.note || '');
    setPaymentMethod(getRecordPaymentMethod(record));
    setPaidAmount(String(getRecordPaidAmount(record)));
    setErr('');
  }, [record]);

  if (!record) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const iso = displayToIso(dateDisplay);
    const numAmt = Number(enDigits(amount).replace(/,/g, ''));
    if (!iso) {
      setErr('সঠিক তারিখ দিন (dd/mm/yy)');
      return;
    }
    if (!(numAmt > 0)) {
      setErr('সঠিক টাকার পরিমাণ দিন');
      return;
    }
    const rawPaid =
      record.section === 'sales'
        ? paymentMethod === 'due'
          ? Math.min(Math.max(0, Number(enDigits(paidAmount).replace(/,/g, '') || 0)), numAmt)
          : numAmt
        : numAmt;

    onSave({
      ...record,
      date: iso,
      name: name.trim(),
      mobile: enDigits(mobile).trim(),
      details: details.trim(),
      note: note.trim(),
      amount: numAmt,
      paymentMethod,
      paidAmount: rawPaid,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <ModalShell open={Boolean(record)} onClose={onClose} maxWidth="max-w-lg">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          এন্ট্রি সম্পাদনা ({SECTION_META[record.section].label})
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <DateField label="তারিখ" value={dateDisplay} onChange={setDateDisplay} required />
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              {SECTION_META[record.section].amountLabel}
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => setAmount(enDigits(e.target.value))}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        {record.section === 'sales' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                কাস্টমারের নাম
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                মোবাইল
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={mobile}
                onChange={(e) => setMobile(enDigits(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            পেমেন্ট মাধ্যম
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PAYMENT_METHODS.filter((m) => record.section === 'sales' || m.key !== 'due').map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setPaymentMethod(m.key);
                  if (m.key !== 'due') setPaidAmount(amount);
                }}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition ${
                  paymentMethod === m.key
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {record.section === 'sales' && paymentMethod === 'due' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              ইতিমধ্যে পরিশোধিত টাকা (৳)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={paidAmount}
              onChange={(e) => setPaidAmount(enDigits(e.target.value))}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            বিবরণ
          </label>
          <input
            type="text"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            নোট
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        {err && <p className="text-xs font-medium text-rose-600">{err}</p>}

        <div className="grid grid-cols-2 gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-slate-100 text-sm font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
          >
            বাতিল
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700"
          >
            পরিবর্তন সংরক্ষণ
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ReceiptModal({
  record,
  settings,
  onClose,
}: {
  record: TransactionRecord | null;
  settings: ShopSettings;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!record) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [record, onClose]);

  if (!record) return null;
  const paid = getRecordPaidAmount(record);
  const due = getRecordDueAmount(record);
  const pm = getRecordPaymentMethod(record);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:static print:bg-white print:p-0 print:backdrop-blur-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-slate-900 shadow-2xl print:max-w-full print:rounded-none print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-dashed border-slate-300 pb-3 text-center">
          <img
            src="./assets/aistudio/Untitled-1_493c81d9.jpg"
            alt={settings.businessName}
            referrerPolicy="no-referrer"
            className="mx-auto mb-2 h-14 w-14 rounded-full object-cover"
          />
          <h3 className="text-lg font-bold text-brand-800">{settings.businessName}</h3>
          <p className="text-xs text-slate-600">{settings.subtitle}</p>
          {settings.address && <p className="mt-0.5 text-[11px] text-slate-500">{settings.address}</p>}
          {settings.phone && <p className="text-[11px] tabular-nums text-slate-500">মোবাইল: {settings.phone}</p>}
          <p className="mt-2 text-xs font-semibold tracking-wide text-slate-700">নগদ / সার্ভিস রশিদ</p>
        </div>

        <div className="mt-3 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">রশিদ নং:</span>
            <span className="font-mono font-medium">{record.transactionId.slice(0, 16)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">তারিখ:</span>
            <span className="tabular-nums">{isoToDisplay(record.date)}</span>
          </div>
          {record.name && (
            <div className="flex justify-between">
              <span className="text-slate-500">কাস্টমার:</span>
              <span className="font-semibold">{record.name}</span>
            </div>
          )}
          {record.mobile && (
            <div className="flex justify-between">
              <span className="text-slate-500">মোবাইল:</span>
              <span className="tabular-nums">{record.mobile}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">মাধ্যম:</span>
            <span>{PAYMENT_LABEL_MAP[pm]}</span>
          </div>
        </div>

        <div className="my-3 border-y border-dashed border-slate-300 py-3 text-xs">
          <p className="font-semibold text-slate-800">{record.details || SECTION_META[record.section].label}</p>
          {record.note && <p className="mt-1 text-slate-500">{record.note}</p>}
        </div>

        <div className="space-y-1 text-sm tabular-nums">
          <div className="flex justify-between font-bold">
            <span>মোট বিল</span>
            <span>{formatMoney(record.amount, settings.digitMode)}</span>
          </div>
          <div className="flex justify-between text-xs text-slate-600">
            <span>পরিশোধিত</span>
            <span>{formatMoney(paid, settings.digitMode)}</span>
          </div>
          {due > 0 && (
            <div className="flex justify-between text-xs font-semibold text-amber-700">
              <span>বাকি</span>
              <span>{formatMoney(due, settings.digitMode)}</span>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-between text-[11px] text-slate-500">
          <span>ক্রেতার স্বাক্ষর</span>
          <span>বিক্রেতার স্বাক্ষর</span>
        </div>

        <div className="no-print mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl bg-slate-100 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            বন্ধ করুন
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Printer className="h-4 w-4" />
            প্রিন্ট
          </button>
        </div>
      </div>
    </div>
  );
}

export function CollectDueModal({
  record,
  digitMode,
  onClose,
  onCollect,
}: {
  record: TransactionRecord | null;
  digitMode: DigitMode;
  onClose: () => void;
  onCollect: (record: TransactionRecord, collectAmount: number, method: PaymentMethod) => void;
}) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');

  useEffect(() => {
    if (!record) return;
    setAmount(String(getRecordDueAmount(record)));
    setMethod('cash');
  }, [record]);

  if (!record) return null;
  const due = getRecordDueAmount(record);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const val = Number(enDigits(amount).replace(/,/g, ''));
    if (!(val > 0)) return;
    onCollect(record, Math.min(val, due), method);
  };

  return (
    <ModalShell open={Boolean(record)} onClose={onClose} maxWidth="max-w-sm">
      <h3 className="text-lg font-bold text-slate-900 dark:text-white">বাকি টাকা আদায়</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {record.name || 'কাস্টমার'} · মোট বাকি {formatMoney(due, digitMode)}
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            আদায়কৃত টাকা (৳)
          </label>
          <input
            type="text"
            inputMode="decimal"
            required
            value={amount}
            onChange={(e) => setAmount(enDigits(e.target.value))}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-base font-bold tabular-nums outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            যে মাধ্যমে জমা হলো
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PAYMENT_METHODS.filter((m) => m.key !== 'due').map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMethod(m.key)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold ${
                  method === m.key
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-slate-100 text-sm font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            বাতিল
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700"
          >
            আদায় নিশ্চিত
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function IOSInstallModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ModalShell open={open} onClose={onClose} maxWidth="max-w-sm">
      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
        iPhone / iPad-এ ইনস্টল করুন
      </h3>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-300">
        <li>Safari ব্রাউজারের নিচের <strong>Share</strong> বাটনে চাপুন।</li>
        <li>নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।</li>
        <li>উপরের ডানদিকের <strong>Add</strong> বাটনে ট্যাপ করুন।</li>
      </ol>
      <button
        type="button"
        onClick={onClose}
        className="mt-5 min-h-[44px] w-full rounded-xl bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700"
      >
        বুঝেছি
      </button>
    </ModalShell>
  );
}
