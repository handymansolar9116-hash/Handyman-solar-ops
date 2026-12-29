"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Building2,
  ClipboardCheck,
  ChartColumn,
  LayoutDashboard,
  Building,
  MapPinned,
  SunMedium,
  Workflow,
  MessageCircle,
  Landmark,
} from "lucide-react";
import { ENTITY_LIST } from "@/lib/constants";
import { cn } from "@/lib/format";
import { useEffect, useState } from "react";
import { useAppData } from "./AppDataProvider";
import type { EntityFilter } from "@/lib/types";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/crm", label: "Pipeline", icon: Building2 },
  { href: "/analytics", label: "Ads", icon: ChartColumn },
  { href: "/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { href: "/virtual-office", label: "Office", icon: Building },
  { href: "/automation", label: "Automation", icon: Workflow },
  { href: "/operations", label: "Operations", icon: Activity },
  { href: "/pms", label: "PMS", icon: ClipboardCheck },
  { href: "/field-map", label: "Field", icon: MapPinned },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { entity, setEntity, data } = useAppData();
  const sample = data?.store.usingSampleData;
  const [canManage, setCanManage] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [salesRepId, setSalesRepId] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/access/me")
      .then((response) => response.json())
      .then((json) => {
        setCanManage(Boolean(json.canViewManagementOps));
        setIsSuperAdmin(Boolean(json.isSuperAdmin));
        setSalesRepId(json.salesRepId ?? null);
      })
      .catch(() => undefined);
  }, []);

  const nav = [
    ...NAV.filter((item) => {
      if (item.href === "/pms" || item.href === "/field-map") return canManage;
      if (item.href === "/whatsapp") return canManage || Boolean(salesRepId);
      return true;
    }),
    ...(canManage ? [{ href: "/finance", label: "Finance", icon: Landmark }] : []),
    ...(isSuperAdmin ? [{ href: "/access", label: "Access", icon: ClipboardCheck }] : []),
  ];

  if (pathname.startsWith("/capture") || pathname.startsWith("/field-gps")) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen pb-44 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[rgba(244,239,230,0.92)] backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--navy)] text-[var(--gold-2)]">
              <SunMedium size={20} />
            </span>
            <span>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
                Handyman Group
              </span>
              <span className="block text-sm font-semibold md:text-base">
                Solar Ops CRM
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((item) => {
              const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-full px-3 py-2 text-sm font-semibold",
                    active ? "bg-[var(--navy)] text-white" : "text-[var(--muted)] hover:bg-white",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 scrollbar-thin">
          <FilterChip
            active={entity === "all"}
            onClick={() => setEntity("all")}
            label="All Group"
          />
          {ENTITY_LIST.map((item) => (
            <FilterChip
              key={item.id}
              active={entity === item.id}
              onClick={() => setEntity(item.id as EntityFilter)}
              label={item.shortName}
            />
          ))}
        </div>
      </header>

      {sample && !pathname.startsWith("/virtual-office") ? (
        <div className="mx-auto max-w-7xl px-4 pt-4">
          <div className="card flex flex-col gap-2 px-3 py-2.5 md:flex-row md:items-center md:justify-between md:px-4 md:py-3">
            <p className="text-xs md:text-sm">
              <span className="badge mr-2 bg-[var(--gold-2)] text-[#3d2d08]">SAMPLE DATA</span>
              Realistic Malaysian solar records are loaded so the group dashboard is usable immediately.
            </p>
            {canManage ? (
              <div className="flex flex-wrap gap-2">
                <SeedButton action="reset" label="Reset sample data" />
                <SeedButton action="clear" label="Clear and add real records" />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <main className="mx-auto max-w-7xl px-4 py-5 pb-36 md:pb-5">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--line)] bg-[rgba(255,253,248,0.96)] px-2 py-2 md:hidden">
        <div className="grid grid-cols-4 gap-1">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-w-[4.4rem] flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-semibold",
                  active ? "bg-[var(--navy)] text-white" : "text-[var(--muted)]",
                )}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold",
        active ? "bg-[var(--navy)] text-white" : "bg-white text-[var(--muted)] border border-[var(--line)]",
      )}
    >
      {label}
    </button>
  );
}

function SeedButton({ action, label }: { action: "reset" | "clear"; label: string }) {
  const { refresh } = useAppData();
  return (
    <button
      type="button"
      className="btn btn-ghost"
      onClick={async () => {
        await fetch("/api/seed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        await refresh();
      }}
    >
      {label}
    </button>
  );
}
