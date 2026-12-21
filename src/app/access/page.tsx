"use client";

import { useEffect, useState } from "react";

type RoleRow = { email: string; role: string; assigned_by: string | null };

export default function AccessPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const me = await fetch("/api/access/me").then((response) => response.json());
    setAllowed(Boolean(me.isSuperAdmin));
    if (!me.isSuperAdmin) return;
    const response = await fetch("/api/access/roles");
    const json = await response.json();
    setRoles(json.roles ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  if (allowed === null) return <p className="text-sm text-[var(--muted)]">Checking access…</p>;
  if (!allowed) {
    return (
      <div className="card p-5">
        <h1 className="text-xl font-semibold">Restricted</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">Super Admin access required.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Access control</h1>
        <p className="text-sm text-[var(--muted)]">Assign management emails that can open PMS and the live field map.</p>
      </div>
      <form
        className="card flex flex-col gap-2 p-4 md:flex-row"
        onSubmit={async (event) => {
          event.preventDefault();
          setError(null);
          const response = await fetch("/api/access/roles", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, role: "management" }),
          });
          const json = await response.json();
          if (!response.ok) {
            setError(json.error ?? "Unable to save");
            return;
          }
          setRoles(json.roles ?? []);
          setEmail("");
        }}
      >
        <input className="field" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="manager@company.com" />
        <button className="btn btn-primary" type="submit">
          Add management
        </button>
      </form>
      {error ? <p className="text-sm text-[var(--bad)]">{error}</p> : null}
      <div className="space-y-2">
        {roles.map((row) => (
          <div key={row.email} className="card flex items-center justify-between p-3 text-sm">
            <span>
              {row.email} · {row.role}
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                const response = await fetch("/api/access/roles", {
                  method: "DELETE",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ email: row.email }),
                });
                const json = await response.json();
                if (!response.ok) setError(json.error ?? "Unable to remove");
                else setRoles(json.roles ?? []);
              }}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
