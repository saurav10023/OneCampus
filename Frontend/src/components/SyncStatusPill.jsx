import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { cx } from './Ui';

function useOnlineStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  return online;
}

export default function SyncStatusPill({
  syncing = false,
  offline = false,
  queuedCount = 0,
  flushing = false,
  onRetry,
  className,
}) {
  const browserOnline = useOnlineStatus();
  const isOffline = offline || !browserOnline;
  const [showSyncing, setShowSyncing] = useState(false);

  // Only show "Updating..." if background sync takes >600ms so fast responses never flicker.
  useEffect(() => {
    const delay = !syncing || isOffline || flushing ? 0 : 600;
    const next = Boolean(syncing && !isOffline && !flushing);
    const id = setTimeout(() => setShowSyncing(next), delay);
    return () => clearTimeout(id);
  }, [syncing, isOffline, flushing]);

  const visibleSyncing = showSyncing && syncing && !isOffline && !flushing;

  if (isOffline) {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cx(
          'inline-flex items-center gap-1 rounded-full border border-[color:var(--line)] bg-[color:var(--inset)] px-2 py-0.5 text-[11px] leading-tight font-medium text-[color:var(--muted)] whitespace-nowrap shrink-0',
          className
        )}
      >
        <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{queuedCount > 0 ? `Offline · ${queuedCount} queued` : 'Offline · Saved'}</span>
        {onRetry && browserOnline && (
          <button
            type="button"
            onClick={onRetry}
            className="ml-0.5 font-semibold text-[color:var(--accent-soft)] hover:underline"
          >
            Retry
          </button>
        )}
      </span>
    );
  }

  if (flushing) {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cx(
          'inline-flex items-center gap-1 rounded-full border border-[color:var(--brand-line)] bg-[color:var(--brand-bg)] px-2 py-0.5 text-[11px] leading-tight font-medium text-[color:var(--brand-fg)] whitespace-nowrap shrink-0',
          className
        )}
      >
        <RefreshCw className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
        <span>{queuedCount > 0 ? `Syncing ${queuedCount}...` : 'Syncing...'}</span>
      </span>
    );
  }

  if (visibleSyncing) {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cx(
          'inline-flex items-center gap-1 rounded-full border border-[color:var(--line)] bg-[color:var(--inset)] px-2 py-0.5 text-[11px] leading-tight font-medium text-[color:var(--muted)] whitespace-nowrap shrink-0',
          className
        )}
      >
        <RefreshCw className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
        <span>Updating...</span>
      </span>
    );
  }

  return null;
}
