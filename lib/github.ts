// lib/github.ts
//
// Thin wrapper around @octokit/rest. Two things worth calling out:
//
// 1. We use the Git Trees API (one recursive call) instead of walking
//    /contents recursively (spec's original plan) — it's a single
//    request instead of one-per-directory, which matters a lot given
//    Vercel's function time limit and GitHub's rate limits.
// 2. We cap file count/size. Scanning "one repo, fully, arbitrarily" is
//    a real hackathon failure mode — a repo with 5,000 files will blow
//    your time budget and possibly your GitHub rate limit mid-demo.
//    Capping is a feature, not a shortcut: bias hard toward your known
//    demo repo, and gracefully sample larger ones.

import { Octokit } from "@octokit/rest";
import type { RepoFile, RepoSummary } from "./types";
import { isScannableFile } from "./mri";

const MAX_FILES = 40;
const MAX_FILE_BYTES = 60_000;

export function getOctokit(accessToken: string) {
  return new Octokit({ auth: accessToken });
}

export async function listUserRepos(accessToken: string): Promise<RepoSummary[]> {
  const octokit = getOctokit(accessToken);
  const { data } = await octokit.rest.repos.listForAuthenticatedUser({
    sort: "updated",
    per_page: 30,
  });

  return data.map((r) => ({
    owner: r.owner?.login ?? "",
    name: r.name,
    fullName: r.full_name,
    description: r.description,
    stars: r.stargazers_count ?? 0,
    language: r.language,
    updatedAt: r.updated_at ?? "",
    private: r.private,
  }));
}

/** Fetch scannable source files for a repo in as few API calls as possible. */
export async function fetchRepoFiles(
  accessToken: string,
  owner: string,
  repo: string
): Promise<RepoFile[]> {
  const octokit = getOctokit(accessToken);

  const { data: repoData } = await octokit.rest.repos.get({ owner, repo });
  const branch = repoData.default_branch;

  const { data: refData } = await octokit.rest.git.getRef({
    owner,
    repo,
    ref: `heads/${branch}`,
  });

  const { data: tree } = await octokit.rest.git.getTree({
    owner,
    repo,
    tree_sha: refData.object.sha,
    recursive: "1",
  });

  const candidates = (tree.tree || [])
    .filter(
      (item) =>
        item.type === "blob" &&
        typeof item.path === "string" &&
        isScannableFile(item.path) &&
        (item.size ?? 0) > 0 &&
        (item.size ?? 0) < MAX_FILE_BYTES
    )
    .slice(0, MAX_FILES);

  const files = await Promise.all(
    candidates.map(async (item) => {
      try {
        const { data: blob } = await octokit.rest.git.getBlob({
          owner,
          repo,
          file_sha: item.sha!,
        });
        const content =
          blob.encoding === "base64"
            ? Buffer.from(blob.content, "base64").toString("utf-8")
            : blob.content;
        return { path: item.path!, content };
      } catch {
        return null;
      }
    })
  );

  // package.json is used for dependency counting even if it wasn't in the
  // scannable-extension list above — fetch it explicitly if present.
  const hasPkg = files.some((f) => f?.path === "package.json");
  if (!hasPkg) {
    const pkgEntry = (tree.tree || []).find((i) => i.path === "package.json");
    if (pkgEntry?.sha) {
      try {
        const { data: blob } = await octokit.rest.git.getBlob({
          owner,
          repo,
          file_sha: pkgEntry.sha,
        });
        const content =
          blob.encoding === "base64"
            ? Buffer.from(blob.content, "base64").toString("utf-8")
            : blob.content;
        files.push({ path: "package.json", content });
      } catch {
        // non-fatal — dependency count just falls back to 0
      }
    }
  }

  return files.filter((f): f is RepoFile => f !== null);
}
