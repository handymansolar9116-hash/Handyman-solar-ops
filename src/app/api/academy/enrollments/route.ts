import { requireViewer } from "@/lib/viewer";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { addEnrollment } from "@/lib/operations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = await readJson<{
      cohortId: string;
      participantName: string;
      phone: string;
      company: string;
      paid: boolean;
    }>(request);
    if (!body.cohortId || !body.participantName) {
      return jsonError("Cohort and participant name are required.");
    }
    const enrollment = await addEnrollment(body);
    return jsonOk({ enrollment }, 201);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to enroll", 400);
  }
}
