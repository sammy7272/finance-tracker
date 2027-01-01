import type { ReactNode } from "react";

/** Shown in place of content that could not load. */
export function Failed({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div className="glass mx-auto max-w-xl p-8" role="alert">
      <h2 className="text-h2">This page didn't load</h2>
      <p className="mt-2 mb-5 text-soft">{error.message}</p>
      <button type="button" className="btn btn-blue" onClick={retry}>Try again</button>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="text-lead">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-soft">{children}</div>}
    </div>
  );
}
