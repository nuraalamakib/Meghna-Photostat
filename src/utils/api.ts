import { PendingQueueItem, TransactionRecord } from '../types';
import { safeJsonGet, safeJsonSet } from './format';

export const CACHE_KEY = 'digital_seba_premium_cache'; // Preserves existing V4/V5 cache key!
export const QUEUE_KEY = 'ds_pending_queue'; // Preserves existing V4/V5 queue key!
export const LOCAL_META_KEY = 'ds_v6_local_overrides'; // Tracks local paymentMethod/edit/delete for V4/V5 backends
export const PIN_HASH_KEY = 'ds_pin_hash'; // Preserves existing V5 offline trusted device key!
export const SETTINGS_KEY = 'ds_v6_settings';
export const OPENING_CASH_KEY = 'ds_v6_opening_cash';

export interface BackendResponse {
  status: 'success' | 'error';
  message?: string;
  code?: string;
  version?: string;
  token?: string;
  duplicate?: boolean;
  data?: TransactionRecord[];
  businessName?: string;
  serverTime?: string;
  configured?: boolean;
  retryAfter?: number;
}

export interface LocalOverrides {
  edits: Record<string, Partial<TransactionRecord>>;
  deletedIds: Record<string, string>; // txId -> deletedAt ISO
}

export function loadLocalOverrides(): LocalOverrides {
  return safeJsonGet<LocalOverrides>(LOCAL_META_KEY, { edits: {}, deletedIds: {} });
}

export function saveLocalOverrides(overrides: LocalOverrides): void {
  safeJsonSet(LOCAL_META_KEY, overrides);
}

export function loadCache(): TransactionRecord[] {
  const raw = safeJsonGet<TransactionRecord[]>(CACHE_KEY, []);
  return Array.isArray(raw) ? raw : [];
}

export function saveCache(records: TransactionRecord[]): void {
  safeJsonSet(CACHE_KEY, records);
}

export function loadQueue(): PendingQueueItem[] {
  const raw = safeJsonGet<PendingQueueItem[]>(QUEUE_KEY, []);
  return Array.isArray(raw) ? raw : [];
}

export function saveQueue(queue: PendingQueueItem[]): void {
  safeJsonSet(QUEUE_KEY, queue);
}

export function mergeAllRecords(
  serverRecords: TransactionRecord[],
  queue: PendingQueueItem[],
  overrides: LocalOverrides
): TransactionRecord[] {
  const map = new Map<string, TransactionRecord>();

  for (const r of serverRecords) {
    if (!r || !r.transactionId) continue;
    const edit = overrides.edits[r.transactionId];
    const deletedAt = overrides.deletedIds[r.transactionId] || r.deletedAt;
    const status = deletedAt ? 'deleted' : r.status || 'active';
    map.set(r.transactionId, {
      ...r,
      ...(edit || {}),
      status,
      deletedAt: deletedAt || '',
      pendingSync: false,
    });
  }

  for (const q of queue) {
    if (!q || !q.transactionId) continue;
    if (q.action === 'delete') {
      const existing = map.get(q.transactionId);
      if (existing) {
        map.set(q.transactionId, {
          ...existing,
          status: 'deleted',
          deletedAt: q.deletedAt || new Date().toISOString(),
          pendingSync: true,
          pendingAction: 'delete',
        });
      }
    } else if (q.action === 'restore') {
      const existing = map.get(q.transactionId);
      if (existing) {
        map.set(q.transactionId, {
          ...existing,
          status: 'active',
          deletedAt: '',
          pendingSync: true,
          pendingAction: 'restore',
        });
      }
    } else {
      map.set(q.transactionId, {
        ...(map.get(q.transactionId) || {}),
        ...q,
        status: q.status || 'active',
        createdAtDisplay: q.createdAtDisplay || 'Pending Sync',
        pendingSync: true,
        pendingAction: q.action,
      });
    }
  }

  return Array.from(map.values());
}

function validateScriptUrl(url: string): string {
  const trimmed = String(url || '').trim();
  if (!trimmed) throw new Error('Google Apps Script URL সেট করা নেই');
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('অবৈধ Script URL');
  }
  return trimmed;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function apiPing(scriptUrl: string): Promise<BackendResponse> {
  const safeUrl = validateScriptUrl(scriptUrl);
  const res = await fetchWithTimeout(`${safeUrl}?action=ping&t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
  }, 10000);
  return (await res.json()) as BackendResponse;
}

export async function apiPost(
  scriptUrl: string,
  payload: Record<string, unknown>,
  token?: string | null
): Promise<BackendResponse> {
  const safeUrl = validateScriptUrl(scriptUrl);
  const body = token ? { ...payload, token } : payload;
  const res = await fetchWithTimeout(safeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  }, 20000);
  return (await res.json()) as BackendResponse;
}

export async function apiList(
  scriptUrl: string,
  token?: string | null
): Promise<BackendResponse> {
  if (token) {
    return apiPost(scriptUrl, { action: 'list' }, token);
  }
  const safeUrl = validateScriptUrl(scriptUrl);
  const params = new URLSearchParams({ action: 'list', t: String(Date.now()) });
  const res = await fetchWithTimeout(`${safeUrl}?${params.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  }, 20000);
  return (await res.json()) as BackendResponse;
}
