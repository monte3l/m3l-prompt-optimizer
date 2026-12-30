# Research notes

Research ran on 2026-10-09 against official Anthropic sources only, on Claude
Code 2.1.296. Each table lists the source, what it says, and how it shaped the
design. Where sources disagree, the newest wins and the disagreement is named.
No platform doc page carries a date; dates below come from the post or commit
where one exists. Items that could not be confirmed are marked **unverified**
and collected in [`UNVERIFIED.md`](../UNVERIFIED.md).

## Facet A: how the prompt is re-engineered

### Platform prompting docs

Base URL: `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/`

| Source | What it says | Design implication |
| --- | --- | --- |
| `claude-prompting-best-practices` | Show the prompt to "a colleague with minimal context". Explaining why helps, and Claude "is smart enough to generalize from the explanation". Use XML tags when a prompt mixes instructions, context, examples and variable inputs. Tell Claude what to do instead of what not to do. "Can you suggest some changes" may produce suggestions only, while "Change this function" produces edits. Dial "CRITICAL: You MUST use this tool" back to "Use this tool when…", because 4.5/4.6 models overtrigger. | Calm shouting, keep reasons beside instructions, phrase positively, keep the suggest/change distinction. XML only for mixed content. |
| `overview` | Success criteria, tests and a first draft come before prompt engineering. The tutorial was written for Claude 3, so follow the best-practices page where they differ. | The tutorial ranks below the best-practices page. |
| `prompting-claude-sonnet-5` | The model "interprets prompts literally" and "does not infer requests you didn't make". State the scope explicitly, for example "every section, not just the first one". Put task, intent and constraints up front. | State a clearly meant "every item" scope. Add nothing the user did not ask for. |
| `prompting-claude-sonnet-5-5` | At higher effort it adds tests, documentation and small supporting files nobody asked for. For open-ended requests: "If you want ideas or a plan first, say so in the request". | Make "ideas or a plan first" explicit when the user wants it. Verification wording belongs in a system prompt, so the rewriter adds none. |
| `prompting-claude-haiku-5-5` | Can stop early or skip verification at low and medium effort. Telling it to answer directly did not stop it from thinking. | Do not add "think less" or "think more" lines; effort controls that. |
| `prompting-claude-opus-5`, `prompting-claude-opus-5-5` | Opus checks its own work, so remove verification instructions and avoid "double-check your answer". It can widen scope, so constrain scope explicitly. Remove "think carefully" lines. Asking for reasoning in the reply can be refused (`reasoning_extraction`). Naming specific things to avoid is fine ("Do not use a cream background"). | Never add "double-check", "think step by step" or "show your reasoning". Keep concrete avoidances the user named. |
| `prompting-claude-opus-5-6` (read 2026-12-29) | "Keep the prompts you run on Claude Opus 5.5, and change them only where you see a behavior that this guide describes". Asking for reasoning in the reply can still be refused (`reasoning_extraction`). | Nothing to change. Confirms the rule against reasoning instructions. |
| `prompting-claude-sonnet-5-6` (read 2026-12-29) | The model "sometimes makes changes or sends messages that the user didn't ask for", and asks questions more often on vague requests. Suggested wording: "Make the smallest change that fully does what the user asked. If they only ask a question, answer it without changing anything". | Confirms three rules: keep the scope as written, keep a question a question, and leave a vague prompt vague so the agent asks. |
| `prompting-claude-fable-5-1` | When the user "is describing a problem, asking a question, or thinking out loud", the deliverable is the assessment: "Don't apply a fix until they ask for one". "Don't quietly narrow, widen, or swap" the scope. | Strongest source for keeping a question a question and the scope as written. |

### Local design choices

These rules in `hooks/system-prompt.ts` have no direct Anthropic source. Each is a choice made here and checked by the eval set.

| Rule | Why it is here |
| --- | --- |
| Put several requests that run together into a short numbered list, in their order | Makes each ask visible to the agent without adding scope. Covered by the multi-part eval cases |
| Plain prose, with no role statements, reasoning instructions, headings or tags | Follows from "do not pad a prompt" and the Opus 5 guidance on reasoning lines, but no source names role statements |
| Keep the developer's language, voice and person | The output replaces what they typed, so it must still read as theirs |
| Add no cause or approach, and let the agent ask for details when a prompt is vague | A live probe showed the model inventing an investigation step for a vague bug report. The Fable 5.1, Sonnet 5 and Opus 5.5 rows give the general rule |
| Four worked examples | Examples help per the context-engineering row ("canonical examples"). The best-practices page mentions examples only as content to wrap in tags. The fourth, in Spanish, shows a numbered list kept in the prompt's own language (`UNVERIFIED.md` item 22) |

### Console tools, metaprompt and tutorial

| Source | What it says | Design implication |
| --- | --- | --- |
| `claude.com/blog/prompt-improver` (2024-10-14) | The improver's five methods: add a reasoning section, XML examples, reasoning in examples, clarify structure and grammar, prefill the assistant turn. | Out of date. Prefill is rejected on current models, and asking for reasoning in the reply can be refused. Only "fix grammar" survives into the rubric. |
| `…/prompt-improver`, `…/prompt-generator`, `…/prompting-tools` | All redirect to the best-practices page (re-read 2026-12-11). | No Console tool docs remain to quote; treated as retired. |
| `github.com/anthropics/claude-cookbooks` `misc/metaprompt.ipynb` (last commits July 2026: "remove assistant prefill (400 on current models)") | Writes prompt templates for single-turn question/response prompts, with a small set of variables and long inputs before directions. | Built for templates, not chat prompts in a coding agent. Only reusable idea: long pasted material goes before the instruction. |
| `github.com/anthropics/prompt-eng-interactive-tutorial` (last commit April 2024, Claude 3 Haiku) | The "Golden Rule of Clear Prompting". Not all prompts need every element; refine and slim down. | Supports minimal changes. Otherwise superseded. |

### Engineering posts and the Claude blog

| Source | What it says | Design implication |
| --- | --- | --- |
| `anthropic.com/engineering/building-effective-agents` (2024-12-19) | Use "the simplest solution possible"; add complexity "only when it demonstrably improves outcomes". | Default to no change. |
| `anthropic.com/engineering/writing-tools-for-agents` (2025-09-11) | Explain it as you would to a new hire; make implicit context explicit; "small refinements" can make "dramatic improvements". | Small, targeted edits. |
| `anthropic.com/engineering/effective-context-engineering-for-ai-agents` (2025-09-29) | Aim for "the right altitude" and the "minimal set of information". Prefer canonical examples to a laundry list. | Do not pad a prompt. |
| `claude.com/blog/best-practices-for-prompt-engineering` (2025-11-10; now redirects to `claude.com/resources/articles/best-practices-for-prompt-engineering`) | "Longer, more complex prompts are NOT always better." "XML tags and heavy role prompting are less necessary with modern models." Recommends prefill. | Conflicts with the platform docs on XML and prefill; the platform docs are the living reference, so they win. Quotes confirmed from the raw page on 2026-12-11. |

### Claude Code docs

| Source | What it says | Design implication |
| --- | --- | --- |
| `code.claude.com/docs/en/best-practices` | Give Claude a check it can run. Scope the task, point to sources, reference existing patterns. "Vague prompts can be useful when you're exploring". Codebase questions need "No special prompting required". "If you could describe the diff in one sentence, skip the plan." If you emphasize many lines, none stands out. | The main source for what a good prompt contains and for what to leave alone (questions, exploratory prompts, small clear tasks). Checks, locations and patterns come from the user's repo, which the rewriter cannot see, so it adds none. |
| `code.claude.com/docs/en/memory` | "The more specific and concise your instructions, the more consistently Claude follows them." | Same principle for prompts. |
| `code.claude.com/docs/en/common-workflows` | `@file` includes file content; `@dir` lists a directory; `@server:resource` fetches MCP data. Pasted images appear as `[Image #N]`. | Keep every `@…` token, `[Image #N]`, path, slash command and pasted block byte for byte. |

### Disagreements and how they were settled

| Topic | Disagreement | Decision |
| --- | --- | --- |
| Wording | "Do instead of don't" is formatting advice; Opus 5.5 recommends naming concrete things to avoid. | Specificity over polarity: state what to do, keep concrete avoidances the user named. |
| XML | Platform docs: use it for mixed content. Nov 2025 blog: "less necessary". | They agree in practice: add none to short prompts. |
| Verification | Haiku and Sonnet 5.5 benefit from verification wording (in a system prompt); Opus 5 says remove it; Claude Code docs say give a concrete check. | Add no generic "re-check". Concrete checks need repo knowledge the rewriter lacks. |
| "Go beyond" modifiers | Older best-practices text recommends them; the 5-series scope guidance says the opposite and is newer. | Never add them. |

## Facet B: the API key and the Claude Platform

Base URL: `https://platform.claude.com/docs/en/`

| Topic | Source | What it says | Design implication |
| --- | --- | --- | --- |
| Keys | `manage-claude/authentication`; since moved to `manage-claude/api-keys` (re-read 2026-12-11) | Three key types: personal, service account, legacy workspace key. A key is scoped to one workspace or to the whole organization. An organization-wide IP allowlist (beta, `manage-claude/ip-allowlist`) limits where all of an organization's keys work, not one key. Expiry is set at creation (3h, 1d, 7d, 30d, custom, never) and cannot change. Disable is reversible; Delete is permanent. An expired key returns 401. | Service-account key, one workspace, 30-day expiry. The docs document no per-model or read-only scoping, and the Admin API confirms none exists (follow-up item 8). |
| Workspaces | `manage-claude/workspaces` | A workspace holds keys, spend and rate limits. The Default and Claude Code workspaces cannot be limited or given manual keys. Archiving a workspace archives its keys and cannot be undone. | A dedicated workspace; archiving it is the kill switch. |
| Spend limits | `api/rate-limits` | Reaching a limit you set returns **400** `invalid_request_error` ("You have reached your specified workspace API usage limits"). Reaching the tier cap returns 429 with `error_code: enforced_spend_limit_reached` and no `retry-after`. | Both stop the rewriter for the session; neither is retried. |
| Limits and errors | `api/rate-limits`, `api/errors` | Token-bucket limits per model. 429 carries `retry-after`. Other codes: 400, 401, 402, 403, 413, 500, 504, 529. Every response has a `request-id` header. | Retry only 429 with a short `retry-after`, 500, 504, 529 and network errors, once. Log `request-id`. |
| Usage and cost | `manage-claude/usage-cost-api` | Usage and cost reports filter by workspace and key but need an Admin key. | The mod never holds Admin credentials. Watch spend in the Console. |
| Models | `about-claude/models/overview`, `about-claude/pricing` | Haiku 5.5 is the cheapest and fastest of the lineup at $0.10 input and $0.50 output per million tokens. | `claude-haiku-5-5`. About $0.00015 per call. |
| Parameters | `models/haiku-5-5/migration-guide`, `build-with-claude/effort` | Adaptive thinking is on by default. Any `temperature` other than 1, any `top_p` other than 0.99 and any `top_k` returns 400. Prefill is rejected. `output_config.effort: "low"` is for simple, high-volume work. Thinking can be disabled at high effort or below. | Thinking disabled, effort low, no sampling parameters, read the `text` block by type, treat `refusal` and `max_tokens` as "send the original". |
| Thinking per model | `build-with-claude/thinking`, `build-with-claude/effort`, `about-claude/models/overview` (read 2026-11-04); `build-with-claude/thinking/reference/configuration` (read 2026-12-29) | Only Haiku 5.5 accepts `thinking: {type: "disabled"}` (at high effort or below). Sonnet 5.5, Opus 5.5, Sonnet 5.6 and Opus 5.6 return 400 for it, and Fable 5.1 always thinks. | Send `disabled` only when the model id starts with `claude-haiku`, and leave `thinking` out for other models. Their latency under the 6.5-second deadline is untested, so the README names Haiku as the only tested model. |
| Credits | `about-claude/api-credits-for-subscribers`, `support.claude.com/en/articles/17154008` | Max 5x $100, Max 20x $200, Team $20 or $100 per seat. Credits apply to the whole linked organization, not to a workspace, and cover direct API calls but not Claude Code itself. "To cap spending on a project, give it its own workspace and set that workspace's spend limit." | Credits pay for the rewriter. The workspace limit is the only per-project cap. |
| Key safety | `support.claude.com/en/articles/9767949` | Never put keys in code or config. Use environment variables or a secret manager. Exposed keys on GitHub are deactivated automatically. Rotate regularly; revoke on suspicion. | Key lives in secure storage through a `sensitive` option, never in settings, files or the Bash tool's environment. |
| SDK | `cli-sdks-libraries/sdks/typescript` | Default 10-minute timeout and 2 retries; debug logging prints request bodies. | The mod uses raw HTTP with its own 6.5-second deadline and logs no bodies. |

## Facet C: the mod platform

Base URL: `https://code.claude.com/docs/en/plugins/mods/`; types read from the
build's own `claude-code.d.ts` (2.1.296).

| Topic | Source | What it says | Design implication |
| --- | --- | --- | --- |
| Rewriting a prompt | `events`; d.ts `prompt.submit` | "Rewrite with `next({ ...e, text })`"; a broken plugin never blocks a prompt. The new text shows on screen and in history. | The mod is the right mechanism. A failed hook is skipped; an explicit `.catch` also passes the prompt on. |
| Settings hook | `code.claude.com/docs/en/hooks` | A `UserPromptSubmit` hook can only block or add context. | A settings hook cannot do this job. |
| Origin | d.ts `PromptOrigin` | `composer` is the user's Enter; `scheduled-trigger` is a scheduled task, routine or `/loop`; `sdk` is `claude -p`; also `plugin`, `peer`, `task-notification`, `bridge`, `channel` and others. | Rewrite only `composer`. |
| Paste and images | hooks reference; d.ts `PromptSubmitInput` | Pasted text arrives expanded between `<pasted_content id="…">` lines. Images arrive as `attachments` listing kind only. | Skip prompts containing a paste marker. |
| Time | `reference` (Limits); d.ts `HookBudget` | A hook's own time is limited to 10 seconds; time inside `next` and `$` calls is not counted, but `$.clock.sleep` is. `.catch` gets 1 second. From Claude Code 2.1.339 the limits are 40 seconds and 15 seconds (read 2026-12-29). | A 6.5-second total deadline, raced with `$.clock.sleep`. |
| Network | `api` | The module has no Node, no global `fetch`, no timers. Network goes through `$.http.fetch`, which takes `method`, `headers`, `body`, `auth`, `socketPath`. It had no timeout option until Claude Code 2.1.333, which added `timeoutMs` (up to ten minutes) and `$.http.stream`, whose `signal` cancels the request (read 2026-12-29). | Race the fetch against a sleep, which also works on hosts older than 2.1.333, and pass the time left as `timeoutMs`, so a newer host cancels the request at the deadline (`UNVERIFIED.md`, item 5; tracker: M3L-411). |
| Secrets | `plugins/components` (userConfig); d.ts `PluginOptions`; CHANGELOG 2.1.83 | `"sensitive": true` stores the value in secure storage (the macOS Keychain) and passes it to `register(on, options)`. `$.env.set` reaches the Bash tool and MCP servers. | Key through `userConfig`; never call `$.env.set`. |
| Logging | `troubleshoot` | `$.ui.log(text, { to: 'debug' })` goes to `--debug` output. | Outcome lines only, never prompt text or the key. |
| Static checks | `claude plugin validate` (run locally) | The hook must be a function literal; `$` is followed only into functions declared in the same file, never across an import. | All `$` calls live in `register.ts`; the logic modules are `$`-free. |
| Testing | `claude plugin test --help`; d.ts `claude-code/testing` | Runs each `*.test.ts` in the mod's environment, with no network. | Pure modules are tested directly; `register` is tested with a capturing `on` and a fake `$`. |
| Admin | `admin` | `allowManagedModsOnly`, `allowManagedHooksOnly`, `disableAllHooks`, `disableSideloadFlags`, network policy for `$.http.fetch`, `--safe-mode`, `--bare`. Mods are not sandboxed. | Any of these silently disables the mod, and prompts then go through as typed. |
| Versions | CHANGELOG 2.1.295, 2.1.296 | 2.1.295 fixed prompt history keeping the typed text after a rewrite; 2.1.296 fixed interrupts during a slow `prompt.submit` hook. | Require 2.1.296 or newer. |

## Facet D: the evaluation harness (2026-10-19)

Read on 2026-10-19 from the raw Markdown of each official page (the page URL plus `.md`), not through a summarizer. Base URL: `https://platform.claude.com/docs/en/`. In the table, DT is `test-and-evaluate/develop-tests`, ST is `build-with-claude/thinking-steering-and-cost`, EF is `build-with-claude/effort`, O55 is `build-with-claude/prompt-engineering/prompting-claude-opus-5-5`, SO is `build-with-claude/structured-outputs` and BP is `build-with-claude/prompt-engineering/claude-prompting-best-practices`.

| Rule in `evals/` | Source | What it says | Decision |
| --- | --- | --- | --- |
| Many cases, edge cases included, long input among them | DT | "Prioritize volume over quality: More questions with slightly lower signal automated grading is better than fewer questions with high-quality human hand-graded evals." Edge cases include "Overly long input data or user input". | 61 cases, with prompts at about 350, 500, 1500 and 3500 characters and at both gate limits |
| Exact boundaries are unit tests, not judged cases | DT | "Code-based grading: Fastest and most reliable". | `tests/gate.test.ts` and `tests/guard.test.ts` test each limit one character either side, and four mutants swap `<` for `<=` |
| Detailed rubric, constrained answer | DT | "Have detailed, clear rubrics". "Empirical or specific: … instruct the LLM to output only 'correct' or 'incorrect'". | The judge keeps its rubric, and the API holds its reply to a reason and one of three labels (SO lists `claude-opus-5-5`) |
| A grader model with thinking on | DT | "Use a grader model with thinking on, so that it reasons before it produces an evaluation score". | Thinking is enabled. See the next row for what that does and does not mean |
| Thinking is the model's choice | ST, EF | "Thinking is optional for the model … A simple factual question may get a direct response with no thinking block at all". "No level guarantees a thinking block on every request." On Opus 5.5 "Adaptive thinking is always on and can't be turned off". | Measured: on 15 known-answer pairs the judge thought on 1 at `medium` and on 1 at `high`. The docs call it "thinking enabled", never "always reasons first", and every run reports the thinking rate |
| Steering the judge to think more | ST | "To encourage thinking instead, use a phrase like: 'This task involves multistep reasoning. Think carefully before responding.'" and "Verify steering on your workload". | Tried one sentence on the 15 pairs: 1 of 15 thought, the same pair as before. Not adopted |
| Effort set explicitly and swept | O55, EF | "Start at `medium` … set it explicitly, and test several levels against your own evals". | `--effort`; `medium` and `high` both got 15 of 15, so `medium` is the default |
| Room for thinking | O55 | `max_tokens` is "a hard limit on total output (thinking plus response text)". | `max_tokens` 16000, and a reply whose `stop_reason` is not `end_turn` is an error, never a verdict |
| A short `reason` | O55 | A prompt that pushes the model to write out its reasoning "may be declined with the `reasoning_extraction` refusal category". | `reason` stays one sentence, and the reasoning is the model's own thinking |
| A different grader from the rewriter | DT | A code comment in the grading example: "Generally best practice to use a different model to evaluate than the model used to generate the evaluated output". | Haiku 5.5 rewrites, Opus 5.5 judges |
| Test the grader before trusting it | DT | "LLM-based grading: … Test to ensure reliability first then scale." | The judge gets 36 known-answer pairs first, and no case is sent unless it is right on every easy pair and at least 90% of the hard ones |
| Bar on a rate, not a count | none (local choice) | No official passage sets a pass rate for a stochastic system. Identical wording gave 8 and 11 worse samples of 400 in two runs. | The rate bar tests the exact binomial (Clopper-Pearson) 95% upper limit against 2%, so a lucky run cannot pass on a count that sits inside the noise |
| A gate set that looks like real typing | DT | "Be task-specific: Design evals that mirror your real-world task distribution." | The gate suite is 175 prompts generated by Opus 5.5 from a brief that names no known failure, plus the maintainer's own history prompts, which are run locally and never committed. The stress prompts stay as a diagnostic suite. The generated prompts and the history prompts have close medians (75 and 81 characters) and a similar share with an all-caps word of 4 or more letters (11% of each); the history figures were measured locally, since that file is not in the repository |
| A second judge | DT | "Generally best practice to use a different model to evaluate than the model used to generate the evaluated output" (a code comment). The page does not ask for a second grader | Claude Fable 5.1 re-judged the stored rewrites of the generated prompts twice; agreement and the rate of worse verdicts under each judge are in `UNVERIFIED.md` item 19 |
| Paired comparison for a prompt change | none (local choice) | No official passage on comparing two prompts. Identical wording varied by 8 worse samples between runs | `evals/compare.mjs` interleaves the two prompts on the same prompts and tests the pairs, so shared noise cancels |
| Repeated judging | DT | Lists "Consistency" as a success criterion for the system under test, and asks nothing of the grader. | `--repeat` is local hardening, labelled optional |
| Examples in an outer tag | BP | "Wrap examples in `<example>` tags (multiple examples in `<examples>` tags)". | The rewriter's four examples now sit inside one `<examples>` tag. It was not changed for 1.0.0 because a system-prompt edit needs a before and after eval. The paired comparison found no regression, so it was adopted (`UNVERIFIED.md` item 23) |

### Decision rules fixed before the comparison (2026-10-19)

These were written, committed and pushed before any paired data on the realistic set existed, so the data cannot have shaped them.

| Question | Rule |
| --- | --- |
| What gates a release | The gate suite, `evals/realistic.json` plus a private set of the maintainer's own prompt history, which is run locally and never committed. The 63 stress prompts in `evals/cases.json` are a diagnostic suite: their per-prompt results are published as known limits and do not gate |
| Harm | The 95% upper confidence limit of the share of gate-suite rewrites judged worse is at most 2%, which for 400 decided samples means at most 3 worse |
| Benefit | Gate-suite rewrites judged better are at least 5 times those judged worse |
| Reliability | The 95% upper limit of the share of gate-suite calls that failed or errored is at most 5%. A failed call sends the original prompt, so it costs the user nothing: the bar catches a broken run or an outage. A direct timing study of 145 calls with no deadline found 3 over 6.5 s (2.1%, none of 55 on prompts under 700 characters), each with a normal output size, so slow responses and one hung connection, not output length |
| Judge | All easy calibration pairs right, and at least 90% of the hard pairs |
| Adopting a prompt change | Paired comparison of the current prompt (A) and the changed one (B) on the gate suite, generated and private prompts together, rewrites interleaved and judged by the same judge. Adopt B only if the one-sided exact McNemar p that B has fewer worse rewrites is at most 0.10, the p that B has fewer better rewrites is above 0.10, and B meets the gate bars. A neutral result is not adopted, because the sentence adds length to the prompt |
| Judge cross-check | A second model judges stored public pairs. If Cohen's kappa on the three labels is below 0.6, or the second model calls fewer than 70% of the first judge's worse verdicts worse, the harm figure is published as contested beside the figure for pairs on which both judges say worse. The bar stays on the first judge, the stricter of the two |
| Release | Nothing is tagged until the release run meets every bar, or the maintainer states which bar they accept missing and why |

### Rules for the fix cycle on translation and invented constraints (fixed before its comparison)

The release-style run found most of its worse samples in two kinds: a non-English prompt translated into English (`g148`, 3 of 3 samples) and a rewrite that invents a reason or constraint (`g064`, 3 of 3; `g151`, a prescribed fix step). Those prompts are now in-sample, so a fix is tested on prompts written afterwards.

| Question | Rule |
| --- | --- |
| The candidate (B) | The current prompt plus: one sentence that every line of a rewrite, each list item included, is written in the language of the prompt; one sentence that a calmed restriction keeps the reach the developer gave it and gains no reason, constraint or fix step; and one worked example, a run-together Spanish prompt rewritten as a numbered list in Spanish. The exact text is the diff of the commit that adds it |
| Held-out set | 80 new prompts, generated by Opus 5.5 from a neutral brief for each shape and never shown to the candidate's author: 40 in languages other than English, and 40 that state a restriction or constraint |
| Test 1, the target | Paired comparison of the current prompt (A) and B on the held-out set, 4 rewrites per prompt per arm. Adopt B only if the one-sided exact McNemar p that B has fewer worse is at most 0.05 and the p that B has fewer better is above 0.10 |
| Test 2, no regression | Paired comparison on the gate suite (the 175 generated prompts and the maintainer's history prompts), 2 rewrites per prompt per arm. B must not be significantly worse: the p that B has more worse above 0.10, and the p that B has fewer better above 0.10 |
| Reporting | The release-style run on the adopted prompt, with every bar reported, met or not |
| Limits of this cycle | One revision of B at most without asking. A neutral Test 1 is not adopted. The guard is not changed: refused rewrites are about three better for each worse one (`UNVERIFIED.md` item 21), and a guard change is a separate `hooks/` change |

Outcome: Test 1 (p 0.038, and B kept its better rewrites) and Test 2 (p 0.0005, no loss of better rewrites) both held, so B was adopted. The Test 1 gain is the translation kind alone, and 79 held-out prompts were used where the rule said 80. The figures are in `UNVERIFIED.md` item 22.

### Rules for wrapping the examples in an examples tag (fixed before its comparison)

The best-practices page recommends `<examples>` around several `<example>` blocks, and the rewriter's four examples have no outer tag (issue 95). This is a conformance edit, not a fix for a measured defect, so the rule asks for no improvement, only no regression.

| Question | Rule |
| --- | --- |
| The candidate (B) | The current prompt with its four `<example>` blocks inside one `<examples>` and `</examples>` pair. Nothing else changes. The exact text is the diff of the commit that adds it |
| Test, no regression | Paired comparison of the current prompt (A) and B on the gate suite (the 175 generated prompts and the maintainer's history prompts), 2 rewrites per prompt per arm, the same shape as Test 2 of the translation cycle. Adopt B only if the p that B has more worse is above 0.10 and the p that B has fewer better is above 0.10 |
| Reporting | If B is adopted, the release-style run (`node evals/run.mjs --rewrites 3`) on B, with every bar reported, met or not |
| Limits | No revision of B. A regression is recorded in `UNVERIFIED.md` and the prompt stays as it is |

## Follow-up research: the open items (2026-10-10)

Two read-only research passes and three local experiments. Base URLs:
`https://platform.claude.com/docs/en/` (API and Console),
`https://code.claude.com/docs/en/` (Claude Code).

| Item | Source | What it says | Result |
| --- | --- | --- | --- |
| 1 `[Image #N]` and `@mention` in `e.text` | `code.claude.com/docs/en/hooks`; `interactive-mode`; d.ts `PromptSubmitInput` | Pastes arrive expanded between `<pasted_content>` lines. Ctrl+V "inserts an `[Image #N]` chip". `attachments` lists image kinds only, with no id linking a placeholder to its attachment. `prompt.mention` fires after `prompt.submit`, so file content is not inlined at submit. Nothing states the literal text. | **Probed**: both arrive as typed. Closed |
| 2 Slash, `!` and `#` input | `…/plugins/mods/events`; `hooks` (UserPromptExpansion); `interactive-mode` | Slash commands reach `command.run`; skills and custom commands also fire `UserPromptExpansion`. The docs do not say whether `prompt.submit` also fires, and document no hook for `!` shell mode or a `#` memory shortcut. The CHANGELOG shows the `#` shortcut removed in Claude Code 2.0.70 (read 2026-12-11). | **Probed**: `!` lines and local built-ins such as `/help` never reach `prompt.submit`; skills and built-ins that ask the model (`/init`) do, with `e.command` set and the text starting with `/` (2026-12-11), and the gate skips them on `e.command` (M3L-280). The engine types describe `e.command` on `PromptSubmitInput`. `#` is no longer a shortcut, so a `#` line is an ordinary prompt, and the gate sends it (M3L-279). Closed |
| 5 Fetch cancellation | `…/plugins/mods/api`, `reference`; d.ts `HttpInit`, `HookBudget` | `$.http.fetch` takes `method`, `headers`, `body`, `auth`, `socketPath` only: no timeout and no signal. A hook's budget excludes `$` calls other than `$.clock.sleep`. `next.signal` aborts on interrupt but cannot be passed to fetch. Nothing on cancellation. | **Measured**: not cancelled; the host closes at 30 s. Closed. Claude Code 2.1.333 added `timeoutMs` (see the Network row of Facet C) |
| 7 Credit-balance status | `platform…/about-claude/api-credits-for-subscribers`; `api/errors`; `api/rate-limits`; `support.claude.com/en/articles/8977456` | "When the balance is exhausted, requests return: `Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.`" The errors page lists 400 for spend limits you set and 402 `billing_error` for payment problems, and does not connect either to this message. 429 is documented only for the tier cap. | Message confirmed, status unverified; classifier matches the message on any status. Closed as mitigated |
| 8 Key scoping | `platform…/manage-claude/authentication`, `workspaces`; `api/organization/api_keys/update` | Keys bind to identity type, workspace, expiry (set at creation) and name and status. The update endpoint accepts only `name` and `status`. Workspaces limit spend and per-model rate limits, with no model allowlist. | Confirmed by the docs. Closed |
| 9 Console prompt tools | `platform…/release-notes/overview`; `build-with-claude/prompt-engineering/overview`, `claude-prompting-best-practices`; `claude.com/blog/prompt-improver` | The tool URLs redirect to best practices. A 2026-07-17 release note retires the experimental `generate_prompt`, `improve_prompt` and `templatize_prompt` endpoints with the Workbench on 2026-08-17 (confirmed from the raw page on 2026-12-11). No current section on automated rewriting; prefill is unsupported on 4.6 and later, and reasoning requests "may be declined" on the newest models. | Retired; design agrees with current docs. Closed |
| 11 Type-checking | `…/plugins/mods/create`; the engine-written `tsconfig.json` and `.claude-plugin/types/` of this plugin's installed copy | Types are written for a mod loaded from `--plugin-dir` in an interactive session; `tsc -p <mod folder>` checks it. This machine's installed copy also received them. | `tsc -p .` passes with the project `tsconfig.json`, which extends the engine-written types config. Closed |

Local experiments: (a) a throwaway mod racing a `$.http.fetch` to a server that
held the request for 60 s, with a control run without the mod, in the session
scratch area; (b) `tsc -p .` against the engine-written types; (c) the three
earlier headless and interactive probes read from `--debug-file` logs.

