import {
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Moon,
  RefreshCw,
  Shield,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import {
  AutoLockMode,
  DigitMode,
  PendingQueueItem,
  ShopSettings,
  TransactionRecord,
} from '../types';
import { apiPing, apiPost, PIN_HASH_KEY } from '../utils/api';
import {
  downloadJson,
  downloadText,
  enDigits,
  formatNumber,
  sha256PinHash,
} from '../utils/format';

interface SettingsViewProps {
  settings: ShopSettings;
  isOnline: boolean;
  backendVersion: 'v6' | 'legacy' | 'unknown';
  sessionToken: string | null;
  allRecords: TransactionRecord[];
  queue: PendingQueueItem[];
  lastSyncedText: string;
  pwaInstallable: boolean;
  pwaInstalled: boolean;
  pwaIsIOS: boolean;
  onUpdateSettings: (next: Partial<ShopSettings>) => void;
  onSyncNow: () => void;
  onLockNow: () => void;
  onImportBackup: (records: TransactionRecord[]) => void;
  onInstallPWA: () => void;
  onShowIOSGuide: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info' | 'warning') => void;
}

export function SettingsView({
  settings,
  isOnline,
  backendVersion,
  sessionToken,
  allRecords,
  queue,
  lastSyncedText,
  pwaInstallable,
  pwaInstalled,
  pwaIsIOS,
  onUpdateSettings,
  onSyncNow,
  onLockNow,
  onImportBackup,
  onInstallPWA,
  onShowIOSGuide,
  onNotify,
}: SettingsViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  // Shop profile local draft
  const [businessName, setBusinessName] = useState(settings.businessName);
  const [subtitle, setSubtitle] = useState(settings.subtitle);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [scriptUrl, setScriptUrl] = useState(settings.scriptUrl);

  // Ping test
  const [pingResult, setPingResult] = useState('');
  const [pinging, setPinging] = useState(false);

  // PIN change
  const [currentPin, setCurrentPin] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      businessName: businessName.trim() || settings.businessName,
      subtitle: subtitle.trim(),
      address: address.trim(),
      phone: enDigits(phone).trim(),
      scriptUrl: scriptUrl.trim() || settings.scriptUrl,
    });
    if (backendVersion === 'v6' && sessionToken && isOnline) {
      apiPost(scriptUrl.trim() || settings.scriptUrl, {
        action: 'saveSettings',
        businessName: businessName.trim(),
      }, sessionToken).catch(() => {});
    }
    onNotify('দোকানের তথ্য সংরক্ষিত হয়েছে', 'success');
  };

  const handlePing = async () => {
    setPinging(true);
    setPingResult('');
    try {
      const res = await apiPing(scriptUrl.trim() || settings.scriptUrl);
      if (res.status === 'success') {
        const ver = res.version === 'v6' ? 'V6 (সুরক্ষিত টোকেন সক্রিয়)' : 'V4/V5 (পুরোনো ভার্সন — V6 আপগ্রেড করতে পারবেন)';
        setPingResult(`সার্ভার সংযুক্ত · ${ver}`);
        onNotify('Google Sheet সার্ভার চালু আছে', 'success');
      } else {
        setPingResult(`সমস্যা: ${res.message || 'অজানা ত্রুটি'}`);
      }
    } catch (err) {
      setPingResult(`সংযোগ ব্যর্থ: ${err instanceof Error ? err.message : 'নেটওয়ার্ক ত্রুটি'}`);
    } finally {
      setPinging(false);
    }
  };

  const handlePinChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onNotify('PIN পরিবর্তনের জন্য ইন্টারনেট প্রয়োজন', 'error');
      return;
    }
    const np = enDigits(newPin).replace(/\D/g, '');
    if (!/^\d{4,8}$/.test(np)) {
      onNotify('নতুন PIN ৪–৮ সংখ্যার হতে হবে', 'error');
      return;
    }
    setPinBusy(true);
    try {
      const payload: Record<string, unknown> = { action: 'changePin', newPin: np };
      if (backendVersion === 'v6' && currentPin.trim()) {
        payload.currentPin = enDigits(currentPin).replace(/\D/g, '');
      } else {
        payload.recoveryPin = enDigits(recoveryPin).replace(/\D/g, '');
      }
      const res = await apiPost(settings.scriptUrl, payload, sessionToken);
      if (res.status !== 'success') throw new Error(res.message || 'আপডেট ব্যর্থ');
      localStorage.setItem(PIN_HASH_KEY, await sha256PinHash(np));
      setCurrentPin('');
      setRecoveryPin('');
      setNewPin('');
      onNotify('PIN সফলভাবে আপডেট হয়েছে', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'PIN আপডেট হয়নি', 'error');
    } finally {
      setPinBusy(false);
    }
  };

  const handleExportBackup = () => {
    downloadJson(`meghna-hisab-backup-${new Date().toISOString().slice(0, 10)}.json`, {
      exportedAt: new Date().toISOString(),
      settings,
      records: allRecords,
    });
    onNotify('সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড হয়েছে', 'success');
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const list = Array.isArray(parsed) ? parsed : parsed.records;
        if (!Array.isArray(list)) throw new Error('অবৈধ ব্যাকআপ ফাইল');
        onImportBackup(list as TransactionRecord[]);
        onNotify(`${formatNumber(list.length, settings.digitMode)}টি এন্ট্রি ইমপোর্ট করা হয়েছে`, 'success');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'ফাইল পড়া যায়নি', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const fetchAndDownload = async (path: string, filename: string, copyOnly = false) => {
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error('ফাইল পাওয়া যায়নি');
      const text = await res.text();
      if (copyOnly) {
        await navigator.clipboard.writeText(text);
        onNotify(`${filename} ক্লিপবোর্ডে কপি হয়েছে`, 'success');
      } else {
        downloadText(filename, text);
        onNotify(`${filename} ডাউনলোড হয়েছে`, 'success');
      }
    } catch {
      onNotify('ফাইলটি লোড করা যায়নি', 'error');
    }
  };

  return (
    <div className="animate-fade-up space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">সেটিংস ও আপগ্রেড</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          দোকানের তথ্য, নিরাপত্তা, থিম, ব্যাকআপ এবং Apps Script V6 ফাইল
        </p>
      </div>

      {/* Preferences Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">ডিসপ্লে থিম</p>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                settings.theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              হালকা
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                settings.theme === 'dark'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              ডার্ক
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">সংখ্যা প্রদর্শন</p>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {([
              { key: 'bn' as DigitMode, label: 'বাংলা (১২৩)' },
              { key: 'en' as DigitMode, label: 'English (123)' },
            ]).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onUpdateSettings({ digitMode: item.key })}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition ${
                  settings.digitMode === item.key
                    ? 'bg-white text-brand-700 shadow-xs dark:bg-slate-900 dark:text-brand-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            অটো-লক সময় (ব্যাকগ্রাউন্ডে গেলে)
          </label>
          <select
            value={settings.autoLock}
            onChange={(e) => onUpdateSettings({ autoLock: e.target.value as AutoLockMode })}
            className="mt-2.5 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="immediate">তাৎক্ষণিক লক</option>
            <option value="1m">১ মিনিট পর (সুপারিশকৃত)</option>
            <option value="5m">৫ মিনিট পর</option>
            <option value="off">বন্ধ রাখুন</option>
          </select>
        </div>
      </div>

      {/* Shop Profile & Script URL */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          দোকানের তথ্য ও Google Sheet সংযোগ
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              দোকানের নাম
            </label>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              মোবাইল নম্বর (রশিদ ও রিপোর্টে দেখাবে)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(enDigits(e.target.value))}
              placeholder="01XXXXXXXXX"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              সেবার বিবরণ (সাবটাইটেল)
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              ঠিকানা (রশিদে দেখাবে)
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="যেমন: বাজার রোড, দোকান নং ১২"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Google Apps Script Web App URL
            </label>
            <input
              type="url"
              value={scriptUrl}
              onChange={(e) => setScriptUrl(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-brand-600 px-5 text-xs font-bold text-white hover:bg-brand-700"
          >
            তথ্য সংরক্ষণ
          </button>
          <button
            type="button"
            onClick={handlePing}
            disabled={pinging}
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {pinging ? 'টেস্ট হচ্ছে...' : 'সার্ভার সংযোগ টেস্ট (Ping)'}
          </button>
          <button
            type="button"
            onClick={onSyncNow}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-brand-50 px-4 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-900/40 dark:text-brand-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            এখনই Sync ({formatNumber(queue.length, settings.digitMode)} Pending)
          </button>
        </div>

        {(pingResult || lastSyncedText) && (
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            {pingResult && <span className="font-semibold text-slate-700 dark:text-slate-200">{pingResult}</span>}
            {pingResult && lastSyncedText && ' · '}
            {lastSyncedText && `শেষ সিঙ্ক: ${lastSyncedText}`}
          </p>
        )}
      </form>

      {/* Security & PIN Change */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              নিরাপত্তা ও PIN পরিবর্তন
            </h3>
          </div>
          <button
            type="button"
            onClick={onLockNow}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Lock className="h-3.5 w-3.5" />
            এখনই লক করুন
          </button>
        </div>

        <form onSubmit={handlePinChange} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {backendVersion === 'v6' ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                বর্তমান PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={currentPin}
                onChange={(e) => setCurrentPin(enDigits(e.target.value).replace(/\D/g, ''))}
                placeholder="বর্তমান PIN"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Recovery PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={recoveryPin}
                onChange={(e) => setRecoveryPin(enDigits(e.target.value).replace(/\D/g, ''))}
                placeholder="Recovery PIN"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              নতুন PIN (৪–৮ সংখ্যা)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              required
              value={newPin}
              onChange={(e) => setNewPin(enDigits(e.target.value).replace(/\D/g, ''))}
              placeholder="নতুন PIN"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={pinBusy}
              className="min-h-[42px] w-full rounded-xl bg-brand-600 px-4 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {pinBusy ? 'আপডেট হচ্ছে...' : 'PIN আপডেট করুন'}
            </button>
          </div>
        </form>
      </div>

      {/* Backup & PWA Install */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            ডাটা ব্যাকআপ ও রিস্টোর
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            মোট {formatNumber(allRecords.length, settings.digitMode)}টি এন্ট্রি ডিভাইসে সংরক্ষিত আছে।
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
            >
              <Download className="h-3.5 w-3.5" />
              JSON ব্যাকআপ ডাউনলোড
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Upload className="h-3.5 w-3.5" />
              ব্যাকআপ ইমপোর্ট
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <img
              src="./icons/logo-192.png"
              alt={settings.businessName}
              referrerPolicy="no-referrer"
              className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 bg-white object-cover p-0.5 dark:border-slate-700"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">মোবাইল অ্যাপ (PWA)</h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {pwaInstalled
                  ? 'অ্যাপটি ইতিমধ্যে আপনার ডিভাইসে ইনস্টল করা আছে।'
                  : 'হোম স্ক্রিনে ইনস্টল করলে অফলাইনেও দ্রুত ব্যবহার করতে পারবেন।'}
              </p>
            </div>
          </div>
          {!pwaInstalled && (
            <div className="mt-3 flex flex-wrap gap-2">
              {pwaInstallable ? (
                <button
                  type="button"
                  onClick={onInstallPWA}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  অ্যাপ ইনস্টল করুন
                </button>
              ) : pwaIsIOS ? (
                <button
                  type="button"
                  onClick={onShowIOSGuide}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  iPhone-এ ইনস্টল নির্দেশিকা
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ব্রাউজার মেনু থেকে &ldquo;Install app / Add to Home Screen&rdquo; চাপুন।
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Download / Copy Upgraded V6 Files */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          উন্নত Google Apps Script (V6) ও PWA ফাইলসমূহ
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          আপনার পুরোনো Google Sheet-এ কোনো ডাটা ডিলিট না করেই এই ফাইলগুলো দিয়ে নিরাপদ V6 ব্যাকএন্ড আপডেট করতে পারবেন।
        </p>

        <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {[
            { name: 'Code.gs (V6)', desc: 'সেশন টোকেন, হ্যাশড PIN, লকআউট, এডিট/সফট-ডিলিট', path: './v6/Code.gs', file: 'Code.gs' },
            { name: 'README-BN.txt', desc: 'বাংলায় ধাপে ধাপে আপডেট করার নির্দেশিকা', path: './v6/README-BN.txt', file: 'README-BN.txt' },
            { name: 'manifest.json', desc: 'ইউনিফায়েড নাম ও শর্টকাটসহ PWA ম্যানিফেস্ট', path: './manifest.json', file: 'manifest.json' },
            { name: 'service-worker.js', desc: 'অফলাইন ফন্ট ক্যাশ ও ফাস্ট লোড সার্ভিস ওয়ার্কার', path: './service-worker.js', file: 'service-worker.js' },
          ].map((f) => (
            <div key={f.path} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{f.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{f.desc}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fetchAndDownload(f.path, f.file, true)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                  কপি
                </button>
                <button
                  type="button"
                  onClick={() => fetchAndDownload(f.path, f.file, false)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-brand-50 px-3 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-900/40 dark:text-brand-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  ডাউনলোড
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
