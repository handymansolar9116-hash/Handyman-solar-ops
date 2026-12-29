import { sql } from "./db";
import { createId } from "./ids";
import { readStore } from "./store";
import type { Deal, EntityId } from "./types";

export async function ensureFinanceSettings() {
  await sql(
    `insert into finance_settings (id, discount_floor_pct, retention_pct, updated_at)
     values ('main', 5, 5, now())
     on conflict (id) do nothing`,
  );
}

export async function readDiscountFloorPct() {
  await ensureFinanceSettings();
  const rows = await sql<{ discount_floor_pct: string | number }>(
    "select discount_floor_pct from finance_settings where id = 'main'",
  );
  return Number(rows[0]?.discount_floor_pct ?? 5);
}

export async function readRetentionPct() {
  await ensureFinanceSettings();
  const rows = await sql<{ retention_pct: string | number }>("select retention_pct from finance_settings where id = 'main'");
  return Number(rows[0]?.retention_pct ?? 5);
}

export async function setDiscountFloorPct(pct: number, actor: string) {
  if (!Number.isFinite(pct) || pct < 0 || pct > 50) throw new Error("Discount floor must be between 0 and 50.");
  await ensureFinanceSettings();
  await sql(
    "update finance_settings set discount_floor_pct = $1, updated_by = $2, updated_at = now() where id = 'main'",
    [pct, actor],
  );
  return pct;
}

export async function hasMarginApproval(dealId: string) {
  const rows = await sql<{ id: string }>("select id from finance_approvals where deal_id = $1 limit 1", [dealId]);
  return Boolean(rows[0]);
}

export async function approveMargin(dealId: string, actor: string, reason: string) {
  await sql(
    `insert into finance_approvals (id, deal_id, approved_by, reason, created_at)
     values ($1, $2, $3, $4, now())`,
    [createId("fin"), dealId, actor, reason],
  );
}

export async function evaluateDiscount(deal: Deal, discountPct: number | null | undefined) {
  const floor = await readDiscountFloorPct();
  const pct = Number(discountPct ?? deal.discountPct ?? 0);
  const required = pct > floor;
  const approved = required ? await hasMarginApproval(deal.id) : true;
  return { floorExceeded: required, approved, marginApprovalRequired: required && !approved };
}

export async function assertLoaAllowed(deal: Deal, nextLoa: Deal["loaStatus"]) {
  if (nextLoa !== "Issued" && nextLoa !== "Signed") return;
  const check = await evaluateDiscount(deal, deal.discountPct);
  if (check.marginApprovalRequired) {
    throw new Error("Margin approval required — LOA is blocked until Super Admin or management approval is logged.");
  }
}

function daysPast(iso: string | null | undefined, now: Date) {
  if (!iso) return 0;
  return Math.floor((now.getTime() - new Date(iso).getTime()) / (24 * 60 * 60 * 1000));
}

function bucket(days: number) {
  if (days <= 0) return "current";
  if (days <= 30) return "1-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

export async function collectionsLedger(entity: EntityId | "all" = "all") {
  const store = await readStore();
  const retentionPct = await readRetentionPct();
  const now = new Date();
  const rows = store.deals
    .filter((deal) => entity === "all" || deal.entityId === entity)
    .filter((deal) => deal.depositStatus === "Paid" || deal.loaStatus === "Signed" || deal.status === "won")
    .flatMap((deal) => {
      const retentionMyr = Math.round((deal.valueMyr || 0) * (retentionPct / 100));
      const milestones = [
        { key: "10%", amount: deal.depositAmountMyr ?? 0, status: deal.depositStatus, paidAt: deal.depositPaidAt, dueAt: deal.createdAt },
        { key: "50%", amount: deal.progressAmountMyr ?? 0, status: deal.progressStatus, paidAt: deal.progressPaidAt, dueAt: deal.confirmedInstallDate },
        { key: "40%", amount: deal.balanceAmountMyr ?? 0, status: deal.balanceStatus, paidAt: deal.balancePaidAt, dueAt: deal.completionReportedAt },
        {
          key: "retention",
          amount: retentionMyr,
          status: deal.balanceStatus === "Paid" ? "Invoiced" : "Unbilled",
          paidAt: null,
          dueAt: deal.wonAt,
        },
      ];
      return milestones.map((item) => {
        const overdueDays = item.status === "Paid" ? 0 : daysPast(item.dueAt, now);
        return {
          dealId: deal.id,
          customerName: deal.customerName,
          entityId: deal.entityId,
          milestone: item.key,
          amountMyr: item.amount,
          status: item.status ?? "Unbilled",
          dueAt: item.dueAt,
          paidAt: item.paidAt,
          ageing: item.status === "Paid" ? "collected" : bucket(overdueDays),
        };
      });
    });

  const cashCollectedMyr = rows.filter((row) => row.status === "Paid").reduce((sum, row) => sum + row.amountMyr, 0);
  const ageing = { current: 0, "1-30": 0, "31-60": 0, "61-90": 0, "90+": 0, collected: 0 } as Record<string, number>;
  for (const row of rows) ageing[row.ageing] = (ageing[row.ageing] ?? 0) + row.amountMyr;
  return { rows, cashCollectedMyr, ageing, retentionPct };
}

export async function resetFinanceApprovals() {
  await sql("delete from finance_approvals");
  await ensureFinanceSettings();
  await sql("update finance_settings set discount_floor_pct = 5, retention_pct = 5, updated_at = now() where id = 'main'");
}
