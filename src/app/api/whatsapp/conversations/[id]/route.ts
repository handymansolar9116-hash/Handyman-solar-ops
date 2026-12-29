import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { requireWhatsAppAccess } from "@/lib/rbac";
import { getConversation, sendConversationMessage } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireWhatsAppAccess(request);
  if (access instanceof Response) return access;
  const { id } = await context.params;
  const bundle = await getConversation(id);
  if (!bundle.conversation) return jsonError("Conversation not found", 404);
  if (!access.canViewManagementOps && bundle.conversation.sales_rep_id !== access.salesRepId) {
    return jsonError("Forbidden", 403);
  }
  return jsonOk(bundle);
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireWhatsAppAccess(request);
  if (access instanceof Response) return access;
  try {
    const { id } = await context.params;
    const bundle = await getConversation(id);
    if (!bundle.conversation) return jsonError("Conversation not found", 404);
    if (!access.canViewManagementOps && bundle.conversation.sales_rep_id !== access.salesRepId) {
      return jsonError("Forbidden", 403);
    }
    const body = await readJson<{ body?: string; templateName?: string; language?: string }>(request);
    const sent = await sendConversationMessage({ conversationId: id, ...body });
    return jsonOk({ ...sent, ...(await getConversation(id)) });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to send WhatsApp message", 400);
  }
}
