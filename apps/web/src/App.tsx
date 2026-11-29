import { useState } from "react";
import { BackupPage } from "./pages/BackupPage";
import { HistoryPage } from "./pages/HistoryPage";
import { TodayPage } from "./pages/TodayPage";
import { useToday } from "./useToday";

const pages = ["Today", "History", "Backup"] as const;

export function App() {
  const today = useToday();
  const [page, setPage] = useState<(typeof pages)[number]>("Today");

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <header className="space-y-3">
        <h1 className="text-2xl font-bold">Calorie Tracker</h1>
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
        {page === "Backup" && <BackupPage />}
      </main>
    </div>
  );
}
