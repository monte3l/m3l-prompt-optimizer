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
