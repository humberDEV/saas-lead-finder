import { notFound } from "next/navigation";
import { QuoteEditor } from "@/components/quotes/QuoteEditor";
import { UUID_RE } from "@/lib/quotes/model";

export default function QuoteEditorPage({ params }: { params: { id: string } }) {
  if (!UUID_RE.test(params.id)) notFound();
  return <QuoteEditor key={params.id} id={params.id} />;
}
