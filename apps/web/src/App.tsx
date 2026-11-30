import { useState } from "react";
import { SyncStatus } from "./components/SyncStatus";
import { BackupPage } from "./pages/BackupPage";
import { CoachPage } from "./pages/CoachPage";
import { HistoryPage } from "./pages/HistoryPage";
import { TodayPage } from "./pages/TodayPage";
import { useToday } from "./useToday";

// Sync and the coach only work in local development until sign-in is built.
const devUserId: string | undefined = import.meta.env.DEV
  ? import.meta.env.VITE_DEV_USER_ID
  : undefined;

type Page = "Today" | "History" | "Coach" | "Backup";

const pages: Page[] = devUserId
  ? ["Today", "History", "Coach", "Backup"]
  : ["Today", "History", "Backup"];

export function App() {
  const today = useToday();
  const [page, setPage] = useState<Page>("Today");

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Calorie Tracker</h1>
          {devUserId && <SyncStatus userId={devUserId} />}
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
        {page === "Coach" && devUserId && <CoachPage userId={devUserId} today={today} />}
        {page === "Backup" && <BackupPage />}
      </main>
    </div>
  );
}
