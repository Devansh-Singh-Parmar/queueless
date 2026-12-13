import { NextResponse } from "next/server";
import { z } from "zod";
import { signIn } from "../../../../../lib/store";

type RouteContext = { params: Promise<{ code: string }> };

const bodySchema = z.object({ pass: z.string().min(1).max(100) });

export async function POST(request: Request, { params }: RouteContext) {
  const { code } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Admin pass required." },
      { status: 400 },
    );
  }
  await new Promise((r) => setTimeout(r, 400));
  const result = await signIn(code, parsed.data.pass);
  if (result === "not-found") {
    return NextResponse.json({ error: "Queue not found." }, { status: 404 });
  }
  if (result === null) {
    return NextResponse.json({ error: "Wrong admin pass." }, { status: 403 });
  }
  return NextResponse.json({ key: result });
}
