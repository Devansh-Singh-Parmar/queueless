import { NextResponse } from "next/server";
import { z } from "zod";
import { giveMoreTime, toAdminState } from "../../../../../lib/store";

type RouteContext = { params: Promise<{ code: string }> };

const bodySchema = z.object({ key: z.string().min(1) });

export async function POST(request: Request, { params }: RouteContext) {
  const { code } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Admin key required." }, { status: 400 });
  }
  const result = await giveMoreTime(code, parsed.data.key);
  if (result === "not-found") {
    return NextResponse.json({ error: "Queue not found." }, { status: 404 });
  }
  if (result === "forbidden") {
    return NextResponse.json({ error: "Invalid admin key." }, { status: 403 });
  }
  return NextResponse.json(toAdminState(result));
}
