import { useState } from "react";
import { currentAccount } from "./account";
import { auth } from "./auth";
import { AccountMenu } from "./components/AccountMenu";
import { SyncStatus } from "./components/SyncStatus";
import { BackupPage } from "./pages/BackupPage";
import { CoachPage } from "./pages/CoachPage";
import { HistoryPage } from "./pages/HistoryPage";
import { TodayPage } from "./pages/TodayPage";
import { WelcomePage } from "./pages/WelcomePage";
import { useToday } from "./useToday";

// Sync and the coach need an account. Without sign-in, data only stays in this browser.
const account = auth ? currentAccount : null;

type Page = "Today" | "History" | "Coach" | "Backup";

const pages: Page[] = account
  ? ["Today", "History", "Coach", "Backup"]
  : ["Today", "History", "Backup"];

export function App() {
  const today = useToday();
  const [page, setPage] = useState<Page>("Today");

  if (auth && !account) return <WelcomePage />;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Calorie Tracker</h1>
          {account && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <SyncStatus account={account} />
              <AccountMenu account={account} />
            </div>
          )}
        </div>
        <nav className="flex gap-4 border-b border-gray-200">
          {pages.map((name) => (
            <button
              key={name}
              onClick={() => setPage(name)}
              aria-current={page === name ? "page" : undefined}
              className="pb-2 aria-[current=page]:border-b-2 aria-[current=page]:border-black aria-[current=page]:font-bold"
            >
              {name}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {page === "Today" && <TodayPage today={today} />}
        {page === "History" && <HistoryPage today={today} />}
        {page === "Coach" && account && <CoachPage userId={account.userId} today={today} />}
        {page === "Backup" && <BackupPage />}
      </main>
    </div>
  );
}
