import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listUserRepos } from "@/lib/github";

export async function GET() {
  const session = await auth();
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const repos = await listUserRepos(session.accessToken);
    return NextResponse.json({ repos });
  } catch (err) {
    console.error("[/api/repos] GitHub call failed:", err);
    return NextResponse.json(
      { error: "Could not reach GitHub. Check your connection and try again." },
      { status: 502 }
    );
  }
}
