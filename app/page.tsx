import { redirect } from "next/navigation";
import { auth, signIn } from "@/lib/auth";
import ScanSweep from "@/components/ScanSweep";

export default async function LandingPage() {
  const session = await auth();
  if (session) redirect("/dashboard");

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
      <div className="mb-3 font-mono text-xs uppercase tracking-[0.25em] text-scan">
        Software MRI
      </div>
      <h1 className="max-w-3xl font-display text-4xl font-semibold leading-[1.1] text-ink sm:text-5xl">
        See what your codebase can&apos;t tell you.
      </h1>
      <p className="mt-5 max-w-xl text-base leading-relaxed text-mute">
        EVOLVE scans a repository, diagnoses technical debt the way an MRI
        diagnoses a body, then plans and generates a real patch with
        GPT-5.3-Codex — before/after metrics included.
      </p>

      <div className="mt-10 max-w-2xl">
        <ScanSweep />
      </div>

      <div className="mt-10 flex items-center gap-4">
        <form
          action={async () => {
            "use server";
            await signIn("github", { redirectTo: "/dashboard" });
          }}
        >
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-scan px-5 py-3 font-medium text-void transition hover:brightness-110"
          >
            <GithubMark />
            Sign in with GitHub
          </button>
        </form>
        <span className="font-mono text-xs text-mute">
          Read-only access to run the scan · no writes in this build
        </span>
      </div>
    </main>
  );
}

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}
