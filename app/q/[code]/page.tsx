import { CustomerView } from "./CustomerView";

export const dynamic = "force-dynamic";

export default async function QueuePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <CustomerView code={code.toUpperCase()} />;
}
