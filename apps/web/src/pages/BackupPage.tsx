import { toLocalDate } from "@calorie-tracker/shared";
import { useState, type ChangeEvent } from "react";
import { createBackup, importBackup } from "../backup";

export function BackupPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleExport() {
    setMessage("");
    setError("");
    try {
      const blob = new Blob([await createBackup()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `calorie-tracker-backup-${toLocalDate(new Date())}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not create the backup. Please try again.");
    }
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    setMessage("");
    setError("");
    try {
      const added = await importBackup(await file.text());
      setMessage(
        `Import finished. New saved foods: ${added.presetFoods}, categories: ${added.categories}, ` +
          `logged foods: ${added.entries}, goals: ${added.goals}.`,
      );
    } catch {
      setError("Could not import this file. Nothing was changed.");
    }

    // Lets the same file be chosen again.
    input.value = "";
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-xl font-bold">Import</h2>
        <p className="text-gray-600">
          Choose a backup from v1 or v2. This only adds missing items, so it won't replace
          anything you already have.
        </p>
        <input
          type="file"
          accept=".json,application/json"
          aria-label="Backup file"
          onChange={handleImport}
          className="block w-full rounded border border-gray-300 p-2"
        />
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Export</h2>
        <p className="text-gray-600">Download a copy of all your data.</p>
        <button onClick={handleExport} className="rounded bg-black px-4 py-2 text-white">
          Download backup
        </button>
      </section>
    </div>
  );
}
