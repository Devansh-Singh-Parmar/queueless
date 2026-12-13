import { NextResponse } from "next/server";
import { z } from "zod";
import { joinQueue } from "../../../../../lib/store";

type RouteContext = { params: Promise<{ code: string }> };

const bodySchema = z.object({
  name: z.string().trim().min(1).max(40),
  partySize: z.number().int().min(1).max(20).default(1),
});

export async function POST(request: Request, { params }: RouteContext) {
  const { code } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "A name is required to join." },
      { status: 400 },
    );
  }
  const entry = await joinQueue(code, parsed.data.name, parsed.data.partySize);
  if (!entry) {
    return NextResponse.json({ error: "Queue not found." }, { status: 404 });
  }
  return NextResponse.json(
    { entryId: entry.id, name: entry.name },
    { status: 201 },
  );
}
