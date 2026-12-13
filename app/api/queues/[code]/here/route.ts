import { NextResponse } from "next/server";
import { z } from "zod";
import { setHere } from "../../../../../lib/store";

type RouteContext = { params: Promise<{ code: string }> };

const bodySchema = z.object({ entryId: z.string().min(1), here: z.boolean() });

export async function POST(request: Request, { params }: RouteContext) {
  const { code } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "entryId and here required." },
      { status: 400 },
    );
  }
  const ok = await setHere(code, parsed.data.entryId, parsed.data.here);
  if (!ok) {
    return NextResponse.json({ error: "Entry not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
