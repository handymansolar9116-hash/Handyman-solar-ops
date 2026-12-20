"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { haversineMeters } from "@/lib/geo";
import type { PmsEmployee } from "@/lib/pms-preview";
import type { SiteGeofence } from "@/lib/gps";

type BatteryManager = { level: number };

export default function FieldGpsPage() {
  const [employees, setEmployees] = useState<PmsEmployee[]>([]);
  const [sites, setSites] = useState<SiteGeofence[]>([]);
  const [workerId, setWorkerId] = useState("");
  const [code, setCode] = useState("");
  const [siteId, setSiteId] = useState("");
  const [tracking, setTracking] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [battery, setBattery] = useState<number | null>(null);
  const [status, setStatus] = useState("Ready to check in");
  const [error, setError] = useState<string | null>(null);
  const watchRef = useRef<number | null>(null);
  const lastPingRef = useRef(0);

  useEffect(() => {
    void Promise.all([fetch("/api/pms/overview"), fetch("/api/gps/sites")]).then(async ([pmsRes, siteRes]) => {
      const pms = await pmsRes.json();
      const siteJson = await siteRes.json();
      setEmployees((pms.employees ?? []).filter((row: PmsEmployee) => row.isFieldRole && !row.suspended));
      setSites(siteJson.sites ?? []);
    });
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> };
    void nav.getBattery?.().then((manager) => setBattery(Math.round(manager.level * 100)));
  }, []);

  const selected = useMemo(
    () => employees.find((row) => row.id === workerId) ?? employees.find((row) => row.employeeCode === code.toUpperCase()),
    [employees, workerId, code],
  );
  const site = sites.find((row) => row.id === siteId);

  async function sendPing(position: GeolocationPosition, checkout = false) {
    if (!selected || !site) return;
    const response = await fetch("/api/gps/ping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workerId: selected.id,
        pmsProfileId: selected.id,
        employeeCode: selected.employeeCode,
        fullName: selected.fullName,
        entityId: selected.entityId,
        department: selected.department,
        team: selected.team,
        position: selected.position,
        phone: selected.phone,
        assignedSiteId: site.id,
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracyMeters: position.coords.accuracy,
        speedMps: position.coords.speed,
        heading: position.coords.heading,
        batteryPct: battery,
        checkout,
      }),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error ?? "Ping failed");
    setStatus(json.worker?.status?.replace("_", " ") ?? "Live");
  }

  function stopWatch() {
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    setTracking(false);
  }

  async function checkIn() {
    if (!selected || !site) {
      setError("Select your name and assigned site first.");
      return;
    }
    if (!navigator.geolocation) {
      setError("This phone browser does not support GPS.");
      return;
    }
    setError(null);
    setTracking(true);
    setStatus("Waiting for GPS…");
    watchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setAccuracy(position.coords.accuracy);
        const meters = haversineMeters(position.coords.latitude, position.coords.longitude, site.lat, site.lng);
        setDistance(meters);
        const now = Date.now();
        if (now - lastPingRef.current < 15000) return;
        lastPingRef.current = now;
        void sendPing(position).catch((err: unknown) => setError(err instanceof Error ? err.message : "Ping failed"));
      },
      (geoError) => {
        setError(geoError.message);
        stopWatch();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }

  async function checkOut() {
    stopWatch();
    if (!selected) return;
    await fetch("/api/gps/ping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workerId: selected.id, employeeCode: selected.employeeCode, checkout: true }),
    });
    setStatus("Checked out");
    setDistance(null);
  }

  useEffect(() => () => stopWatch(), []);

  return (
    <div className="mx-auto min-h-screen max-w-md space-y-4 px-4 py-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Handyman Group field crew</p>
        <h1 className="text-2xl font-semibold">Share live GPS</h1>
        <p className="text-sm text-[var(--muted)]">Open this page on the phone that is on site. Keep it open while sharing.</p>
      </div>

      <div className={`card p-4 text-sm ${tracking ? "bg-[#d7eadc]" : ""}`}>
        {tracking
          ? "Live GPS sharing is active. Supervisors can see this phone on the field map."
          : "GPS sharing is off. Check in when you arrive at the project site."}
      </div>

      <label className="block text-sm font-semibold">
        Worker
        <select className="field mt-1" value={workerId} onChange={(event) => setWorkerId(event.target.value)}>
          <option value="">Select name</option>
          {employees.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.fullName} · {employee.employeeCode}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold">
        Or employee code
        <input className="field mt-1" value={code} onChange={(event) => setCode(event.target.value)} placeholder="HG-1042" />
      </label>
      <label className="block text-sm font-semibold">
        Assigned site
        <select className="field mt-1" value={siteId} onChange={(event) => setSiteId(event.target.value)}>
          <option value="">Select project site</option>
          {sites.map((item) => (
            <option key={item.id} value={item.id}>
              {item.siteName}
            </option>
          ))}
        </select>
      </label>

      <div className="card grid grid-cols-2 gap-3 p-4 text-sm">
        <div>
          <p className="text-[var(--muted)]">Accuracy</p>
          <p className="font-semibold">{accuracy != null ? `±${Math.round(accuracy)} m` : "—"}</p>
        </div>
        <div>
          <p className="text-[var(--muted)]">Battery</p>
          <p className="font-semibold">{battery != null ? `${battery}%` : "Not reported"}</p>
        </div>
        <div className="col-span-2">
          <p className="text-[var(--muted)]">Geofence</p>
          <p className="font-semibold">
            {distance == null
              ? "Waiting for a fix"
              : distance <= (site?.radiusMeters ?? 250)
                ? `Inside site geofence — ${Math.round(distance)}m from center`
                : `${Math.round(distance)}m from site center`}
          </p>
        </div>
        <div className="col-span-2">
          <p className="text-[var(--muted)]">Status</p>
          <p className="font-semibold">{status}</p>
        </div>
      </div>

      {error ? <p className="rounded-2xl bg-[#f8d7d3] px-3 py-2 text-sm font-semibold text-[var(--bad)]">{error}</p> : null}

      <button type="button" className="btn btn-primary w-full py-4 text-base" onClick={() => void checkIn()} disabled={tracking}>
        Check In & Share Live GPS
      </button>
      <button type="button" className="btn btn-ghost w-full py-4 text-base" onClick={() => void checkOut()}>
        Stop / Check Out
      </button>
      <Link href="/field-map" className="block text-center text-sm font-semibold text-[var(--navy)]">
        Open live field map
      </Link>
    </div>
  );
}
