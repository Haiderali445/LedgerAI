import { logger } from '../telemetry/logger';

/**
 * Registers the PWA service worker when supported and running in production.
 */
export async function registerServiceWorker(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  if (import.meta.env.DEV) {
    logger.info('PWA', 'Service worker registration skipped in development mode.');
    return;
  }

  try {
    await navigator.serviceWorker.register('/sw.js');
    logger.info('PWA', 'Service worker registered.');
  } catch (err) {
    logger.warn('PWA', 'Service worker registration failed (expected until sw.js is generated).', err);
  }
}
