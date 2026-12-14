import { env } from '../config/env';
import { logger } from '../telemetry/logger';

export type LedgerHubEventHandler = (payload: unknown) => void;

/**
 * Shell client for LedgerAI.Api's /hubs/ledger SignalR hub.
 * Will be backed by @microsoft/signalr when real-time module wiring begins.
 */
class LedgerHubClient {
  private hubUrl = env.signalRHubUrl;
  private listeners = new Map<string, Set<LedgerHubEventHandler>>();
  private connected = false;

  async start(): Promise<void> {
    if (this.connected) return;
    this.connected = true;
    logger.info('LedgerHub', `Hub shell initialized for ${this.hubUrl}`);
  }

  async stop(): Promise<void> {
    this.connected = false;
    logger.info('LedgerHub', 'Hub shell stopped');
  }

  on(eventName: string, handler: LedgerHubEventHandler): () => void {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName)?.add(handler);
    return () => this.listeners.get(eventName)?.delete(handler);
  }

  emitLocal(eventName: string, payload: unknown): void {
    this.listeners.get(eventName)?.forEach((handler) => handler(payload));
  }
}

export const ledgerHubClient = new LedgerHubClient();
