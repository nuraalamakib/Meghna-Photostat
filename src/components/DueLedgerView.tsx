import { MessageSquare, Phone, Search, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DigitMode, ShopSettings, TransactionRecord } from '../types';
import {
  formatMoney,
  formatNumber,
  getRecordDueAmount,
  getRecordPaidAmount,
  getWhatsAppUrl,
  isoToDisplay,
  sanitizePhone,
} from '../utils/format';

interface DueLedgerViewProps {
  allRecords: TransactionRecord[];
  digitMode: DigitMode;
  settings: ShopSettings;
  onCollect: (record: TransactionRecord) => void;
}

export function DueLedgerView({ allRecords, digitMode, settings, onCollect }: DueLedgerViewProps) {
  const [search, setSearch] = useState('');

  const dueRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRecords
      .filter((r) => r.section === 'sales' && getRecordDueAmount(r) > 0)
      .filter((r) => {
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.mobile.toLowerCase().includes(q) ||
          r.details.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [allRecords, search]);

  const totalDue = dueRecords.reduce((acc, r) => acc + getRecordDueAmount(r), 0);

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-amber-500 to-orange-500 p-5 text-white shadow-lg shadow-amber-500/20">
        <div>
          <h2 className="text-2xl font-bold">বাকি খাতা</h2>
          <p className="mt-0.5 text-xs text-white/90">
            কাস্টমারদের বাকি টাকা, আংশিক আদায় ও তাগাদা
          </p>
        </div>
        <div className="rounded-2xl bg-white/20 px-4 py-2 text-right backdrop-blur-xs">
          <p className="text-[11px] text-white/85">মোট পাওনা বাকি</p>
          <p className="text-xl font-bold tabular-nums sm:text-2xl">
            {formatMoney(totalDue, digitMode)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative mb-4 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="কাস্টমারের নাম বা মোবাইল খুঁজুন..."
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-brand-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        {dueRecords.length === 0 ? (
          <div className="py-12 text-center">
            <Wallet className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-medium text-slate-500 dark:text-slate-400">
              বর্তমানে কোনো বাকি হিসাব নেই
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {dueRecords.map((r) => {
              const paid = getRecordPaidAmount(r);
              const due = getRecordDueAmount(r);
              const phone = sanitizePhone(r.mobile);
              const reminderText = `আসসালামু আলাইকুম ${r.name || ''}। ${settings.businessName}-এ আপনার ${isoToDisplay(r.date)} তারিখের বিলের ${formatMoney(due, digitMode)} বাকি আছে। সুবিধামতো পরিশোধ করার অনুরোধ রইল।`;
              const waUrl = getWhatsAppUrl(r.mobile, reminderText);

              return (
                <li
                  key={r.transactionId}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {r.name || 'নামবিহীন কাস্টমার'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {r.details || 'বিক্রয়'}
                    </p>
                    <p className="mt-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {isoToDisplay(r.date)}
                      {r.mobile ? ` · ${r.mobile}` : ''}
                      {' · '}মোট {formatMoney(r.amount, digitMode)} · জমা {formatMoney(paid, digitMode)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
                    <span className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
                      বাকি {formatMoney(due, digitMode)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {phone && (
                        <a
                          href={`tel:${phone}`}
                          aria-label="কল করুন"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-brand-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      )}
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="WhatsApp তাগাদা"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                        >
                          <MessageSquare className="h-4 w-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onCollect(r)}
                        className="min-h-[36px] rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white transition hover:bg-brand-700"
                      >
                        আদায় করুন
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">
          মোট বাকি এন্ট্রি: {formatNumber(dueRecords.length, digitMode)}টি
        </p>
      </div>
    </div>
  );
}
