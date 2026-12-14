export interface OfflineQueuedAction {
  id: string;
  endpoint: string;
  method: 'POST' | 'PUT' | 'DELETE';
  payload: unknown;
  createdAt: string;
}

const OFFLINE_QUEUE_KEY = 'ledgerai_offline_queue';

export const offlineQueue = {
  getAll(): OfflineQueuedAction[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? (JSON.parse(raw) as OfflineQueuedAction[]) : [];
    } catch {
      return [];
    }
  },

  enqueue(action: Omit<OfflineQueuedAction, 'id' | 'createdAt'>): OfflineQueuedAction {
    const entry: OfflineQueuedAction = {
      ...action,
      id: `oq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    const current = this.getAll();
    current.push(entry);
    if (typeof window !== 'undefined') {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(current));
    }
    return entry;
  },

  clear(): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(OFFLINE_QUEUE_KEY);
    }
  },
};
