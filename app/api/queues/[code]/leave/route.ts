import { NextResponse } from "next/server";
import { z } from "zod";
import { leaveQueue } from "../../../../../lib/store";

type RouteContext = { params: Promise<{ code: string }> };

const bodySchema = z.object({ entryId: z.string().min(1) });

export async function POST(request: Request, { params }: RouteContext) {
  const { code } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Entry not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
