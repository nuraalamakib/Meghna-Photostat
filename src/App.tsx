import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Download,
  Home,
  Lock,
  Moon,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sun,
  Users,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DashboardView } from './components/DashboardView';
import { DueLedgerView } from './components/DueLedgerView';
import { EntryFormView } from './components/EntryFormView';
import { LockScreen } from './components/LockScreen';
import {
  CollectDueModal,
  ConfirmDraft,
  ConfirmSaveModal,
  DetailListModal,
  EditRecordModal,
  IOSInstallModal,
  ReceiptModal,
} from './components/Modals';
import { SettingsView } from './components/SettingsView';
import { SummaryView } from './components/SummaryView';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  DEFAULT_SETTINGS,
  DateRange,
  PaymentMethod,
  PendingQueueItem,
  SectionKey,
  ShopSettings,
  ToastMessage,
  TransactionRecord,
  ViewKey,
} from './types';
import {
  apiList,
  apiPost,
  loadCache,
  loadLocalOverrides,
  loadQueue,
  mergeAllRecords,
  OPENING_CASH_KEY,
  saveCache,
  saveLocalOverrides,
  saveQueue,
  SETTINGS_KEY,
} from './utils/api';
import {
  formatMoney,
  formatNumber,
  formatTimeDisplay,
  generateTxId,
  getRecordDueAmount,
  getRecordPaidAmount,
  isoToDisplay,
  safeJsonGet,
  safeJsonSet,
  todayIso,
} from './utils/format';

export default function App() {
  const [settings, setSettings] = useState<ShopSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...safeJsonGet<Partial<ShopSettings>>(SETTINGS_KEY, {}),
  }));

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [lockReason, setLockReason] = useState('');
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [backendVersion, setBackendVersion] = useState<'v6' | 'legacy' | 'unknown'>('unknown');

  const [activeView, setActiveView] = useState<ViewKey>(() => {
    const param = new URLSearchParams(window.location.search).get('view') as ViewKey | null;
    const valid: ViewKey[] = ['dashboard', 'sales', 'expense', 'purchase', 'fixed', 'dues', 'summary', 'settings'];
    return param && valid.includes(param) ? param : 'dashboard';
  });

  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [serverReachable, setServerReachable] = useState<boolean | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  const [serverCache, setServerCache] = useState<TransactionRecord[]>(() => loadCache());
  const [queue, setQueue] = useState<PendingQueueItem[]>(() => loadQueue());
  const [overrides, setOverrides] = useState(() => loadLocalOverrides());

  const [filter, setFilter] = useState<DateRange>(() => {
    const t = todayIso();
    return { from: t, to: t };
  });

  const [openingCashMap, setOpeningCashMap] = useState<Record<string, number>>(() =>
    safeJsonGet<Record<string, number>>(OPENING_CASH_KEY, {})
  );

  // Modals state
  const [confirmDraft, setConfirmDraft] = useState<{
    draft: ConfirmDraft;
    onReset: () => void;
  } | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);
  const [detailSection, setDetailSection] = useState<SectionKey | null>(null);
  const [editingRecord, setEditingRecord] = useState<TransactionRecord | null>(null);
  const [receiptRecord, setReceiptRecord] = useState<TransactionRecord | null>(null);
  const [collectRecord, setCollectRecord] = useState<TransactionRecord | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Toast state (single managed timer to prevent overlapping disappearances)
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync mutex ref
  const syncingRef = useRef(false);
  const hiddenAtRef = useRef<number | null>(null);

  const pwa = usePWAInstall();

  const notify = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3000);
    },
    []
  );

  // Apply dark mode class cleanly on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    document.title = `${settings.businessName} — হিসাব`;
  }, [settings.theme, settings.businessName]);

  const updateSettings = useCallback((patch: Partial<ShopSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      safeJsonSet(SETTINGS_KEY, next);
      return next;
    });
  }, []);

  const allRecords = useMemo(
    () => mergeAllRecords(serverCache, queue, overrides),
    [serverCache, queue, overrides]
  );

  const activeRecords = useMemo(
    () => allRecords.filter((r) => r.status !== 'deleted'),
    [allRecords]
  );

  const deletedRecords = useMemo(
    () => allRecords.filter((r) => r.status === 'deleted'),
    [allRecords]
  );

  const dueCount = useMemo(
    () => activeRecords.filter((r) => r.section === 'sales' && getRecordDueAmount(r) > 0).length,
    [activeRecords]
  );

  const filteredRecords = useMemo(() => {
    return activeRecords.filter((r) => {
      if (filter.from && r.date < filter.from) return false;
      if (filter.to && r.date > filter.to) return false;
      return true;
    });
  }, [activeRecords, filter]);

  const openingCashKey = filter.from || todayIso();
  const currentOpeningCash = openingCashMap[openingCashKey] ?? settings.defaultOpeningCash ?? 0;

  const handleUpdateOpeningCash = useCallback(
    (value: number) => {
      setOpeningCashMap((prev) => {
        const next = { ...prev, [openingCashKey]: value };
        safeJsonSet(OPENING_CASH_KEY, next);
        return next;
      });
      notify('ওপেনিং ক্যাশ আপডেট হয়েছে', 'success');
    },
    [openingCashKey, notify]
  );

  const syncWithServer = useCallback(
    async (opts?: { showMessage?: boolean; tokenOverride?: string | null; versionOverride?: 'v6' | 'legacy' | 'unknown' }) => {
      if (syncingRef.current) return;
      const showMsg = opts?.showMessage ?? false;
      const token = opts?.tokenOverride !== undefined ? opts.tokenOverride : sessionToken;
      const ver = opts?.versionOverride ?? backendVersion;

      if (!navigator.onLine) {
        setServerReachable(false);
        if (showMsg) notify('অফলাইন — ডিভাইসে সংরক্ষিত ডাটা দেখানো হচ্ছে', 'warning');
        return;
      }

      syncingRef.current = true;
      setIsSyncing(true);

      try {
        // 1. Flush pending queue sequentially
        const currentQueue = loadQueue();
        if (currentQueue.length > 0) {
          const remaining: PendingQueueItem[] = [];
          for (const item of currentQueue) {
            try {
              // Legacy V4/V5 backend only accepts 'add'
              if (ver === 'legacy' && item.action !== 'add') {
                // Keep edit/delete locally in overrides without blocking queue
                continue;
              }
              const res = await apiPost(
                settings.scriptUrl,
                {
                  action: item.action,
                  transactionId: item.transactionId,
                  section: item.section,
                  date: item.date,
                  name: item.name,
                  mobile: item.mobile,
                  details: item.details,
                  note: item.note,
                  amount: item.amount,
                  paymentMethod: item.paymentMethod || 'cash',
                  paidAmount: item.paidAmount,
                },
                token
              );
              if (res.status !== 'success') {
                if (res.code === 'UNAUTHORIZED') {
                  setIsUnlocked(false);
                  setSessionToken(null);
                  setLockReason('সেশনের মেয়াদ শেষ — আবার PIN দিন');
                  remaining.push(item);
                  break;
                }
                remaining.push(item);
              }
            } catch {
              remaining.push(item);
            }
          }
          saveQueue(remaining);
          setQueue(remaining);
        }

        // 2. Pull fresh list from Google Sheet
        const res = await apiList(settings.scriptUrl, token);
        if (res.status !== 'success') {
          if (res.code === 'UNAUTHORIZED') {
            setIsUnlocked(false);
            setSessionToken(null);
            setLockReason('সেশনের মেয়াদ শেষ — আবার PIN দিন');
            return;
          }
          throw new Error(res.message || 'ডাটা লোড করা যায়নি');
        }

        const fresh = Array.isArray(res.data) ? res.data : [];
        saveCache(fresh);
        setServerCache(fresh);
        setServerReachable(true);
        if (res.version === 'v6') setBackendVersion('v6');
        else if (backendVersion === 'unknown') setBackendVersion('legacy');
        const ts = formatTimeDisplay(new Date().toISOString());
        setLastSyncedAt(ts);

        if (showMsg) notify('Google Sheet থেকে ডাটা আপডেট হয়েছে', 'success');
      } catch {
        setServerReachable(false);
        if (showMsg) notify('সার্ভার পাওয়া যায়নি — সংরক্ষিত ডাটা দেখানো হচ্ছে', 'warning');
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [settings.scriptUrl, sessionToken, backendVersion, notify]
  );

  // Network listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (isUnlocked) {
        notify('অনলাইন হয়েছে — Pending ডাটা সিঙ্ক হচ্ছে', 'success');
        void syncWithServer();
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      setServerReachable(false);
      notify('অফলাইন মোড — ডাটা এই ডিভাইসে সংরক্ষিত থাকবে', 'warning');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [isUnlocked, syncWithServer, notify]);

  // Configurable Auto-lock on background tab switch
  const lockNow = useCallback(
    (reason = 'অ্যাপ লক করা হয়েছে — PIN দিয়ে প্রবেশ করুন') => {
      if (sessionToken && isOnline) {
        apiPost(settings.scriptUrl, { action: 'logout' }, sessionToken).catch(() => {});
      }
      setIsUnlocked(false);
      setSessionToken(null);
      setLockReason(reason);
    },
    [sessionToken, isOnline, settings.scriptUrl]
  );

  useEffect(() => {
    const onVisibility = () => {
      if (!isUnlocked) return;
      if (document.hidden) {
        if (settings.autoLock === 'immediate') {
          lockNow('নিরাপত্তার কারণে অ্যাপ লক হয়েছে');
        } else {
          hiddenAtRef.current = Date.now();
        }
      } else {
        if (hiddenAtRef.current && settings.autoLock !== 'off') {
          const elapsed = Date.now() - hiddenAtRef.current;
          const limit = settings.autoLock === '1m' ? 60_000 : 300_000;
          if (elapsed >= limit) {
            hiddenAtRef.current = null;
            lockNow('নির্দিষ্ট সময় পর অ্যাপ অটো-লক হয়েছে');
            return;
          }
        }
        hiddenAtRef.current = null;
        if (navigator.onLine) void syncWithServer();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isUnlocked, settings.autoLock, lockNow, syncWithServer]);

  // Periodic background sync ONLY when unlocked & visible
  useEffect(() => {
    if (!isUnlocked) return;
    const id = window.setInterval(() => {
      if (navigator.onLine && !document.hidden) {
        void syncWithServer();
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, [isUnlocked, syncWithServer]);

  const handleUnlock = (
    token: string | null,
    version: 'v6' | 'legacy',
    serverBusinessName?: string
  ) => {
    setSessionToken(token);
    setBackendVersion(version);
    setIsUnlocked(true);
    setLockReason('');
    if (serverBusinessName && settings.businessName === DEFAULT_SETTINGS.businessName && serverBusinessName !== 'ডিজিটাল সেবা') {
      updateSettings({ businessName: serverBusinessName });
    }
    void syncWithServer({ tokenOverride: token, versionOverride: version });
  };

  // Save new entry flow
  const handleConfirmSave = async () => {
    if (!confirmDraft || savingEntry) return;
    setSavingEntry(true);
    const { draft, onReset } = confirmDraft;
    const nowIso = new Date().toISOString();
    const newTx: PendingQueueItem = {
      action: 'add',
      transactionId: generateTxId(),
      date: draft.date,
      section: draft.section,
      name: draft.name,
      mobile: draft.mobile,
      details: draft.details,
      note: draft.note,
      amount: draft.amount,
      paymentMethod: draft.paymentMethod,
      paidAmount: draft.paidAmount,
      status: 'active',
      createdAt: nowIso,
      createdAtDisplay: formatTimeDisplay(nowIso),
    };

    try {
      if (!navigator.onLine) throw new Error('OFFLINE');
      const res = await apiPost(
        settings.scriptUrl,
        {
          action: 'add',
          transactionId: newTx.transactionId,
          section: newTx.section,
          date: newTx.date,
          name: newTx.name,
          mobile: newTx.mobile,
          details: newTx.details,
          note: newTx.note,
          amount: newTx.amount,
          paymentMethod: newTx.paymentMethod,
          paidAmount: newTx.paidAmount,
        },
        sessionToken
      );
      if (res.status !== 'success') throw new Error(res.message || 'সংরক্ষণ ব্যর্থ');

      // Store paymentMethod / paidAmount in local override so even V4/V5 backend preserves them locally!
      const nextOverrides = {
        ...overrides,
        edits: {
          ...overrides.edits,
          [newTx.transactionId]: {
            paymentMethod: newTx.paymentMethod,
            paidAmount: newTx.paidAmount,
          },
        },
      };
      setOverrides(nextOverrides);
      saveLocalOverrides(nextOverrides);

      // Optimistically add to local cache
      const nextCache = [newTx, ...serverCache];
      setServerCache(nextCache);
      saveCache(nextCache);

      setConfirmDraft(null);
      onReset();
      notify(res.duplicate ? 'এন্ট্রিটি আগেই সংরক্ষিত আছে' : 'সফলভাবে সংরক্ষিত হয়েছে', 'success');
      void syncWithServer();
    } catch {
      const nextQueue = [...queue, { ...newTx, createdAtDisplay: 'Pending Sync' }];
      setQueue(nextQueue);
      saveQueue(nextQueue);
      setConfirmDraft(null);
      onReset();
      notify('অফলাইনে সংরক্ষিত হয়েছে — অনলাইন হলে Sheet-এ যাবে', 'warning');
    } finally {
      setSavingEntry(false);
    }
  };

  // Edit entry (works both V6 cloud & V4/V5 local override)
  const handleSaveEdit = async (updated: TransactionRecord) => {
    setEditingRecord(null);
    const nextOverrides = {
      ...overrides,
      edits: { ...overrides.edits, [updated.transactionId]: updated },
    };
    setOverrides(nextOverrides);
    saveLocalOverrides(nextOverrides);

    if (backendVersion === 'v6' && navigator.onLine) {
      try {
        const res = await apiPost(
          settings.scriptUrl,
          {
            action: 'update',
            transactionId: updated.transactionId,
            section: updated.section,
            date: updated.date,
            name: updated.name,
            mobile: updated.mobile,
            details: updated.details,
            note: updated.note,
            amount: updated.amount,
            paymentMethod: updated.paymentMethod,
            paidAmount: updated.paidAmount,
          },
          sessionToken
        );
        if (res.status === 'success') {
          notify('এন্ট্রি আপডেট হয়েছে', 'success');
          void syncWithServer();
          return;
        }
      } catch {
        const nextQueue: PendingQueueItem[] = [...queue, { ...updated, action: 'update' }];
        setQueue(nextQueue);
        saveQueue(nextQueue);
      }
    }
    notify('এন্ট্রি আপডেট হয়েছে (ডিভাইসে সংরক্ষিত)', 'success');
  };

  // Soft delete -> Recycle bin (zero permanent data loss!)
  const handleSoftDelete = async (record: TransactionRecord) => {
    const deletedAt = new Date().toISOString();
    const nextOverrides = {
      ...overrides,
      deletedIds: { ...overrides.deletedIds, [record.transactionId]: deletedAt },
    };
    setOverrides(nextOverrides);
    saveLocalOverrides(nextOverrides);

    if (backendVersion === 'v6' && navigator.onLine) {
      try {
        await apiPost(
          settings.scriptUrl,
          { action: 'delete', transactionId: record.transactionId, section: record.section },
          sessionToken
        );
      } catch {
        const nextQueue: PendingQueueItem[] = [
          ...queue,
          { ...record, action: 'delete', deletedAt },
        ];
        setQueue(nextQueue);
        saveQueue(nextQueue);
      }
    }
    notify('এন্ট্রিটি রিসাইকেল বিনে সরানো হয়েছে', 'info');
  };

  // Restore from Recycle Bin
  const handleRestore = async (record: TransactionRecord) => {
    const nextDeleted = { ...overrides.deletedIds };
    delete nextDeleted[record.transactionId];
    const nextOverrides = { ...overrides, deletedIds: nextDeleted };
    setOverrides(nextOverrides);
    saveLocalOverrides(nextOverrides);

    if (backendVersion === 'v6' && navigator.onLine) {
      try {
        await apiPost(
          settings.scriptUrl,
          { action: 'restore', transactionId: record.transactionId, section: record.section },
          sessionToken
        );
      } catch {
        const nextQueue: PendingQueueItem[] = [...queue, { ...record, action: 'restore' }];
        setQueue(nextQueue);
        saveQueue(nextQueue);
      }
    }
    notify('এন্ট্রিটি পুনরায় ফেরত আনা হয়েছে', 'success');
  };

  // Collect due payment
  const handleCollectDue = async (
    record: TransactionRecord,
    collectAmount: number,
    method: PaymentMethod
  ) => {
    setCollectRecord(null);
    const newPaid = Math.min(record.amount, getRecordPaidAmount(record) + collectAmount);
    const fullyPaid = newPaid >= record.amount;
    const updated: TransactionRecord = {
      ...record,
      paidAmount: newPaid,
      paymentMethod: fullyPaid ? method : 'due',
      note: `${record.note ? record.note + ' | ' : ''}আদায়: ${formatMoney(collectAmount, settings.digitMode)} (${isoToDisplay(todayIso())})`,
      updatedAt: new Date().toISOString(),
    };
    await handleSaveEdit(updated);
    notify(`${formatMoney(collectAmount, settings.digitMode)} আদায় সংরক্ষিত হয়েছে`, 'success');
  };

  const handleImportBackup = (records: TransactionRecord[]) => {
    const map = new Map<string, TransactionRecord>();
    serverCache.forEach((r) => map.set(r.transactionId, r));
    records.forEach((r) => {
      if (r && r.transactionId) map.set(r.transactionId, r);
    });
    const merged = Array.from(map.values());
    setServerCache(merged);
    saveCache(merged);
  };

  const navItems: Array<{ key: ViewKey; label: string; shortLabel: string; icon: React.ReactNode }> = [
    { key: 'dashboard', label: 'ড্যাশবোর্ড', shortLabel: 'হোম', icon: <Home className="h-[18px] w-[18px]" /> },
    { key: 'sales', label: 'দৈনিক বিক্রয়', shortLabel: 'বিক্রয়', icon: <ArrowUpRight className="h-[18px] w-[18px]" /> },
    { key: 'expense', label: 'দৈনিক খরচ', shortLabel: 'খরচ', icon: <ArrowDownRight className="h-[18px] w-[18px]" /> },
    { key: 'purchase', label: 'মাল ক্রয়', shortLabel: 'ক্রয়', icon: <ShoppingBag className="h-[18px] w-[18px]" /> },
    { key: 'fixed', label: 'স্থায়ী খরচ', shortLabel: 'স্থায়ী', icon: <Wallet className="h-[18px] w-[18px]" /> },
    { key: 'dues', label: 'বাকি খাতা', shortLabel: 'বাকি', icon: <Users className="h-[18px] w-[18px]" /> },
    { key: 'summary', label: 'সামারি রিপোর্ট', shortLabel: 'সামারি', icon: <BarChart3 className="h-[18px] w-[18px]" /> },
    { key: 'settings', label: 'সেটিংস ও আপগ্রেড', shortLabel: 'সেটিংস', icon: <Settings className="h-[18px] w-[18px]" /> },
  ];

  const mobileNavItems = navItems.slice(0, 5); // Home, Sales, Expense, Purchase, Fixed — + Summary/Settings/Dues accessible from header/dashboard

  const rangeText =
    !filter.from && !filter.to
      ? 'সকল তারিখ'
      : `${isoToDisplay(filter.from)} – ${isoToDisplay(filter.to)}`;

  const connectionLabel = !isOnline
    ? 'অফলাইন'
    : serverReachable === false
      ? 'সার্ভার বিচ্ছিন্ন'
      : 'অনলাইন';

  if (!isUnlocked) {
    return (
      <>
        <LockScreen
          settings={settings}
          isOnline={isOnline}
          onUnlock={handleUnlock}
          lockReason={lockReason}
        />
        {toast && (
          <div className="fixed left-1/2 top-5 z-[60] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
            {toast.text}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#f1f6fd] text-slate-900 lg:grid lg:grid-cols-[252px_minmax(0,1fr)] dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar — Meghna Royal Blue -> Deep Navy Gradient */}
      <aside className="no-print sticky top-0 hidden h-screen flex-col bg-gradient-to-b from-[#002868] via-[#003d91] to-[#0052b8] px-3.5 py-5 text-white shadow-xl lg:flex">
        <div className="flex items-center gap-3 px-2 pb-6">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-white p-0.5 shadow-lg">
            <img
              src="./assets/aistudio/Untitled-1_493c81d9.jpg"
              alt={settings.businessName}
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold leading-snug">{settings.businessName}</h1>
            <p className="text-[11px] text-teal-100/75">হিসাব ব্যবস্থাপনা</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveView(item.key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 text-left text-sm transition active:scale-[0.98] ${
                  active
                    ? 'bg-gradient-to-r from-sky-400/30 to-emerald-400/30 font-bold text-white shadow-sm ring-1 ring-white/25'
                    : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.key === 'dues' && dueCount > 0 && (
                  <span className="tabular-nums text-[11px] font-semibold text-amber-300">
                    {formatNumber(dueCount, settings.digitMode)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-[11px] text-teal-100/80">
          <div className="flex items-center justify-between px-2">
            <span className="flex items-center gap-1.5">
              {isOnline && serverReachable !== false ? (
                <Wifi className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-amber-300" />
              )}
              {connectionLabel}
            </span>
            {backendVersion !== 'unknown' && (
              <span className="opacity-75">{backendVersion === 'v6' ? 'V6' : 'V5'}</span>
            )}
          </div>
          {queue.length > 0 && (
            <button
              type="button"
              onClick={() => void syncWithServer({ showMessage: true })}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {formatNumber(queue.length, settings.digitMode)}টি Sync করুন
            </button>
          )}
          <button
            type="button"
            onClick={() => lockNow('আপনি অ্যাপটি লক করেছেন')}
            className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <Lock className="h-3.5 w-3.5" />
            অ্যাপ লক করুন
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 px-3 py-2.5 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-white p-0.5 shadow-sm ring-1 ring-brand-100">
                <img
                  src="./assets/aistudio/Untitled-1_493c81d9.jpg"
                  alt={settings.businessName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full rounded-full object-cover"
                />
              </div>
              <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {settings.businessName}
              </span>
            </div>

            <div className="hidden text-xs text-slate-500 lg:block dark:text-slate-400">
              {settings.businessName} · {navItems.find((n) => n.key === activeView)?.label}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={() => void syncWithServer({ showMessage: true })}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
                >
                  <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  {formatNumber(queue.length, settings.digitMode)} Pending
                </button>
              )}

              {pwa.isInstallable && !pwa.isInstalled && (
                <button
                  type="button"
                  onClick={() => void pwa.install()}
                  className="hidden h-9 items-center gap-1 rounded-xl bg-brand-50 px-3 text-xs font-semibold text-brand-700 hover:bg-brand-100 sm:inline-flex dark:bg-brand-900/40 dark:text-brand-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  ইনস্টল
                </button>
              )}

              <button
                type="button"
                onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
                aria-label="থিম পরিবর্তন"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => setActiveView('dues')}
                aria-label="বাকি খাতা"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 lg:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Users className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setActiveView('settings')}
                aria-label="সেটিংস"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 lg:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Settings className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => lockNow('আপনি অ্যাপটি লক করেছেন')}
                aria-label="অ্যাপ লক করুন"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Lock className="h-4 w-4" />
              </button>

              <span
                className={`hidden items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium sm:inline-flex ${
                  isOnline && serverReachable !== false
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isOnline && serverReachable !== false ? (
                  <Wifi className="h-3.5 w-3.5" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" />
                )}
                {connectionLabel}
              </span>
            </div>
          </div>
        </header>

        {/* SW Update Banner */}
        {pwa.hasUpdate && (
          <div className="no-print flex items-center justify-center gap-3 bg-brand-700 px-4 py-2 text-xs text-white">
            <span>নতুন ভার্সন আপডেট পাওয়া গেছে।</span>
            <button
              type="button"
              onClick={pwa.applyUpdate}
              className="rounded-lg bg-white px-2.5 py-1 font-bold text-brand-700"
            >
              এখনই রিলোড করুন
            </button>
          </div>
        )}

        {/* Main Content */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-3 py-4 pb-24 sm:px-6 sm:py-6 lg:pb-10">
          {activeView === 'dashboard' && (
            <DashboardView
              allActiveRecords={activeRecords}
              filteredRecords={filteredRecords}
              filter={filter}
              settings={settings}
              openingCash={currentOpeningCash}
              lastSyncedText={lastSyncedAt}
              isSyncing={isSyncing}
              onApplyFilter={setFilter}
              onOpenDetail={(sec) => setDetailSection(sec)}
              onNavigate={setActiveView}
              onRefresh={() => void syncWithServer({ showMessage: true })}
              onUpdateOpeningCash={handleUpdateOpeningCash}
              onEdit={setEditingRecord}
              onDelete={(r) => void handleSoftDelete(r)}
              onReceipt={setReceiptRecord}
              onNotify={notify}
            />
          )}

          {(['sales', 'expense', 'purchase', 'fixed'] as SectionKey[]).includes(
            activeView as SectionKey
          ) && (
            <EntryFormView
              key={activeView}
              section={activeView as SectionKey}
              records={filteredRecords.filter((r) => r.section === activeView)}
              rangeText={rangeText}
              digitMode={settings.digitMode}
              onRequestSave={(draft, onReset) => setConfirmDraft({ draft, onReset })}
              onEdit={setEditingRecord}
              onDelete={(r) => void handleSoftDelete(r)}
              onReceipt={setReceiptRecord}
              onNotify={notify}
            />
          )}

          {activeView === 'dues' && (
            <DueLedgerView
              allRecords={activeRecords}
              digitMode={settings.digitMode}
              settings={settings}
              onCollect={setCollectRecord}
            />
          )}

          {activeView === 'summary' && (
            <SummaryView
              allActiveRecords={activeRecords}
              deletedRecords={deletedRecords}
              settings={settings}
              onEdit={setEditingRecord}
              onDelete={(r) => void handleSoftDelete(r)}
              onRestore={(r) => void handleRestore(r)}
              onReceipt={setReceiptRecord}
              onNotify={notify}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              isOnline={isOnline}
              backendVersion={backendVersion}
              sessionToken={sessionToken}
              allRecords={allRecords}
              queue={queue}
              lastSyncedText={lastSyncedAt}
              pwaInstallable={pwa.isInstallable}
              pwaInstalled={pwa.isInstalled}
              pwaIsIOS={pwa.isIOS}
              onUpdateSettings={updateSettings}
              onSyncNow={() => void syncWithServer({ showMessage: true })}
              onLockNow={() => lockNow('আপনি অ্যাপটি লক করেছেন')}
              onImportBackup={handleImportBackup}
              onInstallPWA={() => void pwa.install()}
              onShowIOSGuide={() => setShowIOSGuide(true)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav (with safe-area inset) */}
      <nav className="no-print pb-safe fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="grid grid-cols-5">
          {mobileNavItems.map((item) => {
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveView(item.key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10px] transition active:scale-95 ${
                  active
                    ? 'font-bold text-brand-700 dark:text-brand-400'
                    : 'font-medium text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-xl transition-colors ${
                    active ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300' : ''
                  }`}
                >
                  {item.icon}
                </span>
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <ConfirmSaveModal
        draft={confirmDraft?.draft ?? null}
        digitMode={settings.digitMode}
        saving={savingEntry}
        onCancel={() => setConfirmDraft(null)}
        onConfirm={() => void handleConfirmSave()}
      />

      <DetailListModal
        section={detailSection}
        records={detailSection ? filteredRecords.filter((r) => r.section === detailSection) : []}
        rangeText={rangeText}
        digitMode={settings.digitMode}
        onClose={() => setDetailSection(null)}
        onEdit={setEditingRecord}
        onDelete={(r) => void handleSoftDelete(r)}
        onReceipt={setReceiptRecord}
      />

      <EditRecordModal
        record={editingRecord}
        onClose={() => setEditingRecord(null)}
        onSave={(r) => void handleSaveEdit(r)}
      />

      <ReceiptModal
        record={receiptRecord}
        settings={settings}
        onClose={() => setReceiptRecord(null)}
      />

      <CollectDueModal
        record={collectRecord}
        digitMode={settings.digitMode}
        onClose={() => setCollectRecord(null)}
        onCollect={(rec, amt, method) => void handleCollectDue(rec, amt, method)}
      />

      <IOSInstallModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`animate-toast-in no-print fixed left-1/2 top-16 z-[60] max-w-[92vw] -translate-x-1/2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white shadow-xl ${
            toast.tone === 'success'
              ? 'bg-emerald-600'
              : toast.tone === 'error'
                ? 'bg-rose-600'
                : toast.tone === 'warning'
                  ? 'bg-amber-600'
                  : 'bg-brand-700'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
