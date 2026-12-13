import { NextResponse } from "next/server";
import { z } from "zod";
import { reportWait } from "../../../../../lib/store";

type RouteContext = { params: Promise<{ code: string }> };

const bodySchema = z.object({
  entryId: z.string().min(1),
  waitMins: z.number().min(0).max(600),
});

export async function POST(request: Request, { params }: RouteContext) {
  const { code } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "entryId and waitMins required" },
      { status: 400 },
    );
  }
  const ok = await reportWait(code, parsed.data.entryId, parsed.data.waitMins);
  if (!ok) {
    return NextResponse.json({ error: "Entry not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
