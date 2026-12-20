"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAppData } from "@/components/AppDataProvider";
import { CREWS, ENTITIES, JOB_MILESTONES } from "@/lib/constants";
import { formatDate, formatKwp, formatMyr } from "@/lib/format";
import type { JobMilestoneKey } from "@/lib/types";

export default function OperationsPage() {
  const { data, entity, refresh } = useAppData();
  const [enroll, setEnroll] = useState({
    cohortId: "",
    participantName: "",
    phone: "",
    company: "",
    paid: true,
  });

  const jobs = useMemo(() => {
    const rows = data?.store.jobs ?? [];
    return entity === "all" ? rows : rows.filter((job) => job.entityId === entity);
  }, [data, entity]);

  if (!data) return <p className="text-sm text-[var(--muted)]">Loading operations…</p>;

  const contracts = data.store.omContracts;
  const cohorts = data.store.cohorts;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Operations, O&M & academy</h1>
        <p className="text-sm text-[var(--muted)]">
          Installation jobs, Dr. Solar preventive maintenance, and training cohorts across Peninsular Malaysia.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/field-map" className="btn btn-primary">
            Live field map
          </Link>
          <Link href="/field-gps" className="btn btn-ghost">
            Worker GPS check-in
          </Link>
          <Link href="/pms" className="btn btn-ghost">
            PMS workforce
          </Link>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Material prep & T-7 payments</h2>
        {(data.store.deals ?? [])
          .filter((deal) => deal.materialPrepStatus && deal.materialPrepStatus !== "Ready")
          .slice(0, 6)
          .map((deal) => (
            <article key={`mat-${deal.id}`} className="card p-4 text-sm">
              <p className="font-semibold">{deal.customerName}</p>
              <p className="text-[var(--muted)]">
                Material prep {deal.materialPrepStatus} · install {deal.confirmedInstallDate ?? "TBC"}
              </p>
            </article>
          ))}
        {(data.store.deals ?? [])
          .filter((deal) => {
            if (!deal.confirmedInstallDate || deal.progressStatus === "Paid") return false;
            const days = (new Date(deal.confirmedInstallDate).getTime() - Date.now()) / 86400000;
            return days >= 0 && days <= 7;
          })
          .map((deal) => (
            <article key={`t7-${deal.id}`} className="card p-4 text-sm">
              <p className="font-semibold">
                {deal.progressStatus === "Invoiced" ? "T-7 50% invoice issued" : "Due for T-7 50% invoice"} · {deal.customerName}
              </p>
              <p className="text-[var(--muted)]">
                {deal.progressStatus ?? "Unbilled"} · install {deal.confirmedInstallDate?.slice(0, 10)}
              </p>
            </article>
          ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Active installation jobs</h2>
        {jobs.map((job) => (
          <article key={job.id} className="card p-4">
            <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  {ENTITIES[job.entityId].shortName} · {job.city}, {job.state}
                </p>
                <h3 className="text-lg font-semibold">{job.projectName}</h3>
                <p className="text-sm text-[var(--muted)]">
                  {job.customerName} · {formatKwp(job.systemKwp)} · {formatMyr(job.valueMyr)}
                </p>
              </div>
              <select
                className="field md:w-48"
                value={job.crew}
                onChange={async (e) => {
                  await fetch(`/api/jobs/${job.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ crew: e.target.value }),
                  });
                  await refresh();
                }}
              >
                {CREWS.map((crew) => (
                  <option key={crew}>{crew}</option>
                ))}
              </select>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {JOB_MILESTONES.map((milestone) => (
                <label key={milestone.key} className="flex items-center gap-2 rounded-xl bg-[var(--paper)] px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={job.milestones[milestone.key]}
                    onChange={async (e) => {
                      await fetch(`/api/jobs/${job.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          milestone: milestone.key as JobMilestoneKey,
                          milestoneDone: e.target.checked,
                        }),
                      });
                      await refresh();
                    }}
                  />
                  {milestone.label}
                </label>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="card overflow-x-auto p-4">
        <h2 className="mb-3 text-lg font-semibold">Dr. Solar O&M contracts</h2>
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
            <tr>
              <th className="py-2">Site</th>
              <th className="py-2">Location</th>
              <th className="py-2">kWp</th>
              <th className="py-2">Annual RM</th>
              <th className="py-2">Next visit</th>
              <th className="py-2">Renewal</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {contracts.map((contract) => (
              <tr key={contract.id} className="border-t border-[var(--line)]">
                <td className="py-3 font-semibold">{contract.siteName}</td>
                <td className="py-3">
                  {contract.city}, {contract.state}
                </td>
                <td className="py-3">{formatKwp(contract.systemKwp)}</td>
                <td className="py-3">{formatMyr(contract.annualValueMyr)}</td>
                <td className="py-3">{formatDate(contract.nextVisitDate)}</td>
                <td className="py-3">{formatDate(contract.renewalDate)}</td>
                <td className="py-3">
                  <span className={`badge ${contract.status === "renewal_due" ? "bg-[#f3d2b0]" : "bg-[#d7eadc]"}`}>
                    {contract.status.replace("_", " ")}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Training academy cohorts</h2>
        {cohorts.map((cohort) => {
          const enrolled = data.store.enrollments.filter((item) => item.cohortId === cohort.id);
          return (
            <article key={cohort.id} className="card p-4">
              <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="font-semibold">{cohort.name}</h3>
                  <p className="text-sm text-[var(--muted)]">
                    {cohort.location} · {formatDate(cohort.startDate)} – {formatDate(cohort.endDate)} · {formatMyr(cohort.feeMyr)}
                  </p>
                </div>
                <p className="text-sm font-semibold">
                  {enrolled.length} / {cohort.capacity} seats · {cohort.status.replace("_", " ")}
                </p>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--paper-2)]">
                <div
                  className="h-full bg-[var(--teal)]"
                  style={{ width: `${Math.min(100, (enrolled.length / cohort.capacity) * 100)}%` }}
                />
              </div>
              <ul className="mt-3 grid gap-1 text-sm md:grid-cols-2">
                {enrolled.map((item) => (
                  <li key={item.id}>
                    {item.participantName} · {item.company} · {item.paid ? "Paid" : "Balance due"}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}

        <form
          className="card grid gap-3 p-4 md:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault();
            await fetch("/api/academy/enrollments", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...enroll,
                cohortId: enroll.cohortId || cohorts[0]?.id,
              }),
            });
            setEnroll({ cohortId: "", participantName: "", phone: "", company: "", paid: true });
            await refresh();
          }}
        >
          <h3 className="md:col-span-2 font-semibold">Add academy enrolment</h3>
          <select
            className="field"
            value={enroll.cohortId}
            onChange={(e) => setEnroll({ ...enroll, cohortId: e.target.value })}
          >
            <option value="">Select cohort</option>
            {cohorts.map((cohort) => (
              <option key={cohort.id} value={cohort.id}>
                {cohort.name}
              </option>
            ))}
          </select>
          <input
            className="field"
            placeholder="Participant name"
            value={enroll.participantName}
            onChange={(e) => setEnroll({ ...enroll, participantName: e.target.value })}
            required
          />
          <input
            className="field"
            placeholder="Phone"
            value={enroll.phone}
            onChange={(e) => setEnroll({ ...enroll, phone: e.target.value })}
          />
          <input
            className="field"
            placeholder="Company"
            value={enroll.company}
            onChange={(e) => setEnroll({ ...enroll, company: e.target.value })}
          />
          <button className="btn btn-primary md:col-span-2" type="submit">
            Enrol participant
          </button>
        </form>
      </section>
    </div>
  );
}
