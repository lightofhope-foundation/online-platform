import { redirect } from "next/navigation";

/** Legacy Meta detail URL → neue Pipeline-Kontaktkarte */
export default async function SetterNotionLeadDetailRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/setter/pipeline/${encodeURIComponent(id)}`);
}
