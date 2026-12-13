export const dynamic = "force-dynamic";

import { Suspense } from "react";
import { AdminView } from "./AdminView";

export default async function AdminPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return (
    <Suspense>
      <AdminView code={code.toUpperCase()} />
    </Suspense>
  );
}
