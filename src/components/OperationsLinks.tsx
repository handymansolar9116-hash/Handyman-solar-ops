"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function OperationsLinks() {
  const [canManage, setCanManage] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    void fetch("/api/access/me")
      .then((response) => response.json())
      .then((json) => {
        setCanManage(Boolean(json.canViewManagementOps));
        setIsSuperAdmin(Boolean(json.isSuperAdmin));
      })
      .catch(() => undefined);
  }, []);

  if (!canManage && !isSuperAdmin) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {canManage ? (
        <>
          <Link href="/field-map" className="btn btn-primary">
            Live field map
          </Link>
          <Link href="/field-gps" className="btn btn-ghost">
            Worker GPS check-in
          </Link>
          <Link href="/pms" className="btn btn-ghost">
            PMS workforce
          </Link>
        </>
      ) : null}
      {isSuperAdmin ? (
        <Link href="/access" className="btn btn-ghost">
          Access control
        </Link>
      ) : null}
    </div>
  );
}
