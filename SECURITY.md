# Security Policy

## Scope

This covers the `m3l-prompt-optimizer` mod: the hooks in `hooks/`, the system
prompt, and how the mod stores and uses your Anthropic API key. The key goes
only to `api.anthropic.com`. It is never logged, put in the environment or
shown to a Bash command. See "Privacy and keys" in the [README](README.md) and
the [assurance case](docs/assurance-case.md).

## Supported versions

| Version | Supported |
| ------- | --------- |
| Latest release | Yes |
| Latest commit on `main` | Yes, until it is released |
| Anything else | No |

This is a small project with one main author. Only the latest release gets a fix.

### Scope and duration of support

Support covers the latest release of the mod and the commit on `main` that will
become the next one. The marketplace catalog pins each release by tag and
commit, so users move to a new release only when the pin moves.

A release is supported until the next release is published. From then on it
receives no fixes, security fixes included, and the remedy is to update. There is
no fixed calendar duration and no long-term-support line.

## Reporting a vulnerability

Use GitHub's [private vulnerability reporting](https://github.com/monte3l/m3l-prompt-optimizer/security/advisories/new)
for this repository.

> [!IMPORTANT]
> Do not open a public issue for a suspected vulnerability.

Include the affected version, the steps to reproduce and the impact you
think it has. If you think a log line, a toast or a crash report can leak a
prompt or the key, name the exact line.

You should get an acknowledgment within 7 days. There is no fixed disclosure
timeline beyond that, but you will hear back before a fix ships.

## Response process

1. **Acknowledge** the report within 7 days.
2. **Triage.** Confirm the reproduction and assess severity and scope.
3. **Fix privately** on a branch, through the security advisory. A confirmed
   vulnerability of medium or higher severity gets a fix within 60 days of
   confirmation.
4. **Request a CVE** through the advisory when the issue warrants one.
5. **Release** the fix, then **publish the advisory**, crediting the reporter
   unless they ask not to be.

## Credit

A reporter of a vulnerability that is fixed and disclosed is credited in the
GitHub security advisory and in the release notes, unless they ask to stay
anonymous. There is no bug bounty.

## What you can and cannot expect

**What the mod guarantees.** It sends a prompt to the Anthropic API only when
you typed it, it passed the gate and you provided a key. It sends the key only to
`api.anthropic.com`. It writes no prompt text and no key to a log. If anything
goes wrong, your original prompt is sent. It runs no shell command, makes no
other network call and has no runtime dependencies. Releases carry a Sigstore
attestation you can verify (see "Verifying releases").

**What it does not guarantee.** The guard checks structure, not meaning, so a
rewrite can still misread a prompt. The README's "Known limits" gives the measured
rates, and `\raw ` sends one prompt as typed. The mod also trusts the Claude Code
engine that loads it. This policy covers defects in the mod, not the engine.

## Dependency and code-scanning findings

This is the policy for two kinds of automated finding: software composition
analysis (SCA), meaning known vulnerabilities and licenses in dependencies, and
static analysis (SAST), meaning CodeQL. It describes what is enforced today.

The mod ships no dependencies, so SCA covers the tools CI installs from
`tools/ci/`, `tools/test/` and `tools/sign-in/`, and the
GitHub Actions the workflows use.

### What runs

| Check | When | On a finding |
| ----- | ---- | ------------ |
| Dependency Review (`dependency-review.yml`) | Every pull request | Fails the pull request if it adds or updates a dependency with a high or critical known vulnerability, or with a license outside the allow-list in that file |
| CodeQL default setup, required by a code-scanning rule on `main` | Every pull request and push to `main`, and weekly | The rule blocks a merge on a new alert of error severity or of critical or high security severity. GitHub [does not apply it](https://docs.github.com/en/code-security/concepts/code-scanning/merge-protection) to a merge queue group, or to a Dependabot pull request that default setup analyzes, so an alert there does not stop the merge |
| GitHub secret scanning with push protection | Every push | Blocks a push that holds a secret it recognizes |
| Secret scan (`secret-scan.yml`), run by Betterleaks, a required check on `main` | Every pull request and push to `main`, and weekly in full | Fails the check when a secret is found |
| actionlint and zizmor (`workflow-lint.yml`) | Every change to a workflow | Fails its own check on a workflow error or an unsafe pattern. The `main` ruleset does not require that check |
| Dependabot (`dependabot.yml`) | Weekly | Opens update pull requests for the Actions pins and the three tool folders, with a cooldown before a version is proposed |
| Scorecard (`scorecard.yml`) | Weekly and on every push to `main` | Surfaces findings as code-scanning alerts. It is not a required check |

### Remediation thresholds

| Finding | Threshold |
| ------- | --------- |
| A critical or high SCA vulnerability | A pull request that introduces one does not merge. One published against a pinned tool or action is fixed (update, replace or remove) within 60 days, and the maintainer does not merge a release pull request while one is open |
| A medium SCA vulnerability | Fixed within 60 days through a dependency update |
| A low SCA vulnerability | Fixed in the normal course of dependency updates, with no deadline |
| A license outside the allow-list | A pull request that adds one does not merge, unless the license is added to the allow-list in the same pull request with the reason in its description |
| A SAST (CodeQL) alert | A new alert of error severity or of critical or high security severity blocks the pull request, except a Dependabot one (see "What runs"). One found in merged code with a medium or higher security severity is fixed within 60 days of triage. A dismissed alert records its reason in GitHub |

### Process

1. **Identify.** The checks above, Dependabot and GitHub security advisories.
2. **Prioritize.** Severity first, then whether the code ships. A finding in a CI
   tool affects contributors and CI, not people who install the mod. A finding in
   `hooks/` is a vulnerability in this project and follows "Response process".
3. **Remediate.** Update, replace or remove the dependency or action.
4. **Accept, only when nothing else works.** The reasoning is recorded in the pull
   request and, for a Scorecard finding, in the table below.

### Vulnerabilities that do not affect the project

When an advisory is published against something this project uses but does not
affect it, and no patched version exists, the project records that in an
[OpenVEX](https://openvex.dev) document at `docs/m3l-prompt-optimizer.openvex.json`,
with the status `not_affected` and a justification, in the same pull request that
accepts the finding. The document covers the released versions and gets a new
version added after each release. No advisory has needed one so far, so the file
does not exist yet.

## Secrets and credentials

This is the policy for the secrets the project uses: how they are stored, who can
reach them and when they are replaced. The first rule is to hold none where a
credential can be avoided.

### What the project does not store

- **No Anthropic key.** Only the manual `eval.yml` calls the Claude API, and it
  signs in without a key (see "How the live eval signs in"). No workflow that
  runs on a push, a pull request or a schedule can do the same.
- **No registry token.** Nothing is published to a package registry.
- **No signing key for releases.** Attestations use Sigstore keyless signing, tied
  to the workflow run.
- **No personal access token.** Where a job needs more than `GITHUB_TOKEN`, it
  mints a short-lived GitHub App token.

### Inventory

Read from the workflows on 2026-10-23; the `ANTHROPIC_API_KEY` row removed on 2026-12-23, and the release App rows read again on 2026-12-17. The `GITHUB_TOKEN` row was read again on 2026-12-31, and the `DEPENDABOT_APP_*` and `SLACK_ALERTS_WEBHOOK_URL` rows were added on 2026-12-30, from the workflows and `blueprint/` in `monte3l/.github`. The `GITLEAKS_LICENSE` row was checked again on 2026-12-31:

| Secret | Scope | Reaches | Expiry |
| ------ | ----- | ------- | ------ |
| `RELEASE_APP_CLIENT_ID`, `RELEASE_APP_PRIVATE_KEY` | The `release` environment, restricted to `main`, read by the jobs of the two shared release workflows, which run in that environment | Client ID and private key of the `monte3l-release` GitHub App, used to open the release pull request, tag the released commit, create the draft release, publish it and dispatch `release-published` to `m3l-plugins`. Each job mints its own token, which lasts an hour. The prepare token is limited to this repository with `contents: write`, `pull-requests: write` and `workflows: write`. The publish token is limited to this repository with `contents: write` and `workflows: write`, and is made just before the publish step. The dispatch token is limited to `m3l-plugins` with `contents: write`. `workflows: write` is needed because GitHub refuses to create or publish a release without it when a workflow file changed on `main` after the released commit, and `GITHUB_TOKEN` cannot have it. The App is installed in every organization repository | The private key has no expiry date in GitHub and is rotated by hand every year (last 2026-12-01, next 2027-12-01) |
| `GITLEAKS_LICENSE` | Organization secret, still shared with this repository. No workflow here reads it since Betterleaks became the only scanner (tracker: M3L-285) | Nothing here. It is a free license for a scanner this repository no longer runs, and it exists until the organization deletes it | Not renewed |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | The `docs-cloudflare` environment. No workflow reads them since this repository stopped publishing a docs site (tracker: M3L-298) | Nothing here. They are deleted with the environment | None while unread |
| `JANITOR_APP_CLIENT_ID`, `JANITOR_APP_PRIVATE_KEY` | The `env-janitor` environment, restricted to `main`, named only in `environments.yml` | Client ID and private key of the `monte3l-env-janitor` GitHub App, used by the weekly environment cleanup. The token it mints is limited to this repository: `administration: write`, `deployments: write`, `environments: read`, never repository secrets | The private key has no expiry date in GitHub and is rotated by hand every year (last 2026-12-01, next 2027-12-01) |
| `DEPENDABOT_APP_CLIENT_ID`, `DEPENDABOT_APP_PRIVATE_KEY` | Organization Dependabot secrets, with access for all repositories. GitHub gives a Dependabot secret only to a run that Dependabot starts. Named only in `dependabot-automerge.yml`, which passes them to the shared `dependabot-merge.yml` in `monte3l/.github` | Client ID and private key of the organization's Dependabot auto-merge GitHub App, used to approve a patch or minor Dependabot update and turn on auto-merge. The token it mints is limited to this repository: `contents: write`, `pull-requests: write`, `workflows: write` | The private key has no expiry date in GitHub and is rotated by hand every year |
| `SLACK_ALERTS_WEBHOOK_URL` | The `slack-alerts` environment, restricted to `main`, named only in `failure-notice.yml` | An incoming webhook of a Slack channel, used to post one line when a workflow run on `main` fails or times out. It posts to that channel and reads nothing | None |
| `GITHUB_TOKEN` | Created for each run | Every workflow | Every workflow sets `permissions:` at the top, read-only or empty, a job that needs a write scope names it, and the repository default is read-only. In `release.yml` the `assets` job holds `contents: write` to attach the assets to the draft, and `id-token: write` and `attestations: write` to attest them. The publish job holds `contents: write` to find the draft, and publishes with the release App's token instead. The labeler job holds `pull-requests: write` to add labels, the Scorecard job `security-events: write` and `id-token: write` to publish its results, the manual live eval `id-token: write` to sign in, and the release queue job `actions: write` to cancel an older Release run that still waits |

> [!NOTE]
> Accepted risk: the `plugin` lane of `verify.yml` installs
> `@anthropic-ai/claude-code` from `tools/ci/` **with** its install script, because the script fetches
> the native binary. `tools/ci/package.json` pins the exact version, the
> lockfile pins the package by integrity hash, Dependabot proposes bumps after a
> one-day cooldown, and the job holds read-only permissions and no repository
> secrets. The metadata check gets the read-only `GITHUB_TOKEN` after `npm ci`.
> The `quality` and Node LTS lanes install their tools with `--ignore-scripts`.
> Revisit this when Anthropic changes how the package installs.

`secret-scan.yml` downloads the Betterleaks release archive and checks it against
a SHA-256 written in the workflow before it unpacks it. The job holds read-only
permissions and no secrets. Dependabot does not read that pin, so it is moved by
hand, version and digest together.

### How the live eval signs in

`eval.yml` uses
[Workload Identity Federation](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation).
GitHub gives the job an identity token that lasts about five minutes and can be
exchanged once, and the Claude API trades it for an access token that lasts about
ten. The run gets a new pair each time it renews, and keeps both in memory only.

| Part | What it is |
| ---- | ---------- |
| `ANTHROPIC_FEDERATION_RULE_ID`, `ANTHROPIC_ORGANIZATION_ID`, `ANTHROPIC_SERVICE_ACCOUNT_ID`, `ANTHROPIC_WORKSPACE_ID` | Variables of the `eval-live` environment, which is restricted to `main`. They are IDs and not secrets |
| The federation rule in the Claude Console | What protects the account. It accepts only this repository, the `eval-live` environment and `eval.yml` on `main`, and gives access to one workspace with its own spend limit |
| `id-token: write` | The only permission in `eval.yml` beyond `contents: read`. It lets the job prove its own identity and write nothing |
| `@anthropic-ai/sdk` in `tools/sign-in/` | Does the exchange and the renewal. It is pinned to an exact version and by integrity hash, and installed with `--ignore-scripts` and without the two variables that can request an identity token |

The SDK runs in the process that holds the access token, so a malicious release of
it could use that workspace until the token expires, about ten minutes after the job
ends at most. The exact pin, Dependabot's seven-day cooldown and the workspace's
spend limit bound that risk. A patch or minor update merges by itself once the
checks pass; a major one waits for a person. Run by hand, the eval still takes a key from the environment (README,
"Evaluation").

### Storing

- A secret lives only in GitHub's Actions or Dependabot secrets, at the narrowest
  scope that works: an environment secret restricted to `main` for a credential
  only a job on `main` uses, and an organization Actions secret limited to selected
  repositories only when several need it. The Dependabot App keys are organization
  Dependabot secrets, because a run that Dependabot starts reads no Actions or
  environment secret. A secret never goes in a file, a repository variable or a log.
- Secret scanning and push protection are on, and Betterleaks scans every pull
  request and push to `main`, and weekly in full (`secret-scan.yml`,
  `.betterleaks.toml`). It needs no secret. `.claude/hooks/guard-secret-writes.mjs`
  also blocks writing a secret to disk from a Claude Code session.

### Accessing

- Only the two organization owners, `enri3l` and `giulmonte`, can create, replace
  or delete a secret. GitHub never shows a stored value back. The organization
  requires two-factor authentication, by authenticator app or hardware key (see
  [`CONTRIBUTING.md`](CONTRIBUTING.md#account-security)).
- Environment secrets reach only jobs running on `main`. An organization Actions
  secret reaches every workflow of the repositories it is shared with. The only one
  shared with this repository is `GITLEAKS_LICENSE`: no workflow here names it, but
  any could read it, on any branch, until it is deleted. Write access is therefore
  access to it (see [`GOVERNANCE.md`](GOVERNANCE.md#granting-access)).
- One pull request workflow names a repository or organization secret:
  `dependabot-automerge.yml` the Dependabot App keys, which only a run that
  Dependabot starts can read and which it uses without checking out code. The other
  pull request workflows hold no secrets. Their `GITHUB_TOKEN` is read-only, except
  in the labeler job, which holds `pull-requests: write` and never checks out pull
  request code.
- No workflow uses `pull_request_target`. `failure-notice.yml` is the one
  `workflow_run`: it has no checkout and no action, passes event data to its
  script only through `env`, and skips a run from a fork.

### Rotating

1. **At once** when a secret is exposed or suspected to be, or when someone with
   access to it leaves or loses a device that held a key.
2. **A credential that can expire is issued with an expiry of at most one year.**
3. **A credential that cannot expire is replaced at least once a year.** That
   includes the three GitHub App private keys: generate a new key in the App's
   settings, update the secret, delete the old key, then run the workflow that uses
   it to prove the new one works. The janitor and release secrets and the Slack
   webhook live in environments: `bin/env-secrets.sh set NAME` in `monte3l/.github` writes
   one to every repository's environment. An owner stores the Dependabot App's key
   in the organization's Dependabot secrets, which that script does not write. No
   one can start that workflow by hand, so the next Dependabot pull request proves
   the new key, and the old one is deleted after that.
4. **`GITLEAKS_LICENSE`** is due to be deleted, not renewed, because no workflow here
   uses it.
5. A rotation is recorded in the pull request or issue that makes it, never with
   the value.

### If one is exposed

Revoke it at the source first, then replace it, update the GitHub secret and
re-run the workflow that uses it. Review the runs since the exposure. If it could
have affected a release, handle it as a vulnerability report under "Response
process".

The live eval has no secret to replace. To cut its access, archive the federation
rule or the service account in the Claude Console.

## If your key is exposed

Revoke it in the Anthropic Console first, then report it. The README's key
setup uses a dedicated workspace with a spend limit and a 30-day key, so the
damage from a leaked key is capped.

## Verifying releases

Each release is built from its tagged commit by `release.yml` and carries three assets:

| Asset | What it is |
| ----- | ---------- |
| `m3l-prompt-optimizer-<version>.tar.gz` | The tracked files of the tagged commit, made with `git archive` |
| `m3l-prompt-optimizer-<version>.tar.gz.sigstore.json` | The Sigstore bundle for the build-provenance attestation of the archive |
| `m3l-prompt-optimizer-<version>.tar.gz.cdx.json` | A CycloneDX 1.6 SBOM listing the mod and the vendored design system |

Releases are immutable, so the tag and the assets cannot change once published.
With the GitHub CLI, from the folder holding the downloaded assets:

```bash
# Verify the build provenance against the bundle shipped with the release
gh attestation verify m3l-prompt-optimizer-<version>.tar.gz \
  --bundle m3l-prompt-optimizer-<version>.tar.gz.sigstore.json \
  -R monte3l/m3l-prompt-optimizer

# Verify the same archive against GitHub's attestation store
gh attestation verify m3l-prompt-optimizer-<version>.tar.gz -R monte3l/m3l-prompt-optimizer

# Verify the SBOM attestation for the same archive
gh attestation verify m3l-prompt-optimizer-<version>.tar.gz -R monte3l/m3l-prompt-optimizer \
  --predicate-type https://cyclonedx.org/bom
```

A passing check shows the archive was produced by this repository's `release.yml`.
The commit in the provenance is the one the workflow ran on. It is newer than the
tagged commit when `main` moved on before the build, but the archive still holds
the tagged commit. To check the contents against the tag yourself, run
`git archive --format=tar --prefix=m3l-prompt-optimizer-<version>/ <tag>` in a
clone and compare it with the extracted archive.

## Dynamic analysis

The mod parses untrusted text: prompts you type, and replies from the API. The
project exercises that code dynamically with property tests (fast-check) in
`fuzz/`. They run on every push and pull request in the `quality` lane of
`verify.yml`, and generate arbitrary prompts, replies, status codes and failing
hosts. They check that the handler always returns the original text or a rewrite
the guard accepts, that no log line holds the prompt or the key, and that no
input makes the gate, parser, guard or client throw. `scripts/node-tests.mjs`
runs the unit suite under Node's own assertions with a coverage bar. A
regression found this way, a negative `Retry-After` giving a negative wait, is
fixed and has its own test.

## Accepted OpenSSF Scorecard findings

Background, not policy: this explains the Scorecard results for anyone who
looks them up. `scorecard.yml` runs weekly and surfaces its findings as Code
Scanning alerts. The ones below are dismissed as deliberate or time-based, not
defects. Do not "fix" the first one into a standing bypass.

| Check | Why it stays |
| --- | --- |
| Branch-Protection (8) | The next tier asks for two approvals and a code-owner review. The organization has two members, so a pull request has one reviewer who is not its author, and requiring two would block every merge unless a standing bypass existed. The `main` ruleset has an empty bypass list on purpose. Code-owner review is off because the Dependabot auto-merge App cannot be a code owner, and its approval must count for a patch or minor update. The ruleset does require one approval, approval of the last push, stale-review dismissal, resolved review threads, the required checks, no new CodeQL alert of error severity or of high or critical security severity, and signed commits, and it blocks force-pushes and deletion. A branch need not be up to date itself: a merge queue tests each pull request on top of `main`, which Scorecard counts as the same protection |
| Maintained (0) | Scorecard scores any repository under 90 days old as 0. This one was created on 2026-10-10, so it resolves itself on 2027-01-08 |
| Packaging (not scored) | The mod is never published to a package registry. It ships only through the `monte3l/m3l-plugins` plugin catalog, so there is no packaging workflow to detect and none is planned |

Contributors is not in the table because it raises no Code Scanning alert. The
check reads the organizations on the public GitHub profiles of recent
contributors, so its score depends on profile settings that each contributor
chooses, not on anything in this repository.
