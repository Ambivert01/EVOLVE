import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import AnalysisView from "@/components/AnalysisView";

export default async function AnalyzePage({
  params,
}: {
  params: Promise<{ owner: string; repo: string }>;
}) {
  const session = await auth();
  if (!session?.accessToken) redirect("/");

  const { owner, repo } = await params;
  return <AnalysisView owner={owner} repo={repo} />;
}
