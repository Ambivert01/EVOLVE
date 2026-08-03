import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import { listUserRepos } from "@/lib/github";
import type { RepoSummary } from "@/lib/types";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.accessToken) redirect("/");

  let repos: RepoSummary[] = [];
  let loadError: string | null = null;
  try {
    repos = await listUserRepos(session.accessToken);
  } catch {
    loadError = "Couldn't reach GitHub just now — try refreshing.";
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <header className="mb-10 flex items-center justify-between">
        <div>
          <div className="font-mono text-xs uppercase tracking-[0.25em] text-scan">Step 1</div>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink">
            Choose a repository to scan
          </h1>
        </div>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}
        >
          <button type="submit" className="font-mono text-xs text-mute hover:text-ink">
            Sign out
          </button>
        </form>
      </header>

      {loadError && (
        <div className="mb-6 rounded-lg border border-critical/30 bg-critical/10 px-4 py-3 text-sm text-critical">
          {loadError}
        </div>
      )}

      {repos.length === 0 && !loadError && (
        <p className="text-mute">No repositories found on this GitHub account.</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {repos.map((r) => (
          <Link
            key={r.fullName}
            href={`/analyze/${r.owner}/${r.name}`}
            className="group rounded-xl border border-line bg-panel p-5 transition hover:border-scan/50 hover:bg-panel-2"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-lg font-medium text-ink group-hover:text-scan">
                {r.name}
              </h2>
              {r.private && (
                <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-mute">
                  PRIVATE
                </span>
              )}
            </div>
            <p className="mt-2 line-clamp-2 text-sm text-mute">
              {r.description || "No description."}
            </p>
            <div className="mt-4 flex items-center gap-4 font-mono text-xs text-mute">
              {r.language && <span>{r.language}</span>}
              <span>★ {r.stars}</span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
