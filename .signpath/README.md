# SignPath setup

What the [Release workflow](../.github/workflows/release.yml) expects on SignPath, so Windows
releases come out signed. The policy users read is [CODE_SIGNING_POLICY.md](../CODE_SIGNING_POLICY.md).

## On SignPath

1. Turn on multi-factor authentication for your SignPath user (and keep it on for GitHub).
2. Install the SignPath GitHub App for `tahap0l/nobi` and add **GitHub.com** as a trusted build
   system for the organization.
3. Create a project with the slug `nobi` and link the repository `https://github.com/tahap0l/nobi`.
4. Add two artifact configurations, pasting the files from
   [`artifact-configurations/`](artifact-configurations/):
   - slug `app` ← `app.xml` (the app and the relay)
   - slug `installer` ← `installer.xml` (the NSIS installer)
5. Add a signing policy with the slug `release-signing` that uses the SignPath Foundation
   certificate, requires **manual approval** (approver: `tahap0l`), uses the GitHub trusted build
   system, and allows only the `main` branch.
6. Create a CI user (submitter on that policy) and copy its API token.

## On GitHub (repository → Settings → Secrets and variables → Actions)

| Kind | Name | Value |
|---|---|---|
| Variable | `SIGNPATH_ORGANIZATION_ID` | the SignPath organization ID |
| Secret | `SIGNPATH_API_TOKEN` | the CI user's API token |
| Variable (optional) | `SIGNPATH_PROJECT_SLUG` | only if not `nobi` |
| Variable (optional) | `SIGNPATH_POLICY_SLUG` | only if not `release-signing` |
| Secret (macOS, optional) | `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` | the Developer ID Application certificate (base64 .p12), its password and its name |
| Secret (macOS, optional) | `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | the Apple ID, an app-specific password and the team, for notarization |

Without `SIGNPATH_ORGANIZATION_ID` the workflow builds unsigned, exactly as before. Signing runs
only for a run from `main`: from any other branch the workflow hands no signing secret to a step,
passes the Windows files through unsigned and leaves the macOS disk image ad-hoc signed, and the
release notes say "signed" only when the installer's signature checks out.

### Keeping the secrets to `main` (recommended)

That gate lives in the workflow file, which a branch can change. To keep the secrets themselves from
other branches, create an environment named `release-signing` (Settings → Environments) whose
deployment branches are limited to `main`, move `SIGNPATH_API_TOKEN` and the `APPLE_*` secrets into
it, and add `environment: ${{ github.ref == 'refs/heads/main' && 'release-signing' || '' }}` to the
`sign-programs`, `sign-windows` and `sign-macos` jobs only — never to a job that runs npm or cargo.
Dispatch once from a test branch first and check that those jobs still run, unsigned, with no
environment; if they don't, leave the environment out and rely on the workflow's gate.

## Each release

Start the Release workflow as usual. It stops twice and waits (up to an hour each) for you to approve
on SignPath: first the programs, then the installer. Before approving, check that the request shows
the Release workflow, branch `main` and the commit you are releasing. After the first signed release,
update the status note in `CODE_SIGNING_POLICY.md` and on `website/code-signing.html`.
