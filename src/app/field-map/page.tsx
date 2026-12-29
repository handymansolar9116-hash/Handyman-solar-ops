"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ENTITIES } from "@/lib/constants";
import type { SiteGeofence, WorkerLocation } from "@/lib/gps";
import type { EntityId } from "@/lib/types";
import { ManagementGate } from "@/components/ManagementGate";

const FieldMap = dynamic(() => import("@/components/FieldMap").then((mod) => mod.FieldMap), {
  ssr: false,
  loading: () => <p className="text-sm text-[var(--muted)]">Loading live map…</p>,
});

type WorkerDetail = WorkerLocation & {
  history?: Array<{ lat: number; lng: number; recordedAt: string }>;
};

function myt(value: string) {
  return new Date(value).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" });
}

export default function FieldMapPage() {
  return (
    <ManagementGate>
      <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading live map…</p>}>
        <FieldMapScreen />
      </Suspense>
    </ManagementGate>
  );
}

function FieldMapScreen() {
  const searchParams = useSearchParams();
  const [sites, setSites] = useState<SiteGeofence[]>([]);
  const [workers, setWorkers] = useState<WorkerLocation[]>([]);
  const [entity, setEntity] = useState<EntityId | "all">("all");
  const [status, setStatus] = useState("all");
  const [siteId, setSiteId] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("worker"));
  const [detail, setDetail] = useState<WorkerDetail | null>(null);
  const [simulator, setSimulator] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [siteRes, workerRes, pmsRes] = await Promise.all([
      fetch("/api/gps/sites"),
      fetch("/api/gps/workers"),
      fetch("/api/pms/overview"),
    ]);
    if (!siteRes.ok || !workerRes.ok) {
      setError("Unable to load live field positions.");
      return;
    }
    const siteJson = await siteRes.json();
    const workerJson = await workerRes.json();
    setSites(siteJson.sites);
    setWorkers(workerJson.workers);
    if (pmsRes.ok) {
      const pms = await pmsRes.json();
      setSimulator(Boolean(pms.gps?.simulator));
    }
    setError(null);
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 12000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void fetch(`/api/gps/workers?workerId=${encodeURIComponent(selectedId)}`)
      .then((response) => response.json())
      .then((json) => {
        setDetail(json.worker ?? null);
        window.setTimeout(() => {
          document.getElementById("worker-detail")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }, 50);
      });
  }, [selectedId, workers]);

  const visible = useMemo(() => {
    return workers.filter((worker) => {
      if (entity !== "all" && worker.entityId !== entity) return false;
      if (status !== "all" && worker.status !== status) return false;
      if (siteId !== "all" && worker.assignedSiteId !== siteId) return false;
      return worker.status !== "checked_out";
    });
  }, [workers, entity, status, siteId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Live field map</h1>
          <p className="text-sm text-[var(--muted)]">
            Phone GPS for on-site crews, with project geofences across Peninsular Malaysia.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/field-gps" className="btn btn-primary">
            Worker check-in
          </Link>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              const next = !simulator;
              await fetch("/api/gps/simulate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ enabled: next }),
              });
              setSimulator(next);
              await refresh();
            }}
          >
            {simulator ? "Demo movement on" : "Simulate live movement"}
          </button>
        </div>
      </div>

      {simulator ? (
        <div className="card px-4 py-3 text-sm">
          <span className="badge mr-2 bg-[var(--gold-2)] text-[#3d2d08]">DEMO / SIMULATE</span>
          Preview crews move around site geofences until a real phone checks in.
        </div>
      ) : null}
      {error ? <p className="text-sm text-[var(--bad)]">{error}</p> : null}

      <div className="grid gap-2 md:grid-cols-3">
        <select className="field" value={entity} onChange={(event) => setEntity(event.target.value as EntityId | "all")}>
          <option value="all">All entities</option>
          {Object.values(ENTITIES).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select className="field" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All statuses</option>
          <option value="on_site">On site</option>
          <option value="en_route">En route</option>
          <option value="off_site">Off site</option>
          <option value="offline">Offline / stale</option>
        </select>
        <select className="field" value={siteId} onChange={(event) => setSiteId(event.target.value)}>
          <option value="all">All sites</option>
          {sites.map((site) => (
            <option key={site.id} value={site.id}>
              {site.siteName}
            </option>
          ))}
        </select>
      </div>

      <FieldMap
        sites={sites}
        workers={visible}
        selectedId={selectedId}
        trail={detail?.history ?? []}
        onSelect={setSelectedId}
      />

      {detail ? (
        <aside id="worker-detail" className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                {ENTITIES[detail.entityId].name}
              </p>
              <h2 className="text-xl font-semibold">{detail.fullName}</h2>
              <p className="text-sm text-[var(--muted)]">
                {detail.position} · {detail.team} · PMS {detail.monthlyScore ?? "—"}
              </p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => setSelectedId(null)}>
              Close
            </button>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div>
              <dt className="text-[var(--muted)]">Status</dt>
              <dd className="font-semibold">{detail.status.replace("_", " ")}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Distance to site</dt>
              <dd className="font-semibold">{detail.distanceToSiteM != null ? `${Math.round(detail.distanceToSiteM)} m` : "—"}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Accuracy</dt>
              <dd className="font-semibold">{detail.accuracyMeters != null ? `±${Math.round(detail.accuracyMeters)} m` : "—"}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Battery</dt>
              <dd className="font-semibold">{detail.batteryPct != null ? `${Math.round(detail.batteryPct)}%` : "—"}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-[var(--muted)]">Last ping {myt(detail.updatedAt)} MYT</p>
        </aside>
      ) : null}

      <section className="grid gap-3 md:grid-cols-2">
        {sites.map((site) => (
          <article key={site.id} className="card p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              {ENTITIES[site.entityId].shortName} · {site.state}
            </p>
            <h2 className="font-semibold">{site.siteName}</h2>
            <label className="mt-2 block text-xs text-[var(--muted)]">
              Geofence radius (m)
              <input
                className="field mt-1"
                type="number"
                min={50}
                max={2000}
                defaultValue={site.radiusMeters}
                onBlur={async (event) => {
                  await fetch("/api/gps/sites", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: site.id, radiusMeters: Number(event.target.value) }),
                  });
                  await refresh();
                }}
              />
            </label>
          </article>
        ))}
      </section>

    </div>
  );
}
