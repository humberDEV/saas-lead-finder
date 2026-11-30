import { notFound } from "next/navigation";
import { QuoteEditor } from "@/components/quotes/QuoteEditor";
import { UUID_RE } from "@/lib/quotes/model";

export default async function QuoteEditorPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!UUID_RE.test(params.id)) notFound();
  return <QuoteEditor key={params.id} id={params.id} />;
}
