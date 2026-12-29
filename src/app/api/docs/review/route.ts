import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { listDocQueue, reviewDocument, type DocType } from "@/lib/doc-gatekeeper";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  return jsonOk({ items: await listDocQueue() });
}

export async function POST(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  try {
    const body = await readJson<{
      id?: string;
      docType?: DocType;
      accountType?: string;
      monthlyKwh?: number;
      billAmountMyr?: number;
      state?: string;
    }>(request);
    if (!body.id || !body.docType) return jsonError("id and docType are required");
    return jsonOk({ items: await reviewDocument(body.id, body as { docType: DocType }) });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to review document", 400);
  }
}
