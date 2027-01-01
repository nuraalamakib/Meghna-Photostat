import { Eye, EyeOff, KeyRound, Loader2, Lock, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { ShopSettings } from '../types';
import { enDigits, sha256PinHash } from '../utils/format';
import { apiPost, PIN_HASH_KEY } from '../utils/api';

interface LockScreenProps {
  settings: ShopSettings;
  isOnline: boolean;
  onUnlock: (token: string | null, backendVersion: 'v6' | 'legacy', serverBusinessName?: string) => void;
  lockReason?: string;
}

const MAX_LOCAL_FAILS = 5;
const LOCK_DURATION_MS = 60 * 1000 * 5; // 5 minutes
const LOCKOUT_KEY = 'ds_v6_lockout_until';
const FAIL_COUNT_KEY = 'ds_v6_fail_count';

export function LockScreen({ settings, isOnline, onUnlock, lockReason }: LockScreenProps) {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [statusMsg, setStatusMsg] = useState(lockReason || 'নিরাপদ প্রবেশের জন্য আপনার PIN দিন');
  const [statusTone, setStatusTone] = useState<'normal' | 'error' | 'ok'>('normal');
  const [checking, setChecking] = useState(false);
  const [shake, setShake] = useState(false);
  const [lockoutLeft, setLockoutLeft] = useState(0);

  // Recovery modal state
  const [showRecover, setShowRecover] = useState(false);
  const [recoveryPin, setRecoveryPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [recoverMsg, setRecoverMsg] = useState('');
  const [recoverBusy, setRecoverBusy] = useState(false);

  useEffect(() => {
    if (lockReason) {
      setStatusMsg(lockReason);
      setStatusTone('normal');
    }
  }, [lockReason]);

  useEffect(() => {
    const tick = () => {
      const until = Number(localStorage.getItem(LOCKOUT_KEY) || 0);
      if (until > Date.now()) {
        setLockoutLeft(Math.ceil((until - Date.now()) / 1000));
      } else {
        setLockoutLeft(0);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const triggerShake = () => {
    setShake(false);
    requestAnimationFrame(() => setShake(true));
    setTimeout(() => setShake(false), 380);
  };

  const recordFail = () => {
    const next = Number(localStorage.getItem(FAIL_COUNT_KEY) || 0) + 1;
    if (next >= MAX_LOCAL_FAILS) {
      localStorage.setItem(LOCKOUT_KEY, String(Date.now() + LOCK_DURATION_MS));
      localStorage.removeItem(FAIL_COUNT_KEY);
      setLockoutLeft(Math.ceil(LOCK_DURATION_MS / 1000));
      return true;
    }
    localStorage.setItem(FAIL_COUNT_KEY, String(next));
    return false;
  };

  const clearFails = () => {
    localStorage.removeItem(FAIL_COUNT_KEY);
    localStorage.removeItem(LOCKOUT_KEY);
  };

  const handleLogin = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (checking || lockoutLeft > 0) return;

    const cleanPin = enDigits(pin).replace(/\D/g, '');
    if (cleanPin.length < 4) {
      setStatusTone('error');
      setStatusMsg('কমপক্ষে ৪ সংখ্যার PIN দিন');
      triggerShake();
      return;
    }

    setChecking(true);
    setStatusTone('normal');
    setStatusMsg(isOnline ? 'PIN যাচাই করা হচ্ছে...' : 'অফলাইন বিশ্বস্ত ডিভাইস যাচাই হচ্ছে...');

    try {
      const localHash = await sha256PinHash(cleanPin);

      if (!isOnline) {
        const saved = localStorage.getItem(PIN_HASH_KEY);
        if (!saved) {
          throw new Error('প্রথমবার লগইনের জন্য ইন্টারনেট প্রয়োজন');
        }
        // Check both V6 hash and legacy V5 hash compatibility
        const legacyData = new TextEncoder().encode(`digital-seba-v5|${cleanPin}`);
        const legacyBuf = await crypto.subtle.digest('SHA-256', legacyData);
        const legacyHash = Array.from(new Uint8Array(legacyBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');

        if (saved !== localHash && saved !== legacyHash) {
          const locked = recordFail();
          throw new Error(locked ? '৫ বার ভুল PIN — ৫ মিনিট লক করা হয়েছে' : 'PIN সঠিক নয়');
        }
        clearFails();
        localStorage.setItem(PIN_HASH_KEY, localHash);
        setStatusTone('ok');
        setStatusMsg('অফলাইন PIN সঠিক — প্রবেশ করা হচ্ছে');
        setTimeout(() => onUnlock(null, 'legacy'), 200);
        return;
      }

      const res = await apiPost(settings.scriptUrl, { action: 'login', pin: cleanPin });
      if (res.status !== 'success') {
        if (res.code === 'LOCKED' && res.retryAfter) {
          localStorage.setItem(LOCKOUT_KEY, String(Date.now() + res.retryAfter * 1000));
          setLockoutLeft(res.retryAfter);
        } else {
          const locked = recordFail();
          if (locked) {
            throw new Error('৫ বার ভুল PIN — ৫ মিনিট লক করা হয়েছে');
          }
        }
        throw new Error(res.message || 'PIN সঠিক নয়');
      }

      clearFails();
      localStorage.setItem(PIN_HASH_KEY, localHash);
      const isV6 = res.version === 'v6' && Boolean(res.token);
      setStatusTone('ok');
      setStatusMsg('PIN সঠিক — প্রবেশ করা হচ্ছে');
      setTimeout(() => {
        onUnlock(res.token || null, isV6 ? 'v6' : 'legacy', res.businessName);
      }, 180);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PIN যাচাই করা যায়নি';
      setStatusTone('error');
      setStatusMsg(msg);
      triggerShake();
    } finally {
      setChecking(false);
    }
  };

  const handleRecoverSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setRecoverMsg('PIN পরিবর্তনের জন্য ইন্টারনেট প্রয়োজন');
      return;
    }
    const rec = enDigits(recoveryPin).replace(/\D/g, '');
    const np = enDigits(newPin).replace(/\D/g, '');
    if (!rec || !/^\d{4,8}$/.test(np)) {
      setRecoverMsg('সঠিক Recovery PIN ও ৪–৮ সংখ্যার নতুন PIN দিন');
      return;
    }
    setRecoverBusy(true);
    setRecoverMsg('');
    try {
      const res = await apiPost(settings.scriptUrl, {
        action: 'changePin',
        recoveryPin: rec,
        newPin: np,
      });
      if (res.status !== 'success') throw new Error(res.message || 'আপডেট হয়নি');
      localStorage.setItem(PIN_HASH_KEY, await sha256PinHash(np));
      setShowRecover(false);
      setRecoveryPin('');
      setNewPin('');
      setStatusTone('ok');
      setStatusMsg('নতুন PIN সেট হয়েছে — এখন লগ ইন করুন');
    } catch (err) {
      setRecoverMsg(err instanceof Error ? err.message : 'PIN আপডেট ব্যর্থ হয়েছে');
    } finally {
      setRecoverBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#f4f6f9] p-4 dark:bg-slate-950">
      <div
        className={`animate-pop-in relative w-full max-w-[390px] rounded-3xl border border-slate-200/90 bg-white p-6 text-center shadow-lg shadow-slate-900/5 sm:p-8 dark:border-slate-800 dark:bg-slate-900 ${
          shake ? 'animate-shake' : ''
        }`}
      >
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-700">
          <img
            src="./assets/aistudio/Untitled-1_493c81d9.jpg"
            alt={settings.businessName}
            referrerPolicy="no-referrer"
            className="h-full w-full rounded-full object-cover"
          />
        </div>

        <h1 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
          {settings.businessName}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {settings.subtitle}
        </p>

        <p
          className={`mt-4 min-h-[20px] text-xs font-medium ${
            statusTone === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : statusTone === 'ok'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {lockoutLeft > 0 ? `নিরাপত্তার কারণে লক আছে — ${lockoutLeft} সেকেন্ড অপেক্ষা করুন` : statusMsg}
        </p>

        <form onSubmit={handleLogin} className="mt-3 space-y-3">
          <div className="relative">
            <input
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              maxLength={8}
              autoComplete="current-password"
              autoFocus
              disabled={lockoutLeft > 0 || checking}
              value={pin}
              onChange={(e) => {
                setPin(enDigits(e.target.value).replace(/\D/g, ''));
                if (statusTone === 'error') {
                  setStatusTone('normal');
                  setStatusMsg('PIN লিখে Enter চাপুন বা লগ ইন করুন');
                }
              }}
              placeholder="••••"
              aria-label="PIN"
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-12 text-center font-mono text-2xl tracking-[0.42em] text-slate-900 outline-none transition focus:border-brand-600 focus:bg-white focus:ring-2 focus:ring-brand-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900"
            />
            <button
              type="button"
              onClick={() => setShowPin((s) => !s)}
              aria-label={showPin ? 'PIN লুকান' : 'PIN দেখুন'}
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
            >
              {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={checking || lockoutLeft > 0}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60"
          >
            {checking ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                যাচাই হচ্ছে...
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                লগ ইন করুন
              </>
            )}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              setRecoverMsg('');
              setShowRecover(true);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline dark:text-brand-400"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Recovery PIN দিয়ে PIN পরিবর্তন
          </button>
        </div>

        <p className="mt-4 text-[11px] text-slate-400 dark:text-slate-500">
          {isOnline ? 'অনলাইন সার্ভার সংযুক্ত' : 'অফলাইন মোড — সংরক্ষিত হ্যাশ দিয়ে আনলক হবে'}
        </p>
      </div>

      {showRecover && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setShowRecover(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">PIN রিসেট করুন</h2>
              <button
                type="button"
                onClick={() => setShowRecover(false)}
                aria-label="বন্ধ করুন"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecoverSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Recovery PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={recoveryPin}
                  onChange={(e) => setRecoveryPin(enDigits(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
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
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              {recoverMsg && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{recoverMsg}</p>
              )}
              <button
                type="submit"
                disabled={recoverBusy}
                className="min-h-[44px] w-full rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
              >
                {recoverBusy ? 'আপডেট হচ্ছে...' : 'PIN আপডেট করুন'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
