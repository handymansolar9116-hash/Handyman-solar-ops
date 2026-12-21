import { POST as intakePost } from "../leads/intake/route";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return intakePost(request);
}
