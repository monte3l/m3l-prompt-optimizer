---
paths:
  - "tests/**"
  - "fuzz/**"
  - "scripts/node-tests.mjs"
  - "scripts/lib/**"
---

# Testing rules (`tests/`, `fuzz/`, the `node --test` runner)

The terse checklist that loads when you edit a test, a property or the runner.

## This repo

- **`claude plugin test .` decides pass or fail.** It runs every `*.test.ts`
  and has no single-test filter. Tests import `describe`, `test` and `expect`
  from `claude-code/testing`, which the engine supplies.
- **`node scripts/node-tests.mjs --coverage` reruns the suite under
  `node --test`** through `scripts/lib/node-loader.mjs` and
  `scripts/lib/testing-shim.mjs`, and fails under the bars in `BARS`
  (lines 90, branches 80, functions 90 over `hooks/`). The shim holds only the
  matchers the suite uses, so a new matcher goes in the shim in the same change.
- **Properties live in `fuzz/*.fuzz.ts`** and run with
  `node scripts/node-tests.mjs --fuzz`. The suffix keeps them out of
  `claude plugin test`. A counterexample fast-check finds becomes a regular
  test in `tests/`.
- **Offline and free.** No network and no API key. Pass a fake `fetch` through
  `Deps` (the `fake()` helper in `tests/handle.test.ts` is the model), and never
  start a live eval from a test: `node evals/run.mjs` spends money.
- **Test the plain modules directly.** Only `hooks/register.ts` touches `$`, so
  a test never needs the host; `register.ts` is covered through a fake `$` in
  `tests/handle.test.ts`.
- **A safety check needs a killing test and a mutant.** A new or changed line in
  `gate.ts`, `guard.ts`, `client.ts`, `handle.ts` or `register.ts` gets a
  `MUTANTS` entry in `scripts/guard-break.mjs`; `node scripts/guard-break.mjs`
  must report every mutant killed. `/add-safety-check` walks through it.
- **Imports use `./x.js` specifiers** for `.ts` files, in tests as in `hooks/`.

## Tests under the sandbox

Claude Code runs commands in the organization's sandbox, so a test that works in a plain shell
can fail there. Three rules keep them working (tracker: M3L-168):

- A test fixture that makes a git commit passes `-c commit.gpgsign=false`. The sandbox cannot
  reach `~/.gnupg`, so a global `commit.gpgsign` fails the commit.
- A script or test makes temporary files with a template under `$TMPDIR`
  (`mktemp -d "${TMPDIR:-/tmp}/name.XXXXXX"`). On macOS a `mktemp` with no template writes under
  `/var/folders`, which the sandbox refuses.
- Node's built-in `fetch` ignores the proxy and fails with `ENOTFOUND`. Set
  `NODE_USE_ENV_PROXY=1` on the one command that needs the network, never globally, because a
  test's stub server on `127.0.0.1` would then go through the proxy.

How this repository meets them today:

| Rule | Here |
| --- | --- |
| No signing in a fixture commit | No test or property runs git. A new fixture that commits passes the flag |
| Temporary files under `$TMPDIR` | No test, property or script that a test runs writes a temporary file. `scripts/guard-break.mjs` edits `hooks/` in place and restores it. The only shell script is `.claude/hooks/require-signoff.sh`, which calls no `mktemp` |
| `NODE_USE_ENV_PROXY=1` only where needed | The suite is offline: a fake `fetch` comes through `Deps`, and no test starts a server. The live eval scripts (`evals/run.mjs`, `evals/compare.mjs`, `evals/crosscheck.mjs`, `evals/cache-probe.mjs`, `evals/stream-probe.mjs`) call `fetch`, so in the sandbox put the variable on that one command, as in `NODE_USE_ENV_PROXY=1 node evals/run.mjs`. On Linux that `fetch` fails with `EAI_AGAIN` as well as `ENOTFOUND`. `node evals/run.mjs --gate-only` needs no network |

Two steps need setup in the sandbox. `npm ci --ignore-scripts --prefix tools/test` needs
`--cache "$TMPDIR/npm-cache"`, because `~/.npm` is read-only there. `claude plugin validate --strict .`
fails on the sandbox's placeholder `.mcp.json` (`MCP_FILE_UNREAD`), which is not a tracked file;
CI and a plain shell do not have it.

## General

- **Assert the named behavior, not a proxy.** Not `length > 0`, and not merely
  that the call does not throw. If a positive and a negative claim are both met
  by nothing happening, assert the positive one explicitly.
- **A test that claims to guard something must be mutation-tested.** Delete the
  guard clause or invert the flag and confirm the test fails. Verify the
  mutation changed the file before trusting a survivor; an equivalent mutant
  needs a note, not a new test.
- **A guard can go vacuous later.** When a change adds a consumer of a signal a
  test observes indirectly, re-mutate the tests watching it.
- **A check whose two sides come from one source can never fail.** A fixture
  that echoes the value under test passes either way. Pin one side by hand.
- **A test naming an "every X", ordering or precedence guarantee must make every
  arm reachable in its own setup.** Enumerate the set, not one member (the gate
  test that walks every non-typed origin is the model).
- **Never mock the behavior the test exists to validate.** Exercise the real
  collaborator at least once.
- **Never make a test wait by counting event-loop turns** or sleeping. Inject
  the clock through `Deps` (`now` in `hooks/client.ts`).
- **Fail loud.** Prefer a specific matcher over a catch that lets the test pass
  on error.
- **Test-first.** Write the test from the documented contract (the README
  tables), watch it fail for the right reason, then implement.
- **A gate failing outside your change's blast radius is presumed pre-existing**
  until `git diff origin/main -- <path>` says otherwise. A flaky green re-run is
  a flake to diagnose, not a pass.
