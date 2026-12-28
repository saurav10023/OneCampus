import { useEffect, useRef, useState } from "react";
import { useSyncActivity } from "../lib/syncActivity";

const BAR_CSS = `
@keyframes ba-sync-indeterminate {
  0% { transform: translateX(-100%) scaleX(0.35); }
  50% { transform: translateX(30%) scaleX(0.6); }
  100% { transform: translateX(100%) scaleX(0.35); }
}
.ba-sync-bar-run {
  animation: ba-sync-indeterminate 1.25s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  transform-origin: left center;
}
@media (prefers-reduced-motion: reduce) {
  .ba-sync-bar-run { animation: none; transform: none; }
}
`;

export default function TopSyncBar() {
  const { syncing } = useSyncActivity();
  const [phase, setPhase] = useState("idle"); // "idle" | "active" | "finishing"
  const wasSyncingRef = useRef(false);

  useEffect(() => {
    if (syncing) {
      wasSyncingRef.current = true;
      const id = setTimeout(() => setPhase("active"), 100);
      return () => clearTimeout(id);
    }
    if (wasSyncingRef.current) {
      wasSyncingRef.current = false;
      const startId = setTimeout(() => setPhase("finishing"), 0);
      const id = setTimeout(() => setPhase("idle"), 420);
      return () => {
        clearTimeout(startId);
        clearTimeout(id);
      };
    }
    return undefined;
  }, [syncing]);

  if (phase === "idle") return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2.5px] overflow-hidden bg-transparent transition-opacity duration-300 ${
        phase === "finishing" ? "opacity-0" : "opacity-100"
      }`}
    >
      <style>{BAR_CSS}</style>
      <div
        className={`h-full w-full bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-500 dark:from-indigo-400 dark:via-sky-300 dark:to-indigo-400 transition-transform duration-300 ${
          phase === "active" ? "ba-sync-bar-run" : "translate-x-0 scale-x-100"
        }`}
      />
    </div>
  );
}
