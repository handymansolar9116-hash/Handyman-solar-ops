"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAppData } from "@/components/AppDataProvider";
import type { CameraPreset } from "@/components/ThreeOffice";
import { ENTITIES, SALES_REPS } from "@/lib/constants";
import { formatMyr } from "@/lib/format";
import { deskStats, OFFICE_ROLES, roleQueue, withSalesRep, type OfficeRole } from "@/lib/office";
import type { Deal, OfficeRoleId, SalesRepId } from "@/lib/types";

const ThreeOffice = dynamic(
  () => import("@/components/ThreeOffice").then((mod) => mod.ThreeOffice),
  { ssr: false },
);

export default function VirtualOfficePage() {
  const { data, refresh, loading } = useAppData();
  const [selected, setSelected] = useState<OfficeRoleId | null>(null);
  const [view, setView] = useState<"3d" | "2d">("3d");
  const [preset, setPreset] = useState<CameraPreset>("overview");
  const [presetTick, setPresetTick] = useState(0);
  const [walking, setWalking] = useState(true);
  const [workforce, setWorkforce] = useState<{ averageScore: number; fieldCrew: number; onSite: number; mode: string } | null>(null);

  useEffect(() => {
    void fetch("/api/pms/overview")
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        if (!json) return;
        setWorkforce({
          averageScore: json.summary?.averageScore ?? 0,
          fieldCrew: json.summary?.fieldCrew ?? 0,
          onSite: json.gps?.onSite ?? 0,
          mode: json.mode ?? "preview",
        });
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const desks = useMemo(() => {
    if (!data) return [];
    return OFFICE_ROLES.map((role) => ({ role, stats: deskStats(data.store, role.id) }));
  }, [data]);

  if (loading && !data) return <p className="text-sm text-[var(--muted)]">Loading virtual office…</p>;
  if (!data) return <p className="text-sm text-[var(--bad)]">Unable to load live CRM data.</p>;

  const role = OFFICE_ROLES.find((item) => item.id === selected) ?? null;
  const queue = role ? roleQueue(data.store, role.id) : null;

  return (
    <div className="space-y-3 md:space-y-5">
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <LogoChip src="/logos/handyman-group.jpg" alt="Handyman Group" />
          <LogoChip src="/logos/maggen-energy.png" alt="MagGen Energy" />
          <LogoChip src="/logos/genesis-solar.png" alt="Genesis Solar" />
          <LogoChip src="/logos/dr-solar.jpg" alt="Dr. Solar" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
          Handyman Group Sdn Bhd
        </p>
        <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Virtual Office</h1>
        <p className="mt-1 hidden text-sm text-[var(--muted)] md:block">
          Live C-level and sales floor, wired to the solar-ops CRM. Tap a desk to open its queue.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={`btn ${view === "3d" ? "btn-primary" : "btn-ghost"}`} onClick={() => setView("3d")}>
          3D Office
        </button>
        <button type="button" className={`btn ${view === "2d" ? "btn-primary" : "btn-ghost"}`} onClick={() => setView("2d")}>
          2D Floorplan
        </button>
      </div>

      {view === "3d" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["overview", "Overview"],
                ["reception", "Reception & Logos"],
                ["executive", "Executive & C-Suite"],
                ["meeting", "Meeting Room"],
                ["sales", "Sales Floor"],
                ["relax", "Pantry & Relax Zone"],
              ] as Array<[CameraPreset, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`btn whitespace-nowrap ${preset === id ? "btn-gold" : "btn-ghost"}`}
                onClick={() => {
                  setPreset(id);
                  setPresetTick((value) => value + 1);
                }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className={`btn whitespace-nowrap ${walking ? "btn-gold" : "btn-ghost"}`}
              onClick={() => setWalking((value) => !value)}
            >
              {walking ? "Walking" : "At Desks"}
            </button>
          </div>
          <ThreeOffice
            desks={desks}
            selectedId={selected}
            preset={preset}
            presetTick={presetTick}
            walking={walking}
            groupWonMyr={data.kpis.closedWonYtdMyr}
            groupTargetMyr={data.kpis.combinedTargetMyr}
            onSelect={setSelected}
            onUnavailable={() => setView("2d")}
          />
          <p className="text-xs text-[var(--muted)]">
            Drag to orbit, pinch or scroll to zoom. Tap a walking teammate, desk, or label to open its live queue.
          </p>
        </div>
      ) : (
        <>
          <section className="card p-4">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Headquarters floorplan</h2>
            <div className="mt-3 grid gap-2 text-sm md:grid-cols-3">
              {[
                "Reception & logo wall",
                "CEO suite and Kai station",
                "CRO, COO, CFO, CMO, CTO private offices",
                "Executive boardroom",
                "Sales floor bullpen",
                "Pantry, lounge, and recreation zone",
              ].map((room) => (
                <div key={room} className="rounded-2xl border border-[var(--line)] bg-white px-3 py-2 font-semibold">
                  {room}
                </div>
              ))}
            </div>
          </section>
          <OfficeWing title="Executive Suite" roles={desks.filter((item) => item.role.wing === "executive")} onOpen={setSelected} />
          <OfficeWing title="C-Suite Wing" roles={desks.filter((item) => item.role.wing === "csuite")} onOpen={setSelected} />
          <OfficeWing title="Sales Floor" roles={desks.filter((item) => item.role.wing === "sales")} onOpen={setSelected} />
        </>
      )}

      {role && queue ? (
        <RoleDrawer
          role={role}
          queue={queue}
          deals={data.store.deals.map(withSalesRep)}
          onClose={() => setSelected(null)}
          onAssigned={refresh}
          workforce={workforce}
        />
      ) : null}
    </div>
  );
}

function LogoChip({ src, alt }: { src: string; alt: string }) {
  return (
    <span className="flex h-12 items-center rounded-xl bg-black px-2 py-1 md:h-14">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="h-full w-auto max-w-[7.5rem] object-contain" />
    </span>
  );
}

function OfficeWing({
  title,
  roles,
  onOpen,
}: {
  title: string;
  roles: Array<{ role: OfficeRole; stats: ReturnType<typeof deskStats> }>;
  onOpen: (id: OfficeRoleId) => void;
}) {
  return (
    <section className="card p-4 md:p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">{title}</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {roles.map(({ role, stats }) => (
          <button
            key={role.id}
            type="button"
            onClick={() => onOpen(role.id)}
            className="rounded-2xl border border-[var(--line)] bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{role.title}</p>
                <h3 className="mt-1 font-semibold">{role.name}</h3>
              </div>
              <span className={`badge ${stats.status === "Active" ? "bg-[#d7eadc] text-[#0f7a4a]" : "bg-[var(--paper-2)]"}`}>
                {stats.status}
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--muted)]">{role.mandate}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-[var(--muted)]">Active deals</dt>
                <dd className="font-semibold">{stats.activeDeals}</dd>
              </div>
              <div>
                <dt className="text-[var(--muted)]">Open pipeline</dt>
                <dd className="font-semibold">{formatMyr(stats.openPipelineMyr, true)}</dd>
              </div>
              <div>
                <dt className="text-[var(--muted)]">Won vs target</dt>
                <dd className="font-semibold">
                  {formatMyr(stats.wonRevenueMyr)} / {formatMyr(stats.targetMyr)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--muted)]">Follow-ups / handoffs</dt>
                <dd className="font-semibold">{stats.pendingItems}</dd>
              </div>
            </dl>
          </button>
        ))}
      </div>
    </section>
  );
}

function RoleDrawer({
  role,
  queue,
  deals,
  onClose,
  onAssigned,
  workforce,
}: {
  role: OfficeRole;
  queue: ReturnType<typeof roleQueue>;
  deals: Deal[];
  onClose: () => void;
  onAssigned: () => Promise<void>;
  workforce: { averageScore: number; fieldCrew: number; onSite: number; mode: string } | null;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[rgba(12,35,64,0.35)] p-0 md:items-stretch md:justify-end">
      <button type="button" className="absolute inset-0" aria-label="Close role drawer" onClick={onClose} />
      <aside className="relative z-10 max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-[var(--card)] p-5 shadow-2xl md:h-full md:max-h-none md:max-w-xl md:rounded-none">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{role.title}</p>
            <h2 className="text-xl font-semibold">{role.name}</h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="mt-2 text-sm text-[var(--muted)]">{role.mandate}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={role.pipelineHref} className="btn btn-primary">
            Open pipeline
          </Link>
          <Link href={role.handoffHref} className="btn btn-ghost">
            Open handoffs
          </Link>
        </div>

        {(role.id === "ceo" || role.id === "coo" || role.id === "cto") && workforce ? (
          <div className="mt-4 rounded-2xl bg-[var(--paper)] p-4 text-sm">
            <p className="font-semibold">PMS & on-site workforce</p>
            <p>
              {workforce.mode === "live" ? "Live Supabase PMS" : "PMS preview"} · average {workforce.averageScore}
            </p>
            <p>
              Field crew {workforce.fieldCrew} · on site now {workforce.onSite}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href="/pms" className="btn btn-ghost">
                Open PMS
              </Link>
              <Link href="/field-map" className="btn btn-ghost">
                Open field map
              </Link>
            </div>
          </div>
        ) : null}

        {role.id === "cfo" || role.id === "ceo" ? (
          <div className="mt-4 grid gap-2">
            {queue.entities.map((entity) => (
              <div key={entity.entityId} className="rounded-2xl border border-[var(--line)] p-3 text-sm">
                <p className="font-semibold">{entity.name}</p>
                <p className="text-[var(--muted)]">
                  Won {formatMyr(entity.closedWonYtdMyr)} of {formatMyr(entity.targetMyr)} · pipeline {formatMyr(entity.weightedPipelineMyr)}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {role.id === "cmo" ? (
          <div className="mt-4 space-y-2">
            {queue.sources.map((row) => (
              <div key={row.source} className="flex items-center justify-between rounded-2xl border border-[var(--line)] p-3 text-sm">
                <span className="font-semibold">{row.source}</span>
                <span>
                  {row.count} · {formatMyr(row.valueMyr, true)}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {role.id === "cto" ? (
          <div className="mt-4 rounded-2xl bg-[var(--paper)] p-4 text-sm">
            <p>CRM records online · {deals.length} deals</p>
            <p>Intake leads captured · {queue.intakeCount}</p>
            <p>Installation jobs · {queue.jobs}</p>
            <p>Webhook intake is protected by the app secret and rate limits.</p>
          </div>
        ) : null}

        {role.id === "coo" || role.id === "kai" ? (
          <div className="mt-4 space-y-2">
            <h3 className="font-semibold">Pending handoffs</h3>
            {queue.handoffs.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No pending handoffs.</p>
            ) : (
              queue.handoffs.map((handoff) => (
                <div key={handoff.id} className="rounded-2xl border border-[var(--line)] p-3 text-sm">
                  {handoff.reason}
                </div>
              ))
            )}
            <p className="text-sm text-[var(--muted)]">
              O&M contracts {queue.omContracts} · academy cohorts {queue.cohorts}
            </p>
          </div>
        ) : null}

        <div className="mt-4 space-y-2">
          <h3 className="font-semibold">Live queue</h3>
          {queue.deals.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No live records in this queue.</p>
          ) : (
            queue.deals.map((deal) => (
              <article key={deal.id} className="rounded-2xl border border-[var(--line)] p-3">
                <Link href={`/crm/${deal.id}`} className="font-semibold hover:underline">
                  {deal.title}
                </Link>
                <p className="text-sm text-[var(--muted)]">
                  {ENTITIES[deal.entityId].shortName} · {deal.segment} · {formatMyr(deal.valueMyr)} · {deal.stage}
                </p>
                <label className="mt-2 block text-xs font-semibold text-[var(--muted)]">
                  Sales rep
                  <select
                    className="field mt-1"
                    value={deal.salesRepId ?? ""}
                    onChange={async (event) => {
                      await fetch(`/api/deals/${deal.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ salesRepId: event.target.value as SalesRepId }),
                      });
                      await onAssigned();
                    }}
                  >
                    {Object.values(SALES_REPS).map((rep) => (
                      <option key={rep.id} value={rep.id}>
                        {rep.shortName}
                      </option>
                    ))}
                  </select>
                </label>
              </article>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
