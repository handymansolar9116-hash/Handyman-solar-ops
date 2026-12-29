import { resetConversionEvents } from "./capi";
import { resetDelivery } from "./delivery";
import { resetDocQueue } from "./doc-gatekeeper";
import { resetFinanceApprovals } from "./finance";
import { resetPhase1Runtime } from "./phase1-runtime";
import { resetWhatsApp, seedWhatsApp } from "./whatsapp";
import { seedCadence } from "./sla";
import { sql } from "./db";

export async function resetPhase1() {
  await resetWhatsApp();
  await resetDocQueue();
  await resetConversionEvents();
  await resetFinanceApprovals();
  await resetDelivery();
  await resetPhase1Runtime();
  await sql("delete from sla_cadence");
  await seedWhatsApp();
  await seedCadence();
}
