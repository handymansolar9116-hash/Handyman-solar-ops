"use client";

import { useEffect, useState } from "react";

export function ManagementGate({ children }: { children: React.ReactNode }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    void fetch("/api/access/me")
      .then((response) => response.json())
      .then((json) => setAllowed(Boolean(json.canViewManagementOps)))
      .catch(() => setAllowed(false));
  }, []);

  if (allowed === null) return <p className="text-sm text-[var(--muted)]">Checking access…</p>;
  if (!allowed) {
    return (
      <div className="card p-5">
        <h1 className="text-xl font-semibold">Restricted</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Super Admin or assigned management access required.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
