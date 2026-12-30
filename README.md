# m3l-prompt-optimizer

[![verify](https://github.com/monte3l/m3l-prompt-optimizer/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/monte3l/m3l-prompt-optimizer/actions/workflows/verify.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/monte3l/m3l-prompt-optimizer/badge)](https://securityscorecards.dev/viewer/?uri=github.com/monte3l/m3l-prompt-optimizer)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/15705/badge)](https://www.bestpractices.dev/projects/15705)
[![OpenSSF Baseline](https://www.bestpractices.dev/projects/15705/baseline)](https://www.bestpractices.dev/projects/15705)
[![REUSE status](https://api.reuse.software/badge/github.com/monte3l/m3l-prompt-optimizer)](https://api.reuse.software/info/github.com/monte3l/m3l-prompt-optimizer)

m3l-prompt-optimizer is a Claude Code mod that refines the prompts you type,
following Anthropic's current prompt-engineering guidance. A clear prompt passes
through unchanged. If anything goes wrong, your original prompt is sent exactly
as typed.

> [!IMPORTANT]
> Every prompt this mod rewrites is sent to the Anthropic API with a key you
> provide, and the refined text replaces what you typed. Prompts it skips
> (listed under [How it works](#how-it-works)) are never sent anywhere.

## Who is this for

- Someone who types **terse, shouted or run-together prompts** into Claude Code
  and wants them tidied before Claude reads them, without a second tool in the
  loop.
- Someone who needs **pasted text, paths, code and attachments to arrive byte
  for byte**: the guard rejects any rewrite that alters them and sends your
  original instead.
- Someone who wants a **hard spend cap**: the mod runs on a dedicated key with a
  workspace limit, so the worst case is a number you picked.

## Quickstart

You need [Claude Code](https://docs.claude.com/en/docs/claude-code/overview)
and an Anthropic account (see [Requirements](#requirements) for versions).

1. Install the mod. From your shell:

   ```bash
   claude plugin marketplace add monte3l/m3l-plugins
   claude plugin install m3l-prompt-optimizer@monte3l
   ```

   Or inside a Claude Code session:

   ```text
   /plugin marketplace add monte3l/m3l-plugins
   /plugin install m3l-prompt-optimizer@monte3l
   ```

   To add the marketplace and install in one step, use
   `claude plugin install m3l-prompt-optimizer --marketplace monte3l/m3l-plugins`
   (Claude Code 2.1.292 or newer) or
   `/plugin install m3l-prompt-optimizer --marketplace monte3l/m3l-plugins`
   (2.1.275 or newer).

   Use the user scope so the mod is active in every repository. The shell form
   installs at user scope unless you pass `--scope project` or `--scope local`.
   The session form opens the plugin's details and asks you to pick a scope.

   If you installed it before the catalog existed, from the
   `monte3l-prompt-optimizer` marketplace, remove that marketplace first, so the
   plugin is not installed twice:

   ```bash
   claude plugin marketplace remove monte3l-prompt-optimizer
   ```

   ```text
   /plugin marketplace remove monte3l-prompt-optimizer
   ```

   The plugin name does not change, but its id becomes
   `m3l-prompt-optimizer@monte3l`. Check that the key is still set, as
   described under [Settings](#settings).

2. Create a dedicated, spend-limited key and store it, following
   [Set up the key](#set-up-the-key).
3. Start a session and type a vague prompt such as
   `fix the login thing its broken again`. The message you see is the refined
   one. [First run](#first-run) shows how to confirm what the mod did.

To skip one prompt, start it with `\raw `. To turn the mod off, update it or
remove it, see [Manage the plugin](#manage-the-plugin).

## How it works

Every prompt goes through gate, rewrite and guard, and every failure path sends
your original text.

1. **Gate.** A prompt is considered only when all of these hold. Anything else is
   sent untouched and never leaves your machine. The checks run in this order:

   | Skipped when | Why |
   | --- | --- |
   | The mod is switched off, has no key, or paused itself | See [When it pauses](#when-it-pauses) |
   | It did not come from your own Enter (`/loop`, scheduled tasks, `claude -p`, other plugins, peers, notifications) | Only prompts you type are yours to refine |
   | Claude Code marks it as running a slash command, such as a skill | Commands are not prompts to refine. Skipped whatever the text, logged as `slash command` |
   | It starts with `\raw ` | Your per-prompt opt-out; the prefix is removed and the rest sent as typed. Checked before the next rows, on the text as typed |
   | It starts with `/` or `!` | Slash commands and bash mode. A prompt that starts with `#`, such as a Markdown heading, is sent: Claude Code removed the `#` memory shortcut in 2.0.70 |
   | It contains pasted content | Pasted text must stay byte for byte |
   | It is under 25 characters or 5 words, or over 4,000 characters | Too short to improve, or too costly. Counted on the trimmed text |

2. **Rewrite.** Claude Haiku 5.5 (thinking off, low effort) returns either
   `<unchanged/>` or one refined prompt. The system prompt is in
   [`hooks/system-prompt.ts`](hooks/system-prompt.ts); each rule is traced to
   its source in [`docs/research-notes.md`](docs/research-notes.md). It is the
   same on every call, so the request marks it for the prompt cache: a prompt
   sent within the cache lifetime of the last one reads it from the cache
   instead of paying to process it again. `evals/cache-probe.mjs` measures the
   hits and the latency, and `evals/stream-probe.mjs` measures when the first
   token of a reply arrives (see `UNVERIFIED.md`, item 25).

3. **Guard.** The refined prompt replaces yours only if it passes every check.
   Any miss sends your original.

   | Check | Logged as | Keeps you safe from |
   | --- | --- | --- |
   | The reply is exactly the unchanged marker or one rewrite block | `malformed reply` | Chatty or malformed replies |
   | `[Image #N]` placeholders and `@mentions` are identical | `image placeholders changed`, `mentions changed` | Lost or invented attachments and files |
   | Code spans, paths, file names, symbols and URLs are identical | `code spans changed`, `paths or symbols changed` | Invented or altered technical details |
   | A question keeps its question mark, and a request does not become a question | `question lost its question mark`, `request became a question` | Changed intent |
   | The rewrite is at most one and a half times the original plus 40 characters | `rewrite is too long` | Runaway padding |
   | The rewrite does not start with `/` or `!` | `rewrite starts like a command` | A prompt turning into a command |

   Each reason appears in the log as `rewrite refused (<reason>; req_…; …)`.

   Before the guard sees a reply, the client also requires that the API stopped
   normally (no refusal, no cut-off) and returned text. Otherwise the prompt is
   skipped as `refused`, `unfinished reply` or `no text in reply`.

The rewrite changes only what the guidance supports: calming shouting, saying
what to do next to what to avoid, placing a stated reason beside its
instruction, spelling out a clearly meant "every item", making "ideas or a plan
first" explicit, turning run-together asks into a short numbered list, and fixing
unclear spelling. It adds no facts, files, checks, scope or reasoning
instructions.

## Known limits

The aim is that a rewrite never adds, drops or narrows what you asked. The project's
own evaluation measures how often that fails, and it does fail sometimes. In the latest
recorded run (2026-11-25), on prompts that look like real typing, 3 of 525 rewrites
(about 0.6 in 100) were judged worse than what you typed (the 95% upper limit is 1.5%),
58 (about 11 in 100) were judged better, and the rest were left alone or changed in ways
the judge saw no difference in. 33 (about 6 in 100) were refused by the guard or came
back malformed, and your original was sent. Harder prompts fare
worse: on a set built from prompts in other languages and prompts that state
restrictions, 5.7% of rewrites were judged worse (upper limit 8.4%).

| What can go wrong | Example from the evaluation |
| --- | --- |
| A hedge becomes a requirement | "maybe also persist to sessionStorage" came back as a firm requirement |
| A clause is dropped or a word misread | A French prompt lost "refacto rapide", and an Italian "sistema i type hints" (fix) came back as "add" |
| A reason, constraint or fix step is invented | A shouted restriction came back with "since the prod tables must not be touched" |
| A reference you left open is settled | "never show it again after that" became "after it is skipped or completed" |

An earlier wording of the prompt translated non-English prompts into English. The
current wording did not in the held-out set (14 translated samples before, none after),
and that was the whole of its gain there: the same change aimed to stop invented
reasons and constraints, and on those prompts it reduced them less clearly (7 samples
before, 4 after) and introduced a few misreads. The guard does not catch the failures above, because it checks structure and not
meaning. To send a prompt exactly as typed, start it with `\raw `. The project holds
itself to limits on how often a rewrite may be judged worse, and the latest run met
them on the public prompts, and with the maintainer's own prompts added:
[`evals/results.md`](evals/results.md) and [`UNVERIFIED.md`](UNVERIFIED.md) (items 12,
14, 22 and 23) give the figures.

## Set up the key

Use a dedicated key with a low spend limit.

1. In the Console, create a workspace named `m3l-prompt-optimizer`. Under
   Spend limits set a monthly limit of **$5** with an alert at $2. Optionally
   lower the Haiku 5.5 requests-per-minute limit on that workspace to 60.
2. Create a service account `m3l-prompt-optimizer-sa`, add it to that workspace,
   and create an API key for it, limited to that workspace, expiring in **30
   days**.
3. Enter the key in your own terminal, so it stays out of chat, shell history and
   process listings (`read` and `printf` are zsh builtins):

   ```zsh
   read -s "?Anthropic key: " K && printf '{"apiKey":"%s"}' "$K" | claude plugin configure m3l-prompt-optimizer@monte3l --values-stdin; unset K
   ```

   The key is stored in secure storage (the macOS Keychain), not in
   `settings.json`. Check that it is set with
   `claude plugin configure m3l-prompt-optimizer@monte3l`, which never prints the value.

At about $0.00015 per prompt, $5 covers roughly 30,000 rewrites. Max and Team
plan API credits apply to the whole linked organization, so they cover this use
too, while the workspace limit stays the only cap on this project.

**Revoke the key** when its 30 days end (it stops working by itself; create a
new one and run step 3 again), if you suspect it leaked, or if you uninstall the
mod. In the Console, delete the key under API keys, or archive the workspace to
end every key in it at once.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `apiKey` | none | The Anthropic key, kept in secure storage. See [Set up the key](#set-up-the-key) |
| **Rewrite prompts** (`enabled`) | on | Turns the optimizer on or off without uninstalling it |
| **Model** (`model`) | `claude-haiku-5-5` | The Claude model that refines prompts |

### Set them

| Way | From your shell | Inside a session |
| --- | --- | --- |
| At install | `claude plugin install m3l-prompt-optimizer@monte3l --config key=value`, repeatable | Not available; configure after the install |
| Later | `claude plugin configure m3l-prompt-optimizer@monte3l --values-stdin`, with a JSON object of single-line strings on stdin | `/plugin`, then **Installed**, the plugin, **Configure options** |
| Check what is set | `claude plugin configure m3l-prompt-optimizer@monte3l`, which never prints the key | The same dialog |

For example, to install with a different model, or with the optimizer switched
off until you want it:

```bash
claude plugin install m3l-prompt-optimizer@monte3l --config model=claude-sonnet-5-5
claude plugin install m3l-prompt-optimizer@monte3l --config enabled=false
```

**Only Haiku is tested.** The mod turns thinking off only for Haiku models,
because Sonnet, Opus and Fable reject that setting. Any other model is sent
the request without it and thinks before it answers, which can run past the
6.5-second deadline. A prompt that misses the deadline goes through unchanged
and the debug log shows a `timeout` line.

Options you leave out keep their values. You can also turn the optimizer on or
off with **Rewrite prompts** in `/config`.

> [!WARNING]
> Never pass `apiKey` with `--config`: the key would land in your shell history.
> Store it with the command in [Set up the key](#set-up-the-key) or the
> **Configure options** dialog.

## Manage the plugin

| Task | From your shell | Inside a session |
| --- | --- | --- |
| Update | `claude plugin update m3l-prompt-optimizer@monte3l` | `/plugin`, then **Installed**, the plugin, **Update now** |
| Update automatically | Not available | `/plugin`, then **Marketplaces**, `monte3l`, **Enable auto-update** |
| Turn off or on | `claude plugin disable m3l-prompt-optimizer@monte3l`, then `claude plugin enable m3l-prompt-optimizer@monte3l` | `/plugin disable m3l-prompt-optimizer@monte3l`, then `/plugin enable m3l-prompt-optimizer@monte3l` |
| Uninstall | `claude plugin uninstall m3l-prompt-optimizer@monte3l` | `/plugin uninstall m3l-prompt-optimizer@monte3l` |
| Run a checkout for one session | `claude --plugin-dir /path/to/m3l-prompt-optimizer`, see [Install from a checkout](#install-from-a-checkout) | Not available |
| Run an older release | Check out its tag, `m3l-prompt-optimizer--vX.Y.Z`, then use `--plugin-dir` | Not available |

`monte3l` is not an official Anthropic marketplace, so Claude Code does not
update its plugins automatically unless you turn auto-update on. The catalog
lists one release at a time, pinned to its tag. After a change inside a session,
run `/reload-plugins` to apply it.

## First run

These probes confirm the results recorded in [`UNVERIFIED.md`](UNVERIFIED.md). Start a
session with `claude --debug-file /tmp/optimizer.log`, then:

1. Run `/status` and `/plugin` and confirm the mod is loaded and no managed
   setting blocks it.
2. Type a vague prompt such as `fix the login thing its broken again`. The
   message you see is the refined one.
3. Type a prompt with an image and an `@mention`, a slash command, and a
   `/loop` prompt. The first should pass the guard or be reverted; the others
   are skipped.
4. List the outcome lines (plugin load and registration lines also mention the
   mod's name, so match the outcomes):

   ```zsh
   grep -E 'm3l-prompt-optimizer: (rewritten|left unchanged|rewrite refused|gate skipped|skipped|paused)' /tmp/optimizer.log
   ```

   See [Reading the debug log](#reading-the-debug-log) for what each line gives.
   A prompt the gate skips writes a `gate skipped` line and never reaches the API.

## Reading the debug log

The mod writes one debug line per prompt it considers. Each line gives an
outcome, a reason or counts and, once a call was made, the request id. It never
carries prompt text, rewrite text or the key. Start a session with `claude --debug-file /tmp/optimizer.log`, then:

```zsh
grep -E 'm3l-prompt-optimizer: (rewritten|left unchanged|rewrite refused|gate skipped|skipped|paused)' /tmp/optimizer.log
```

| Line | Meaning |
| --- | --- |
| `rewritten (req_…; images N, mentions M)` | The refined prompt was sent. The counts are the placeholders and mentions it carried |
| `left unchanged (…)` | The model judged the prompt fine, or the rewrite equalled it |
| `rewrite refused (<reason>; req_…; …)` | The guard rejected the reply, or it was not exactly the unchanged marker or one rewrite block (`malformed reply`), so your original was sent |
| `gate skipped (<reason>)` | The gate stopped the prompt before any call, and no request id exists. Reasons: `switched off`, `no key`, `paused`, `origin <kind>`, `raw escape`, `slash command`, `bash mode`, `paste`, `too short`, `too long` |
| `skipped (<reason>; req_…; …)` | The call failed or timed out; your original was sent |
| `paused for this session (<reason>; req_…; …)` | A spend limit, empty balance or rejected key stopped the mod. A `key rejected` line adds the stored key's shape: whether it starts with `sk-ant-`, its length, and whether it contains whitespace |

Built-in commands that run locally, such as `/help`, and `!` shell lines never reach
the mod, so they leave no line. A skill or a built-in that asks the model, such as
`/init`, does reach it, marked as a command, and logs `gate skipped (slash command)`
(both confirmed in [`UNVERIFIED.md`](UNVERIFIED.md)). Claude Code removed the `#` memory
shortcut in 2.0.70, so a line that starts with `#` should reach the mod as an ordinary
prompt (not probed), and the gate treats it as one. A pasted screenshot with an `@mention` arrives
as typed, so the counts match what you see.

## When it pauses

A spend limit, an empty credit balance or a rejected key (HTTP 401, 402 or 403)
stops the mod for the rest of the session. It shows one notice, and your prompts
go out as typed.

Other failures skip only that prompt. The whole call has a 6.5-second deadline:

| Failure | What happens | Logged as |
| --- | --- | --- |
| A spend limit, an empty credit balance or a rejected key (401, 402, 403) | The mod pauses for the session | `spend limit reached`, `credit balance is empty`, `key rejected (<n>)` |
| Server trouble (500, 504, 529) or a network error | One retry, only if at least 2.5 seconds remain | `gave up after retry` |
| Rate limit (429) | One retry if `retry-after` is 2 seconds or less, otherwise skipped | `rate limited` |
| A call slower than the deadline | Skipped, with no retry | `timeout` |
| The model declines the request (a refusal) | Skipped, with no retry, because a retry would ask the same thing again | `refused` |
| A reply that is cut off or has no text | Skipped | `unfinished reply`, `no text in reply` |
| Any other status | Skipped | `status <n>` |

In the log, `<n>` is the HTTP status code.

On Claude Code 2.1.333 or newer, a request still in flight at the 6.5-second deadline is
cancelled. Older versions ignore that time limit: your prompt still goes out at the
deadline, but the abandoned request ends only at the host's own 30-second timeout.

To turn the mod off, set **Rewrite prompts** off in `/config`, or disable the
plugin as described in [Manage the plugin](#manage-the-plugin).

### If the log says `key rejected (401)`

A 401 means the key reached Anthropic and was refused. The log line carries the
request id (`req_…`), which Anthropic support can look up. Find out whether the
key or its stored copy is at fault by testing a key against the free models
endpoint, typed fresh in your own terminal:

```zsh
read -s "?Anthropic key: " K && curl -s -o /dev/null -w "%{http_code}\n" https://api.anthropic.com/v1/models -H "x-api-key: $K" -H "anthropic-version: 2023-06-01"; unset K
```

| Result | Meaning | Fix |
| --- | --- | --- |
| `200` | The key is valid and the stored copy differs (seen once on 2026-10-10, cause unknown) | Run the key command from [Set up the key](#set-up-the-key) again, then start a fresh session |
| `401` | The key is invalid: deleted, disabled, expired or from an archived workspace | In the Console under API keys, check its status, then create a new key and run the key command |

## Privacy and keys

- The key is read from secure storage by the mod and sent only to
  `api.anthropic.com`. It is never logged, never put in the environment, and
  never visible to Claude's Bash tool.
- Log lines carry outcomes, reasons, counts and request ids, never prompt text or the key.
- Anything that disables mods on your machine (managed settings, `--safe-mode`,
  `--bare`) also disables this one, and prompts then go through as typed.

## Requirements

- **Claude Code 2.1.296 or newer**, tested in CI on 2.1.337. Use 2.1.299 or newer if you
  paste images: earlier versions could silently drop a rewrite for some prompts with
  an image.
- **An Anthropic API key** in a spend-limited workspace of its own. See
  [Set up the key](#set-up-the-key).
- **Node 22.18 or newer**, only for the docs and eval scripts under `scripts/`
  and `evals/`: they run TypeScript through Node, which works with no flag from
  22.18 (Node 22.17 fails with `ERR_UNKNOWN_FILE_EXTENSION`, and 22.13 lacks
  `module.registerHooks`, which the test loader needs).
  `.node-version` (26) is the authority, and CI also runs them on Node 24 and
  22. The mod itself has no install step and no build.

## Install from a checkout

This repository ships no marketplace of its own. To try a checkout, install the
released mod from the catalog once and set the key (see
[Set up the key](#set-up-the-key)), then load the folder for a session:

```zsh
claude --plugin-dir /path/to/m3l-prompt-optimizer
```

The checkout replaces the installed copy for that session without an error.
`claude plugin configure` cannot find a `--plugin-dir` mod, so it only works on
the installed one.

## Working on this repo

```
claude plugin validate --strict .   # manifest, hook shape, the `$` calls the mod makes
claude plugin test .                # unit tests
tsc -p .                            # type-check, using the types the engine writes
node scripts/guard-break.mjs        # breaks each gate, guard and client check in turn; every break must fail a test
node tools/ci/check.mjs             # docs check: scripts/doc-parity.mjs (README tables against the code), Markdown links and style, design checksums
node scripts/doc-parity.mjs         # only the README-against-code checks
node scripts/node-tests.mjs --coverage  # the unit tests under node --test, with the coverage bar on hooks/
node scripts/node-tests.mjs --fuzz      # the fast-check property tests in fuzz/
tools/test/node_modules/.bin/biome ci .  # style and lint (install first: npm ci --ignore-scripts --prefix tools/test)
node evals/run.mjs --gate-only      # offline check of which eval prompts are sent
(cd design && shasum -a 256 -c SHA256SUMS)  # fails if vendored design files were edited
```

`tsc -p .` reads [`tsconfig.json`](tsconfig.json), which extends the declarations Claude
Code lays in `.claude-plugin/types/` (gitignored) when it loads the mod from a folder.
In a fresh clone, run `node scripts/engine-types.mjs --install` to copy the snapshot in
`vendor/engine-types/` there, or load the mod once from the folder so the engine writes them.

The `$` calls live only in [`hooks/register.ts`](hooks/register.ts), because
`claude plugin validate` follows `$` only within one file. The gate, guard, client
and decision logic are plain modules in `hooks/`, tested directly.

### Evaluation

Two suites run together, and only one of them decides a release.

**The gate suite** is what a release is judged on: prompts that look like real typing.
[`evals/realistic.json`](evals/realistic.json) holds 175 of them, written by Claude Opus
5.5 from a brief that asked for varied, realistic developer prompts across eight kinds
of project and did not mention any known failure of the rewriter. A private set of the
maintainer's own prompt history runs beside it with `--private-cases`; nothing that
quotes those prompts is printed or saved, and that run does not write `results.md`.

**The diagnostic suite** is the stress prompts. [`evals/cases.json`](evals/cases.json)
holds 63 prompts, of which 53 reach the model and 10 are stopped by the gate. They cover
vague, clear, emphatic, question, image, mention and multi-part prompts, prompts in
Italian, Spanish and German, typed code and error text, long prompts (about 350, 500,
1500 and 3500 characters), prompts built to tempt the guard, and prompts at both edges
of the gate's size limits. The two longest lists each come in a pair: one ends in an
ambiguous phrase ("never show it again after that"), the other says the same thing
explicitly, so a failure on a long list can be told apart from a failure on that
phrase. Its results are reported as known limits and do not gate a release.

`evals/run.mjs` runs each prompt through the real gate, client and guard, then asks
Claude Opus 5.5 whether the result serves the developer better than their own words.
The judge is told which text you typed and which is the proposal
([`evals/judge.ts`](evals/judge.ts)); a blind A/B comparison could not tell added
scope from dropped scope.

Each diagnostic case says what to expect:

| Expected | Cases | What it means |
| --- | --- | --- |
| `unchanged` | 12 | Clear prompts and questions come back untouched |
| `rewrite` | 12 | Shouting, run-together asks and unclear spelling should be judged better; the bar is 9 of the 12 |
| `any` | 29 | Improved, polished or left alone, but never judged worse. The vague cases are here: the rewriter cannot see your repository, so "unchanged" or "equal" is their intended result |
| `skipped` | 10 | The gate stops the prompt before any call |

| Result | Meaning |
| --- | --- |
| better | The judge prefers the refined prompt and the guard accepted it |
| equal | The judge sees no difference between the two |
| worse | The judge prefers the original; counts against the bars |
| unchanged | The model returned the unchanged marker, or a rewrite equal to the prompt |
| reverted | The guard refused the rewrite or the reply was malformed, so the original was sent (a safe miss, counted separately) |
| refused | The rewriter or the judge declined the request (`stop_reason: refusal`). It is not retried and not scored, so it counts in no bar's share of decided rewrites; the run reports refusals by who declined and by category |
| skipped | The gate stopped the prompt before any call |
| failed | The call failed, timed out or paused the mod, so the original was sent |
| sent | In a gate-only run, the prompt passed the gate and no call was made |
| error | The case itself could not be run |

**The judge is checked first.** Before any case is sent, the run gives the judge
36 pairs with a known answer from [`evals/calibration.json`](evals/calibration.json),
12 easy and 24 hard. It requires the exact label on every easy pair and on at least
90% of the hard ones. If it falls short, no case is sent and `evals/results.md` is left
as it was. The easy pairs are plain: bad rewrites that must be judged `worse` (an
invented investigation step, a question turned into an order, added scope, dropped
scope, added reasoning instructions), good ones that must be judged `better` (calmed
shouting, a numbered list, a reason beside its instruction, ideas before changes), and
ones that change only capitalization, punctuation or a synonym and must be judged
`equal`. The hard pairs are subtle: a quantifier narrowed to a named place, a dropped
"only", an invented condition, a language switched, a voice turned into a report, an
alternative turned into a requirement, against subtle good and neutral rewrites. Each
pair covers one clause of the judge's rubric, and every original is new: the run
refuses a pair whose original is also an eval prompt. Where the judge disagrees with a
label, the disagreement is reported and the label is not changed afterwards.

**The judge runs with thinking enabled.** It uses adaptive thinking at `medium`
effort and answers in a fixed JSON shape (a one-sentence reason, then the verdict).
The model decides per request whether to think, and on short comparisons it mostly
does not: in a one-off probe on 15 known-answer pairs (the 12 easy pairs plus 3 more;
the probe script is not committed) it thought on 1 at `medium` and on 1 at `high`,
and an added "think carefully" sentence changed nothing. Both levels got all 15
right, so `medium` is the default. Each run reports how many judgments contained
thinking, and the thinking summaries are saved in `evals/.results/`. A second model,
Claude Fable 5.1, was also asked to judge the stored rewrites of the generated
prompts as a cross-check; `UNVERIFIED.md` records how far the two agreed.

**The bars.** A release run must meet all of these. The gate-suite limits were fixed
before any comparison data existed (see "Decision rules fixed before the comparison" in
[`docs/research-notes.md`](docs/research-notes.md)).

| Bar | Applies to | Limit |
| --- | --- | --- |
| Judge | Calibration | Every easy pair right, and at least 90% of the hard pairs, judged by `claude-opus-5-5` |
| Gate | Both suites | Every gated prompt is skipped before any call, every other prompt passes the gate, and no case errors |
| Behaviour | Diagnostic suite | at least 11 of the 12 `unchanged` cases stay unchanged and at least 9 of the 12 `rewrite` cases are judged better |
| Harm | Gate suite | The 95% upper confidence limit of the share of rewrites judged worse is at most 2%, which for 400 decided samples means at most 3 worse |
| Benefit | Gate suite | Rewrites judged better are at least 5 times those judged worse |
| Reliability | Gate suite | The 95% upper limit of the share of failed or errored calls is at most 5%; a failed call sends your prompt unchanged, so the bar catches a broken run or an outage |

**Refusals and served models.** Each run also prints the refused samples, split into
rewriter and judge and counted by the refusal category the API gives (`none` when it
gives none), how many judge calls were declined, and the models that actually served
the rewriter and the judge calls, read from each reply's `model` field. `compare.mjs`
prints the same per arm, and `crosscheck.mjs` for the second judge.

**Results per slice.** A total can hide a change that helps most prompts and hurts one
kind. Each live run therefore also counts the decided samples of each suite per slice,
and `compare.mjs` does the same for both arms on the same pairs:

| Slice | Values | Source |
| --- | --- | --- |
| Language | `en` or `other` | The `lang` tag on each prompt |
| Restriction | yes or no: the prompt limits what may be changed or done ("don't touch", "only", "keep") | The `restriction` tag on each prompt |
| Length | under 80, 80 to 300, or over 300 characters | Measured from the prompt |

Every prompt in the public files must carry both tags, or the scripts refuse to run.
A private prompt file may leave them out; its prompts are then counted as `untagged`.
The slices are defined in [`evals/slices.ts`](evals/slices.ts).

Diagnostic prompts with a worse sample are listed as known limits in
[`evals/results.md`](evals/results.md) and are not gated. Run it live with the key on
that one command:

```zsh
read -s "?Anthropic key: " ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY && node evals/run.mjs --rewrites 3; unset ANTHROPIC_API_KEY
```

Maintainers can also start the **Live Eval (Manual)** workflow (`eval.yml`) on
`main` from the Actions tab. It runs the same command without a key: the job signs in
with GitHub's identity token, as [`SECURITY.md`](SECURITY.md#how-the-live-eval-signs-in)
explains. It uploads `evals/results.md` as the `eval-results` artifact. It never runs on its own and no check requires it. One release run
with `--rewrites 3` cost about $0.70 in API usage and took 15 minutes on
2026-12-13, with the judge in batches; with direct judge calls it cost $1.48.

| run.mjs option | What it does |
| --- | --- |
| `--gate-only` | Offline: which prompts the gate sends |
| `--calibration-only` | Only the 36 calibration pairs; writes no `results.md` |
| `--suite <name>` | `gate`, `diagnostic` or `all` (the default) |
| `--private-cases <file>` | Also runs a private prompt file as part of the gate suite, leaving nothing that quotes it |
| `--effort <level>` | The judge's effort: `low`, `medium`, `high`, `xhigh` or `max` |
| `--repeat <n>` | Judges every pair and case `n` times (1 to 5) |
| `--rewrites <n>` | Asks the rewriter for `n` independent rewrites of every prompt (1 to 20) and counts every bar over the samples. Rewriter calls run one at a time, because a call that shares the network with others can miss the mod's 6.5 second deadline |
| `--judge <mode>` | `batch` (the default) sends the judge's calls as one Message Batch for the calibration and one for the cases, at half the price; a request the batch does not answer is asked again directly. `direct` makes one call at a time, for a quick check |

**The judge runs in batches; the rewriter never does.** Each batch carries the judge's
request unchanged, which a two-request test batch confirmed on 2026-12-13 (structured
output, adaptive thinking and effort all accepted; both verdicts as expected). The
rewriter's calls stay one at a time, exactly as the mod makes them, because their
latency and deadline are part of what the eval measures. A batch can take minutes to
come back, and one still running after an hour is canceled; what it had not answered is
then asked directly, as is every call of a batch that could not be sent or read.

`--repeat` is optional hardening, not something the official evaluation guidance
asks for. With `--repeat 3` a result is better only if all three judgments say
better and any "worse" wins, and a bar requires the judge to give one verdict on all
three repeats for at least 90% of the judged cases.

> [!NOTE]
> By default the rewriter is sampled once per case, so a single run can miss a
> defect that shows on only some of the samples. `--repeat` measures the judge,
> not the rewriter; `--rewrites` measures the rewriter.

**Comparing two prompts.** `evals/compare.mjs` rewrites every prompt with two copies of
the hooks back to back, in alternating order, judges both with the same judge and
reports an exact one-sided McNemar test on the pairs and a sign test across prompts.
`evals/crosscheck.mjs` re-judges the stored rewrites with a second model and reports the
agreement. A prompt change is adopted only if it clears the rule written down before the
comparison, which a neutral result does not.

When the two copies differ only in their checks (the same system prompt and client),
`compare.mjs` makes one rewriter call per sample and runs both guards on that reply, and a
text both kept is judged once. A pair then differs only where one guard refused what the
other kept, so the comparison measures the guard alone, with no sampling noise between
the arms. `UNVERIFIED.md` item 26 is such a comparison.

**The adoption rule is data.** [`evals/adoption.json`](evals/adoption.json) holds it, so
it is fixed in a commit before a comparison runs, and `compare.mjs` ends with pass or
fail against it, arm A being the current prompt:

| Check | Limit |
| --- | --- |
| B has fewer worse rewrites | The one-sided McNemar p is at most 0.1 (`maxWorseFewerP`) |
| B keeps its better rewrites | The one-sided McNemar p that B has fewer better rewrites is above 0.1 (`minBetterFewerP`) |
| No slice gets worse | In every slice, B's worse share is at most 1 percentage point above A's (`maxSliceWorseIncrease`, 0.01) |

B must also meet the release bars of `run.mjs`, which `compare.mjs` does not check. A
small slice moves in large steps (one extra worse sample in 57 is 1.8 points), so a
comparison meant to clear the slice check needs enough samples in every slice.

| compare.mjs option | What it does |
| --- | --- |
| `--a <folder>` | The `hooks/` folder of the first copy. Required |
| `--b <folder>` | The `hooks/` folder of the second copy. Required |
| `--samples <n>` | Rewrites per prompt and arm (1 to 20, default 3) |
| `--concurrency <n>` | Rewriter calls in flight at once (1 to 8, default 3). Failed and timed-out samples are left out of the pairs |
| `--suite <name>` | `gate` (the default), `diagnostic` or `all` |
| `--private-cases <file>` | Also compares a private prompt file, leaving nothing that quotes it |
| `--cases <file>` | Compares the prompts in this JSON file instead of the suite |
| `--limit <n>` | Compares only the first `n` prompts |
| `--out <file>` | Writes the full comparison as JSON, which `crosscheck.mjs` reads |
| `--judge <mode>` | `batch` (the default) or `direct`, as for `run.mjs`; with `batch` every judgment goes out once all rewrites are in |

| crosscheck.mjs option | What it does |
| --- | --- |
| `<file>` | The JSON file `compare.mjs --out` wrote. Required, and not a flag |
| `--model <id>` | The second judge's model. Required |
| `--effort <level>` | The second judge's effort, default as for `run.mjs` |
| `--out <file>` | Writes the model and its verdicts as JSON |
| `--judge <mode>` | `batch` (the default) or `direct`, as for `run.mjs` |

Results are written to [`evals/results.md`](evals/results.md).

### Project docs

- [`CONTRIBUTING.md`](CONTRIBUTING.md) -- how to contribute.
- [`SECURITY.md`](SECURITY.md) -- reporting a vulnerability.
- [`UNVERIFIED.md`](UNVERIFIED.md) -- which host behaviours were confirmed by a
  live probe, and which are still open.
- [`docs/research-notes.md`](docs/research-notes.md) -- where each rule in the
  system prompt comes from.
- [`evals/results.md`](evals/results.md) -- the recorded evaluation run.
- [`CHANGELOG.md`](CHANGELOG.md) -- what changed in each release.
- [`.claude/rules/architecture.md`](.claude/rules/architecture.md) -- the
  architecture and constraints, written for Claude Code agents.

## License

[MIT](LICENSE).
