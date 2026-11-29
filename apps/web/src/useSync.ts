import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "./db";
import { sync } from "./sync";

const SYNC_INTERVAL_MS = 60_000;

/** Syncs after changes, when the app opens or comes back online, and every minute while visible. */
export function useSync(userId: string) {
  const [status, setStatus] = useState<"syncing" | "synced" | "failed">("syncing");
  const running = useRef(false);
  const runAgain = useRef(false);
  const unsent = useLiveQuery(() => db.outbox.count()) ?? 0;

  const syncNow = useCallback(async () => {
    // If a sync is already running, run it once more afterwards to include anything new.
    if (running.current) {
      runAgain.current = true;
      return;
    }

    running.current = true;
    setStatus("syncing");
    let failed: boolean;

    do {
      runAgain.current = false;
      try {
        await sync(userId);
        failed = false;
      } catch (error) {
        console.warn("Sync failed:", error);
        failed = true;
      }
    } while (runAgain.current);

    running.current = false;
    setStatus(failed ? "failed" : "synced");
  }, [userId]);

  useEffect(() => {
    function syncIfVisible() {
      if (document.visibilityState === "visible") void syncNow();
    }

    void syncNow();
    const timer = setInterval(syncIfVisible, SYNC_INTERVAL_MS);
    window.addEventListener("online", syncNow);
    document.addEventListener("visibilitychange", syncIfVisible);

    return () => {
      clearInterval(timer);
      window.removeEventListener("online", syncNow);
      document.removeEventListener("visibilitychange", syncIfVisible);
    };
  }, [syncNow]);

  useEffect(() => {
    if (unsent > 0) void syncNow();
  }, [unsent, syncNow]);

  return { status, unsent, syncNow };
}
