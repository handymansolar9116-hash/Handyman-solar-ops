"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { SiteGeofence, WorkerLocation } from "@/lib/gps";

const STATUS_COLOR: Record<string, string> = {
  on_site: "#0f7a4a",
  en_route: "#c4922a",
  off_site: "#c2410c",
  offline: "#6b7280",
  checked_out: "#9ca3af",
};

type HistoryPoint = { lat: number; lng: number };

export function FieldMap({
  sites,
  workers,
  selectedId,
  trail,
  onSelect,
}: {
  sites: SiteGeofence[];
  workers: WorkerLocation[];
  selectedId: string | null;
  trail: HistoryPoint[];
  onSelect: (workerId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const fittedRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true }).setView([3.8, 101.7], 7);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    for (const site of sites.filter((row) => row.active)) {
      L.circle([site.lat, site.lng], {
        radius: site.radiusMeters,
        color: "#0c2340",
        weight: 1,
        fillColor: "#c4922a",
        fillOpacity: 0.12,
      })
        .bindTooltip(`${site.siteName} · ${site.radiusMeters}m`)
        .addTo(layer);
      L.circleMarker([site.lat, site.lng], {
        radius: 6,
        color: "#0c2340",
        weight: 2,
        fillColor: "#e8c36a",
        fillOpacity: 1,
      })
        .bindTooltip(`${site.siteName} · ${site.radiusMeters}m geofence`)
        .addTo(layer);
    }

    if (trail.length > 1) {
      L.polyline(
        trail.map((point) => [point.lat, point.lng] as [number, number]),
        { color: "#0c2340", weight: 3, opacity: 0.7 },
      ).addTo(layer);
    }

    for (const worker of workers) {
      if (worker.lat == null || worker.lng == null || worker.status === "checked_out") continue;
      const color = STATUS_COLOR[worker.status] ?? "#6b7280";
      const marker = L.circleMarker([worker.lat, worker.lng], {
        radius: worker.workerId === selectedId ? 11 : 8,
        color: "#fff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });
      marker.bindTooltip(`${worker.fullName} · ${worker.status.replace("_", " ")}`);
      marker.on("click", () => onSelect(worker.workerId));
      marker.addTo(layer);
    }

    const selected = workers.find((row) => row.workerId === selectedId);
    if (selected?.lat != null && selected.lng != null) {
      map.setView([selected.lat, selected.lng], Math.max(map.getZoom(), 14));
    } else if (!fittedRef.current && sites.length > 0) {
      const bounds = L.latLngBounds(sites.map((site) => [site.lat, site.lng] as [number, number]));
      map.fitBounds(bounds.pad(0.25));
      fittedRef.current = true;
    }
  }, [sites, workers, selectedId, trail, onSelect]);

  return <div ref={containerRef} className="h-[48vh] min-h-[320px] w-full overflow-hidden rounded-3xl border border-[var(--line)]" />;
}
