import { NextResponse } from "next/server";
import { getQueue, toAdminState, toPublicState } from "../../../../lib/store";

type RouteContext = { params: Promise<{ code: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  const { code } = await params;
  const queue = await getQueue(code);
  if (!queue) {
    return NextResponse.json({ error: "Queue not found." }, { status: 404 });
  }
  const url = new URL(request.url);
  const key = request.headers.get("x-admin-key");
  if (key !== null) {
    if (key !== queue.adminKey) {
      return NextResponse.json(
        { error: "Invalid admin key." },
        { status: 403 },
      );
    }
    return NextResponse.json(toAdminState(queue));
  }
  const entryId = url.searchParams.get("entry") ?? undefined;
  return NextResponse.json(toPublicState(queue, entryId));
}
