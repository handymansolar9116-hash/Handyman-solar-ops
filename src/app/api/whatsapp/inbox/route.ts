import { jsonError, jsonOk } from "@/lib/http";
import { requireWhatsAppAccess } from "@/lib/rbac";
import { listConversations, listTemplates } from "@/lib/whatsapp";
import { listDocQueue } from "@/lib/doc-gatekeeper";
import { externalCallCount, whatsappLiveConfigured } from "@/lib/phase1-runtime";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireWhatsAppAccess(request);
  if (access instanceof Response) return access;
  try {
    const conversations = await listConversations({
      management: access.canViewManagementOps,
      salesRepId: access.salesRepId,
    });
    return jsonOk({
      mode: whatsappLiveConfigured() ? "live" : "sandbox",
      conversations,
      templates: await listTemplates(),
      documents: access.canViewManagementOps ? await listDocQueue() : [],
      externalCalls: await externalCallCount(),
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load WhatsApp inbox", 500);
  }
}
