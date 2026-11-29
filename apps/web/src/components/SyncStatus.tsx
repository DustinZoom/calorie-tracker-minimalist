import { useSync } from "../useSync";

export function SyncStatus({ userId }: { userId: string }) {
  const { status, unsent, syncNow } = useSync(userId);

  const messages = {
    syncing: "Syncing...",
    synced: "Synced",
    failed: unsent > 0 ? `Not synced, ${unsent} unsent` : "Not synced",
  };

  return (
    <div className="flex items-center gap-3 text-sm text-gray-600">
      <span role="status">{messages[status]}</span>
      <button
        onClick={syncNow}
        disabled={status === "syncing"}
        className="underline disabled:opacity-50"
      >
        Sync now
      </button>
    </div>
  );
}
