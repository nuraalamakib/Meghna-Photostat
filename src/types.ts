export type SectionKey = 'sales' | 'expense' | 'purchase' | 'fixed';

export type ViewKey =
  | 'dashboard'
  | 'sales'
  | 'expense'
  | 'purchase'
  | 'fixed'
  | 'dues'
  | 'summary'
  | 'settings';

export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank' | 'due';

export type DigitMode = 'bn' | 'en';
export type AutoLockMode = 'immediate' | '1m' | '5m' | 'off';
export type ThemeMode = 'light' | 'dark';

export interface TransactionRecord {
  transactionId: string;
  date: string; // YYYY-MM-DD
  section: SectionKey;
  name: string;
  mobile: string;
  details: string;
  note: string;
  amount: number;
  createdAt: string;
  createdAtDisplay?: string;
  paymentMethod?: PaymentMethod;
  paidAmount?: number;
  status?: 'active' | 'deleted';
  updatedAt?: string;
  deletedAt?: string;
  pendingSync?: boolean;
  pendingAction?: 'add' | 'update' | 'delete' | 'restore';
}

export interface PendingQueueItem extends TransactionRecord {
  action: 'add' | 'update' | 'delete' | 'restore';
}

export interface ShopSettings {
  businessName: string;
  subtitle: string;
  address: string;
  phone: string;
  scriptUrl: string;
  digitMode: DigitMode;
  autoLock: AutoLockMode;
  theme: ThemeMode;
  defaultOpeningCash: number;
}

export interface DateRange {
  from: string; // YYYY-MM-DD or ''
  to: string; // YYYY-MM-DD or ''
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error' | 'warning';
}

export const DEFAULT_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyEfuDKmlJhI3cjfwNZm8FDw3Uk_g-4V_wiFrwIIDX7tMwO2Kestk90sNmYGWQR0GrYhQ/exec';

export const DEFAULT_SETTINGS: ShopSettings = {
  businessName: 'মেঘনা ফটোস্ট্যাট ও অনলাইন',
  subtitle: 'ফটোকপি · অনলাইন ডিজিটাল সার্ভিস · স্টেশনারি',
  address: '',
  phone: '',
  scriptUrl: DEFAULT_SCRIPT_URL,
  digitMode: 'bn',
  autoLock: '1m',
  theme: 'light',
  defaultOpeningCash: 0,
};

export const SECTION_META: Record<
  SectionKey,
  {
    label: string;
    shortLabel: string;
    subtitle: string;
    amountLabel: string;
    detailsPlaceholder: string;
    presets: string[];
    isIncome: boolean;
    colorHex: string;
  }
> = {
  sales: {
    label: 'দৈনিক বিক্রয়',
    shortLabel: 'বিক্রয়',
    subtitle: 'ক্ষুদ্র ও বড় দৈনিক বিক্রয় দ্রুত সংরক্ষণ করুন',
    amountLabel: 'বিক্রয় (৳)',
    detailsPlaceholder: 'ফটোকপি, প্রিন্ট, অনলাইন আবেদন, স্টেশনারি...',
    presets: [
      'ফটোকপি',
      'প্রিন্ট',
      'অনলাইন আবেদন',
      'পাসপোর্ট ছবি',
      'লামিনেশন',
      'কম্পোজ',
      'স্ক্যান',
      'মোবাইল রিচার্জ',
      'স্টেশনারি',
    ],
    isIncome: true,
    colorHex: '#0f766e',
  },
  expense: {
    label: 'দৈনিক খরচ',
    shortLabel: 'খরচ',
    subtitle: 'দোকানের প্রতিদিনের ছোট-বড় খরচ লিখুন',
    amountLabel: 'খরচ (৳)',
    detailsPlaceholder: 'খরচের বিবরণ লিখুন',
    presets: ['চা / নাস্তা', 'যাতায়াত', 'খুচরা কাগজ', 'কুরিয়ার', 'মেরামত', 'পরিষ্কার সামগ্রী'],
    isIncome: false,
    colorHex: '#be123c',
  },
  purchase: {
    label: 'মাল ক্রয়',
    shortLabel: 'ক্রয়',
    subtitle: 'কাগজ, কালি ও স্টেশনারি মালামাল ক্রয়',
    amountLabel: 'মাল ক্রয় (৳)',
    detailsPlaceholder: 'কাগজ, কালি, টোনার, স্টেশনারি...',
    presets: ['A4 কাগজ রিম', 'ফটোকপি টোনার', 'প্রিন্টার কালি', 'স্টেশনারি মাল', 'লামিনেশন পাউচ', 'খাম ও ফাইল'],
    isIncome: false,
    colorHex: '#b45309',
  },
  fixed: {
    label: 'স্থায়ী খরচ',
    shortLabel: 'স্থায়ী',
    subtitle: 'মাসিক ভাড়া, বিদ্যুৎ, ইন্টারনেট ও বেতন',
    amountLabel: 'স্থায়ী খরচ (৳)',
    detailsPlaceholder: 'দোকান ভাড়া, বিদ্যুৎ, ইন্টারনেট...',
    presets: ['দোকান ভাড়া', 'বিদ্যুৎ বিল', 'ইন্টারনেট বিল', 'কর্মচারী বেতন', 'মেশিন সার্ভিসিং'],
    isIncome: false,
    colorHex: '#475569',
  },
};

export const PAYMENT_METHODS: Array<{ key: PaymentMethod; label: string; colorHex: string }> = [
  { key: 'cash', label: 'ক্যাশ', colorHex: '#059669' },
  { key: 'bkash', label: 'বিকাশ', colorHex: '#e2136e' },
  { key: 'nagad', label: 'নগদ', colorHex: '#f7941d' },
  { key: 'rocket', label: 'রকেট', colorHex: '#8c3494' },
  { key: 'bank', label: 'ব্যাংক', colorHex: '#2563eb' },
  { key: 'due', label: 'বাকি', colorHex: '#d97706' },
];

export const PAYMENT_LABEL_MAP: Record<PaymentMethod, string> = {
  cash: 'ক্যাশ',
  bkash: 'বিকাশ',
  nagad: 'নগদ',
  rocket: 'রকেট',
  bank: 'ব্যাংক',
  due: 'বাকি',
};

export const MONTH_NAMES_BN: Array<{ value: string; label: string }> = [
  { value: '01', label: 'জানুয়ারি' },
  { value: '02', label: 'ফেব্রুয়ারি' },
  { value: '03', label: 'মার্চ' },
  { value: '04', label: 'এপ্রিল' },
  { value: '05', label: 'মে' },
  { value: '06', label: 'জুন' },
  { value: '07', label: 'জুলাই' },
  { value: '08', label: 'আগস্ট' },
  { value: '09', label: 'সেপ্টেম্বর' },
  { value: '10', label: 'অক্টোবর' },
  { value: '11', label: 'নভেম্বর' },
  { value: '12', label: 'ডিসেম্বর' },
];
