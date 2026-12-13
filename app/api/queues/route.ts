import { NextResponse } from "next/server";
import { z } from "zod";
import { createQueue } from "../../../lib/store";

const bodySchema = z.object({
  name: z.string().trim().min(1, "Name required").max(60),
  pass: z.string().min(4, "Pass needs at least 4 characters").max(100),
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "A queue name and an admin pass (4+ char) are required.",
      },
      { status: 400 },
    );
  }
  const queue = await createQueue(parsed.data.name, parsed.data.pass);
  return NextResponse.json(
    { code: queue.code, name: queue.name, key: queue.adminKey },
    { status: 201 },
  );
}
