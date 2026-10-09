import { requireIdentity } from "@/lib/auth/authorization";
import { createBusiness, listBusinesses } from "@/lib/data/businesses";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";

export async function GET() {
  return apiResult(async () => listBusinesses(await requireIdentity(true)));
}
export async function POST(request: Request) {
  return apiResult(async () => {
    requireSameOrigin(request);
    const identity = await requireIdentity(true);
    const id = await createBusiness(identity, await readJson(request));
    return { id };
  }, 201);
}
