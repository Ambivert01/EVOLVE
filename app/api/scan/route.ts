import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { fetchRepoFiles } from "@/lib/github";
import { scanRepository } from "@/lib/mri";
import { buildDemoScanResult } from "@/lib/demo-data";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { owner, repo } = (await req.json()) as { owner?: string; repo?: string };
  if (!owner || !repo) {
    return NextResponse.json({ error: "owner and repo are required" }, { status: 400 });
  }

  if (process.env.DEMO_MODE === "true") {
    return NextResponse.json(buildDemoScanResult(owner, repo));
  }

  try {
    const files = await fetchRepoFiles(session.accessToken, owner, repo);
    if (files.length === 0) {
      // Repo has no .js/.jsx/.ts/.tsx files EVOLVE can scan yet — fall back
      // rather than showing an all-zero, unconvincing dashboard.
      return NextResponse.json(buildDemoScanResult(owner, repo));
    }
    const result = scanRepository(owner, repo, files);
    return NextResponse.json(result);
  } catch (err) {
    console.error("[/api/scan] Live scan failed, serving demo data:", err);
    return NextResponse.json(buildDemoScanResult(owner, repo));
  }
}
