import { formatDateKey, triggerDownload } from './utils';

let waitingWorker: ServiceWorker | null = null;

export function registerPWA(opts: { onUpdateAvailable: () => void }): () => void {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !import.meta.env.PROD
  ) {
    return () => {};
  }

  let disposed = false;
  let updateInterval: number | null = null;

  const notifyWaiting = (worker: ServiceWorker | null) => {
    if (!worker || disposed) return;
    waitingWorker = worker;
    opts.onUpdateAvailable();
  };

  navigator.serviceWorker
    .register('./sw.js', { scope: './' })
    .then((reg) => {
      if (disposed) return;
      if (reg.waiting && navigator.serviceWorker.controller) {
        notifyWaiting(reg.waiting);
      }
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) {
            notifyWaiting(next);
          }
        });
      });

      // Check for new deployments every 30 minutes while tab is visible
      updateInterval = window.setInterval(() => {
        if (!document.hidden) {
          void reg.update().catch(() => {});
        }
      }, 30 * 60 * 1000);
    })
    .catch(() => {
      // Service worker registration failure should never block app startup
    });

  return () => {
    disposed = true;
    if (updateInterval !== null) {
      window.clearInterval(updateInterval);
    }
  };
}

export function applyServiceWorkerUpdate(): void {
  if (typeof window === 'undefined') return;
  if (!('serviceWorker' in navigator) || !waitingWorker) {
    window.location.reload();
    return;
  }

  let reloaded = false;
  const doReload = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', doReload, { once: true });
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  window.setTimeout(doReload, 1500);
}

export function exportEmergencyLocalSnapshot(): void {
  const dump: Record<string, string | null> = {};
  try {
    const keys = [
      'drillbench_settings',
      'drillbench_theme',
      'drillbench_confusion_pairs_v1',
      'drillbench_active_practice_v1',
      'drillbench_active_review_v1',
    ];
    for (const k of keys) {
      const val = localStorage.getItem(k);
      if (val !== null) dump[k] = val;
    }
  } catch {
    // ignore storage errors
  }

  const payload = {
    app: 'drillbench',
    type: 'emergency-local-snapshot',
    exportedAt: Date.now(),
    localStorage: dump,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `drillbench_emergency_${formatDateKey()}.json`);
}
