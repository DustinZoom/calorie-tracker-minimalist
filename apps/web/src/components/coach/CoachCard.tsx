import type { ReactNode } from "react";

interface Props {
  title: string;
  description: string;
  error: string;
  loading: boolean;
  children: ReactNode;
}

/** The layout shared by each coach feature. */
export function CoachCard({ title, description, error, loading, children }: Props) {
  return (
    <section className="space-y-4 rounded border border-gray-200 p-4" aria-busy={loading}>
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-1 text-gray-600">{description}</p>
      </div>
      {children}
      {loading && <p role="status">Thinking... This can take up to a minute.</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </section>
  );
}

export function CoachButton({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <button disabled={loading} className="rounded bg-black px-4 py-2 text-white disabled:opacity-50">
      {children}
    </button>
  );
}
