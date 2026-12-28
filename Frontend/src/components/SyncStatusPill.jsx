import { useEffect, useRef, useState } from 'react';
import { Check, RefreshCw, WifiOff } from 'lucide-react';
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
  const [justUpdated, setJustUpdated] = useState(false);
  const wasSyncingRef = useRef(false);

  // Show "Updating..." after a brief 120ms debounce so instant cache hits never flicker,
  // and flash "Updated" briefly when fresh data finishes loading.
  useEffect(() => {
    if (syncing && !isOffline && !flushing) {
      wasSyncingRef.current = true;
      const clearId = setTimeout(() => setJustUpdated(false), 0);
      const id = setTimeout(() => setShowSyncing(true), 120);
      return () => {
        clearTimeout(clearId);
        clearTimeout(id);
      };
    }
    const hideId = setTimeout(() => setShowSyncing(false), 0);
    if (!syncing && !isOffline && !flushing && wasSyncingRef.current) {
      wasSyncingRef.current = false;
      const showDoneId = setTimeout(() => setJustUpdated(true), 0);
      const hideDoneId = setTimeout(() => setJustUpdated(false), 1400);
      return () => {
        clearTimeout(hideId);
        clearTimeout(showDoneId);
        clearTimeout(hideDoneId);
      };
    }
    if (isOffline) {
      wasSyncingRef.current = false;
      const clearDoneId = setTimeout(() => setJustUpdated(false), 0);
      return () => {
        clearTimeout(hideId);
        clearTimeout(clearDoneId);
      };
    }
    return () => clearTimeout(hideId);
  }, [syncing, isOffline, flushing]);

  const visibleSyncing = showSyncing && syncing && !isOffline && !flushing;

  if (isOffline) {
    const hasQueued = queuedCount > 0;
    return (
      <span
        role="status"
        aria-live="polite"
        className={cx(
          'inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] leading-none font-medium whitespace-nowrap shrink-0 transition-all duration-200',
          hasQueued
            ? 'border-[color:var(--warn-line)] bg-[color:var(--warn-bg)] text-[color:var(--warn-fg)]'
            : 'border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--muted)]',
          className
        )}
      >
        <WifiOff className="w-3 h-3 shrink-0 opacity-85" aria-hidden="true" />
        <span>{hasQueued ? `Offline · ${queuedCount} queued` : 'Offline'}</span>
        {onRetry && browserOnline && (
          <button
            type="button"
            onClick={onRetry}
            aria-label="Retry connection"
            className="inline-flex items-center gap-1 rounded-full bg-[color:var(--inset)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[color:var(--accent-soft)] hover:bg-[color:var(--hover)] transition-colors"
          >
            <RefreshCw className="w-2.5 h-2.5" aria-hidden="true" />
            <span>Retry</span>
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
          'inline-flex items-center gap-1 rounded-full border border-[color:var(--brand-line)] bg-[color:var(--brand-bg)] px-2 py-0.5 text-[11px] leading-tight font-medium text-[color:var(--brand-fg)] whitespace-nowrap shrink-0 transition-all duration-200',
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
          'inline-flex items-center gap-1 rounded-full border border-[color:var(--line)] bg-[color:var(--inset)] px-2 py-0.5 text-[11px] leading-tight font-medium text-[color:var(--muted)] whitespace-nowrap shrink-0 transition-all duration-200',
          className
        )}
      >
        <RefreshCw className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
        <span>Updating...</span>
      </span>
    );
  }

  if (justUpdated) {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cx(
          'inline-flex items-center gap-1 rounded-full border border-[color:var(--ok-line)] bg-[color:var(--ok-bg)] px-2 py-0.5 text-[11px] leading-tight font-medium text-[color:var(--ok-fg)] whitespace-nowrap shrink-0 transition-all duration-200',
          className
        )}
      >
        <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>Updated</span>
      </span>
    );
  }

  return null;
}
