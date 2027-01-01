import {
  DigitMode,
  MONTH_NAMES_BN,
  PAYMENT_LABEL_MAP,
  PaymentMethod,
  SECTION_META,
  ShopSettings,
  TransactionRecord,
} from '../types';

const BN_TO_EN: Record<string, string> = {
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

const EN_TO_BN: Record<string, string> = {
  '0': '০', '1': '১', '2': '২', '3': '৩', '4': '৪',
  '5': '৫', '6': '৬', '7': '৭', '8': '৮', '9': '৯',
};

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function enDigits(value: string | number | undefined | null): string {
  return String(value ?? '').replace(/[০-৯]/g, (d) => BN_TO_EN[d] ?? d);
}

export function bnDigits(value: string | number | undefined | null): string {
  return String(value ?? '').replace(/[0-9]/g, (d) => EN_TO_BN[d] ?? d);
}

export function formatDigits(value: string | number, mode: DigitMode): string {
  return mode === 'bn' ? bnDigits(value) : enDigits(value);
}

export function formatMoney(amount: number, mode: DigitMode = 'bn'): string {
  const num = Number(amount || 0);
  const absFormatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: num % 1 !== 0 ? 2 : 0,
  }).format(Math.abs(num));
  const sign = num < 0 ? '−' : '';
  return `${sign}৳ ${formatDigits(absFormatted, mode)}`;
}

export function formatNumber(value: number, mode: DigitMode = 'bn'): string {
  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
  return formatDigits(formatted, mode);
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function offsetIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isoToDisplay(iso: string): string {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1].slice(-2)}` : iso;
}

export function displayToIso(display: string): string {
  const normalized = enDigits(display).trim();
  const m = normalized.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
  if (!m) return '';
  const y = 2000 + Number(m[3]);
  const mo = Number(m[2]);
  const d = Number(m[1]);
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d) {
    return `${y}-${pad2(mo)}-${pad2(d)}`;
  }
  return '';
}

export function maskDateInput(raw: string): string {
  const digits = enDigits(raw).replace(/\D/g, '').slice(0, 6);
  if (digits.length > 4) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

export function formatTimeDisplay(isoDateTime?: string): string {
  if (!isoDateTime) return '';
  const d = new Date(isoDateTime);
  if (isNaN(d.getTime())) return '';
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)} ${pad2(h)}:${pad2(d.getMinutes())} ${ampm}`;
}

export function monthLabelBn(monthCode: string): string {
  return MONTH_NAMES_BN.find((m) => m.value === monthCode)?.label ?? monthCode;
}

export function monthRange(year: number, monthIndex0: number): { from: string; to: string } {
  const first = new Date(year, monthIndex0, 1);
  const last = new Date(year, monthIndex0 + 1, 0);
  return {
    from: `${first.getFullYear()}-${pad2(first.getMonth() + 1)}-${pad2(first.getDate())}`,
    to: `${last.getFullYear()}-${pad2(last.getMonth() + 1)}-${pad2(last.getDate())}`,
  };
}

export function getRecordPaymentMethod(r: TransactionRecord): PaymentMethod {
  return r.paymentMethod || 'cash';
}

export function getRecordPaidAmount(r: TransactionRecord): number {
  if (r.section !== 'sales') return Number(r.amount || 0);
  const pm = getRecordPaymentMethod(r);
  if (typeof r.paidAmount === 'number' && !isNaN(r.paidAmount)) {
    return Math.min(Math.max(0, r.paidAmount), Number(r.amount || 0));
  }
  return pm === 'due' ? 0 : Number(r.amount || 0);
}

export function getRecordDueAmount(r: TransactionRecord): number {
  if (r.section !== 'sales') return 0;
  return Math.max(0, Number(r.amount || 0) - getRecordPaidAmount(r));
}

export function sumAmount(records: TransactionRecord[]): number {
  return records.reduce((acc, r) => acc + Number(r.amount || 0), 0);
}

export function sortNewestFirst(a: TransactionRecord, b: TransactionRecord): number {
  const aKey = a.createdAt || `${a.date}T00:00:00.000Z`;
  const bKey = b.createdAt || `${b.date}T00:00:00.000Z`;
  return String(bKey).localeCompare(String(aKey));
}

export function generateTxId(): string {
  return `DS-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function safeJsonGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeJsonSet(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage quota or privacy mode fallback
  }
}

export async function sha256PinHash(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`digital-seba-v6|${pin}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function sanitizePhone(mobile: string): string {
  const digits = enDigits(mobile).replace(/\D/g, '');
  return digits;
}

export function getWhatsAppUrl(mobile: string, text: string): string {
  let digits = sanitizePhone(mobile);
  if (digits.startsWith('01') && digits.length === 11) {
    digits = `88${digits}`;
  }
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Prevent Excel formula injection on CSV export too
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, records: TransactionRecord[]): void {
  const headers = [
    'Transaction ID',
    'Date',
    'Category',
    'Customer Name',
    'Mobile',
    'Details',
    'Note',
    'Payment Method',
    'Amount',
    'Paid Amount',
    'Due Amount',
    'Created At',
  ];
  const rows = records.map((r) => [
    r.transactionId,
    isoToDisplay(r.date),
    SECTION_META[r.section].label,
    r.name,
    r.mobile,
    r.details,
    r.note,
    PAYMENT_LABEL_MAP[getRecordPaymentMethod(r)],
    Number(r.amount || 0).toFixed(2),
    getRecordPaidAmount(r).toFixed(2),
    getRecordDueAmount(r).toFixed(2),
    r.createdAtDisplay || formatTimeDisplay(r.createdAt),
  ]);
  const csvBody = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  // UTF-8 BOM so Microsoft Excel renders Bengali perfectly
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' });
  triggerDownload(blob, filename);
}

export function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
  triggerDownload(blob, filename);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildSummaryText(
  title: string,
  records: TransactionRecord[],
  settings: ShopSettings
): string {
  const mode = settings.digitMode;
  const sales = records.filter((r) => r.section === 'sales');
  const expense = records.filter((r) => r.section === 'expense');
  const purchase = records.filter((r) => r.section === 'purchase');
  const fixed = records.filter((r) => r.section === 'fixed');
  const sSum = sumAmount(sales);
  const eSum = sumAmount(expense);
  const pSum = sumAmount(purchase);
  const fSum = sumAmount(fixed);
  const net = sSum - eSum - pSum - fSum;
  const dueSum = sales.reduce((acc, r) => acc + getRecordDueAmount(r), 0);

  return [
    `*${settings.businessName}*`,
    title,
    `----------------------`,
    `মোট বিক্রয়: ${formatMoney(sSum, mode)} (${formatNumber(sales.length, mode)}টি)`,
    `দৈনিক খরচ: ${formatMoney(eSum, mode)}`,
    `মাল ক্রয়: ${formatMoney(pSum, mode)}`,
    `স্থায়ী খরচ: ${formatMoney(fSum, mode)}`,
    `----------------------`,
    `নিট হিসাব: ${formatMoney(net, mode)} (${net >= 0 ? 'লাভ' : 'ঘাটতি'})`,
    dueSum > 0 ? `মোট বাকি: ${formatMoney(dueSum, mode)}` : '',
    settings.phone ? `মোবাইল: ${settings.phone}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
