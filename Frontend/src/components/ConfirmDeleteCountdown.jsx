import { useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { Button } from "./Ui";

export const DELETE_DELAY_SECONDS = 3;

export default function ConfirmDeleteCountdown({
  seconds = DELETE_DELAY_SECONDS,
  busy = false,
  itemLabel = "this item",
  onStop,
  onComplete,
}) {
  const [countdown, setCountdown] = useState(seconds);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    setCountdown(seconds);
    completedRef.current = false;
  }, [seconds]);

  useEffect(() => {
    if (busy || completedRef.current) return undefined;
    const t = setTimeout(() => {
      if (countdown <= 1) {
        completedRef.current = true;
        onCompleteRef.current?.();
      } else {
        setCountdown((c) => c - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [countdown, busy]);

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const progress = busy ? 1 : Math.max(0, Math.min(1, countdown / seconds));
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="space-y-4 text-center py-1">
      <div
        role="timer"
        aria-label={busy ? "Deleting" : `${countdown} seconds left`}
        className="relative mx-auto flex h-24 w-24 items-center justify-center"
      >
        <svg className="h-24 w-24 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            className="text-rose-500/20"
          />
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="text-rose-500 transition-[stroke-dashoffset] duration-700 ease-linear"
          />
        </svg>
        <span className="absolute text-[28px] font-bold tabular-nums text-rose-600 dark:text-rose-400">
          {busy ? "…" : countdown}
        </span>
      </div>

      <p aria-live="polite" className="text-[13.5px] text-[color:var(--body)]">
        {busy
          ? "Deleting now. Please wait…"
          : `Deleting in ${countdown} second${countdown === 1 ? "" : "s"} unless you stop it.`}
      </p>

      {!busy && (
        <Button
          type="button"
          variant="glass"
          className="w-full min-h-11"
          onClick={onStop}
          autoFocus
        >
          <ShieldAlert className="w-4 h-4 text-[color:var(--muted)]" aria-hidden="true" />
          Stop, keep {itemLabel}
        </Button>
      )}
    </div>
  );
}
