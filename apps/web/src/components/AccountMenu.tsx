import { useState } from "react";
import { switchAccount, type SavedAccount } from "../account";
import { auth } from "../auth";
import { db } from "../db";

export function AccountMenu({ account }: { account: SavedAccount }) {
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);

    // This signs out on this device, even if it's offline.
    const { error } = await auth!.signOut({ scope: "local" });
    if (error) console.warn("Couldn't tell Supabase about the sign-out:", error);

    // You can't sign back in to a demo, so delete its data. Other accounts keep theirs,
    // because some of it might not have synced yet.
    if (account.isDemo) {
      await db.delete().catch((error: unknown) => {
        console.warn("Couldn't delete the demo data:", error);
      });
    }

    switchAccount(null);
  }

  return (
    <div className="flex items-center gap-3 text-sm text-gray-600">
      {account.isDemo && (
        <span className="rounded bg-gray-100 px-2 py-0.5 font-medium">Demo</span>
      )}
      <button onClick={handleSignOut} disabled={loading} className="underline disabled:opacity-50">
        {account.isDemo ? "Leave demo" : "Sign out"}
      </button>
    </div>
  );
}
