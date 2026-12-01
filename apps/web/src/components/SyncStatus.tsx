import type { SavedAccount } from "../account";
import { signInWithGitHub } from "../auth";
import { useSync } from "../useSync";

export function SyncStatus({ account }: { account: SavedAccount }) {
  const { status, unsent, syncNow } = useSync(account.userId);

  const messages = {
    syncing: "Syncing...",
    synced: "Synced",
    failed: unsent > 0 ? `Not synced, ${unsent} unsent` : "Not synced",
    signedOut: account.isDemo
      ? "This demo can't sync anymore. Leave it to start a new one."
      : "Sign in again to sync",
  };

  return (
    <div className="flex items-center gap-3 text-sm text-gray-600">
      <span role="status">{messages[status]}</span>
      {status === "signedOut" && !account.isDemo ? (
        <button onClick={() => void signInWithGitHub()} className="underline">
          Sign in
        </button>
      ) : (
        <button
          onClick={syncNow}
          disabled={status === "syncing"}
          className="underline disabled:opacity-50"
        >
          Sync now
        </button>
      )}
    </div>
  );
}
