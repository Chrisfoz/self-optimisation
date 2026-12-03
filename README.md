# Self-Optimisation

MIT licensed — see [`LICENSE`](LICENSE).

A portable harness for model-release-driven software improvement: point it at
a project, and a governed suggest → implement → review → gate → promote loop
lets each newly released frontier model propose one improvement, gated by
that project's own tests before anything ships.

**Status: the whole loop is real, end to end, including the generated
workflow.** Validate → detect → probe → preflight → suggest → implement →
review → refine → guard → test → pull request → notify runs against your own
project's adapter and brief files. `harness/cli/init.mjs` scaffolds a new
installation's `project-adapter.yml` and `.github/workflows/self-improve.yml`
in one pass, and `harness/scripts/rehearse.mjs` runs that entire chain
**locally, on demand**, on a real branch — so the loop can be exercised
without waiting for a lab to ship something. Autonomous merge and the
deployment verification that follows it (all four
`deployment.verify_strategy` values: `url`, `registry`, `artifact`, `none`)
are the opt-in path; opening a pull request and stopping is the default.

The reference implementation is a separate, real project (two educational
HTML games) that has run this loop for 18+ real generations, including real
incidents; this repository is the work of extracting that into something
project-agnostic.

**Real generations have now run through `harness/` itself** — on
2026-09-11, bounded campaigns with real model calls to eight labs (seven answered), on two
deliberately different projects (a children's browser game and a Python
CLI), locally via `rehearse.mjs`. They are written up, failures included, in
[`docs/campaigns/`](docs/campaigns/), and they found real defects in the
harness that the fake-model test suite never could; those are fixed. The
same day **the generated workflow ran three generations on GitHub Actions**
against a real repository — real secrets, a claimed generation number, a
pull request each, records on the default branch, and a pull request's state
read back into its record — and found four more, also fixed.
**What is still not true:** a person has merged one of these changes (Hospital
of the Future, generation 001, 2026-09-18), but the next cycle reading a
*merged or closed* pull request back has not happened in a real run, and the
Actions runs are in private repositories rather than a public example. See [`WORKPLAN.md`](WORKPLAN.md) Tier 6. See
[`ARCHITECTURE.md`](ARCHITECTURE.md) for the diagrams, and
[its status table](ARCHITECTURE.md#status-in-detail) for the per-component view.

## Harness KPIs and practical learning

[Harness KPIs](docs/harness-kpis/README.md) defines how to measure verified
product improvement, cost, repeated failures, dependency defects and review
accuracy, then test better harness operating strategies. This is a design and
implementation plan; live KPI collection and policy adaptation are not enabled.

---

## Quickstart

In your own project's root, with **Node 22.11 or newer**:

```bash
# 1. Fetch a release. Pick the newest tag on the Releases page; main can be ahead of it.
git clone --depth 1 --branch v0.4.0 https://github.com/Chrisfoz/self-optimisation.git /tmp/self-optimisation

# 2. Copy harness/ in (one folder; there is nothing to install) and answer five
#    questions, with defaults read from your project's own files. Writes
#    project-adapter.yml, the workflow, two brief files to fill in, and a checklist.
node /tmp/self-optimisation/bin/self-optimisation.mjs init --quick

# 3. Paste your lab keys into harness/.env.harness.local, then prove they work.
node --env-file=harness/.env.harness.local harness/scripts/check-keys.mjs

# 4. Put the same keys on GitHub, and allow the workflow to open pull requests.
node harness/cli/init.mjs --configure-github

# 5. Check everything at once; then rehearse one real generation (spends tokens).
node harness/scripts/doctor.mjs
node --env-file=harness/.env.harness.local harness/scripts/rehearse.mjs
```

Then commit and push. Each generation opens a pull request for you to merge;
nothing merges by itself unless you chose that in step 2.

- **Windows PowerShell:** use `$env:TEMP\self-optimisation` for the clone.
- **Copying the folder by hand** (`cp -r`, then `node harness/cli/init.mjs
  --quick`) still works. It leaves no install record, so a later upgrade
  cannot warn you about local edits it is about to replace.
- **Keys:** which labs, where to sign up, and what each costs are in
  [Step 2 of the install guide](docs/INSTALL.md#step-2--get-api-keys-for-the-labs-you-want-to-watch).
- **Step 4 needs the [GitHub CLI](https://cli.github.com/)** signed in
  (`gh auth login`); without it, it prints the two settings to make by hand.
- **Only want a monthly issue when a new model ships?**
  `node harness/cli/init.mjs --detector-only` instead of step 2.
- **Upgrading later:** see [Versions and updates](#versions-and-updates) below.
- **Every step explained**, with the reasons and the failure each one
  prevents: [`docs/INSTALL.md`](docs/INSTALL.md).

## Versions and updates

**Nothing here changes your project unless you choose it.** A release is a
tag (`v0.4.0`) on one commit, published on the
[Releases page](https://github.com/Chrisfoz/self-optimisation/releases) with
that commit's full SHA. An installation is fixed to one release until its
owner moves it:

| Install | What your repository holds | To update |
|---|---|---|
| **Copied** (the Quickstart above) | its own copy of `harness/` | Clone the newer release tag, then run `node <clone>/bin/self-optimisation.mjs upgrade` in your project. It replaces `harness/`, keeps your key file and adapter, and regenerates the workflow. Review the diff and commit it. If you edited a file inside `harness/` and the new release does not contain that edit, it stops and names the file instead of overwriting it (`harness/INSTALLED.json` is the record it compares against; `doctor` shows the same list). |
| **Shared** (`init --shared <sha> --shared-label <tag>`) | a short workflow that calls this repository's shared workflow at one **commit SHA** | Change that SHA and label to a newer release's, in a pull request. Rolling back is changing them back. |

Shared installs pin a SHA, never a tag or branch, because a tag can be moved
and a SHA cannot. Your project's own `project-adapter.yml`, briefs, tests and
approval rule stay yours either way. How releases are cut:
[CONTRIBUTING.md, "Releasing"](CONTRIBUTING.md#releasing).

**Your keys never come here.** Lab and email keys live in your own
repository's Actions secrets and, locally, in `harness/.env.harness.local`,
which the harness's `.gitignore` excludes and `doctor` checks. This
repository stores no secrets, and a shared install runs in your repository's
Actions, with your secrets, never in this one. What a run sends to a lab is
your project's own text: the files your adapter lets the agent edit, your
briefs, the run history, and to the reviewer the files that depend on a
change. It never sends a secret-shaped path (`.env`, keys, certificates), a
symlink, or a file whose content looks like a credential, and your project's
tests and context plugins run with the lab keys removed from their
environment.

## Download and run it locally

**This project is for downloading from GitHub and running on your own
computer.** Nothing is hosted for you: you clone it (or download the ZIP),
run it locally, and change whatever you like. It has two halves, and each is
set up in one place:

| Half | Folder | What it is | Configured in |
|---|---|---|---|
| **Frontend** | `console/` | The website: what the project does, how to run it, the ten-step installer, the privacy policy | Page files in `console/`; the shared header and footer in `console/partials/nav.html` and `footer.html`; routes in `PAGES` in `console/server.mjs`; styling in `console/console.css`; the browser-tab icon in `console/favicon.svg`; the port with `PORT`; GitHub sign-in (optional) with the variables in `console/.env.example` |
| **Backend** | `harness/` | The loop that asks each new model to improve a project, gates the change, and opens a pull request | `project-adapter.yml` (labs, editable paths, ambition, budget) and `harness/.env.harness.local` (API keys) in the project you install it into |

The quick version, with [Node.js 22.11+](https://nodejs.org) installed:

```bash
git clone https://github.com/Chrisfoz/self-optimisation.git
cd self-optimisation
npm start          # then open http://localhost:3000 — nothing to install
```

**New to this, or building with an AI assistant?** Open
**http://localhost:3000/how-to-run** once it's running (the source is
[`console/how-to-run.html`](console/how-to-run.html)). It covers every step
in plain language: downloading the project, running the website, putting the
harness into your own project, where each setting lives, prompts you can
paste into Claude Code or Cursor, and fixes for the usual errors. The
[quickstart](#quickstart) above is the same setup as five commands, and
[`docs/INSTALL.md`](docs/INSTALL.md) is it in more depth.

All ten installer steps, and downloading the files they generate, work
locally with no further setup. Connecting the installer to GitHub, so it can
read your repository and open the setup pull request, needs a GitHub App of
your own; [`console/DEPLOYMENT.md`](console/DEPLOYMENT.md) covers it.

**Without installing Node:** open the repository in a GitHub Codespace (or
locally with the Dev Containers extension) — [`.devcontainer/`](.devcontainer/)
brings Node 22 and the GitHub CLI — or run the console as a container:

```bash
docker build -t self-optimisation-console .
docker run -p 3000:3000 self-optimisation-console
```

To host it, `railway.json` is set up for Railway, the [`Dockerfile`](Dockerfile)
suits any host that runs images, and any host that runs `npm start` works,
with `/healthz` as the health check.

## Testing this harness itself

| Directory | What it proves |
|---|---|
| `tests/lib/` | Each `harness/lib/` and `harness/providers/` module in isolation |
| `tests/scripts/` | The `harness/scripts/` and `harness/cli/` commands, run as child processes the way a workflow runs them |
| `tests/console/` | The browser installer's API, configuration, GitHub client and shared-install path |
| `tests/plugins/` | Plugins shipped in `harness/plugins/` (the game-references context provider) |
| `tests/e2e/` | Whole chains: `full-loop`, `mock-labs` and `bench`, described below |
| `tests/helpers/` | Shared fixtures, not tests: the loopback labs, scratch projects, and a runner that executes a workflow step's `run:` block the way GitHub does |

`tests/lib/` covers each `harness/lib/` and `harness/providers/` module in
isolation — resolver correctness across real model ids, the edit-format's
all-or-nothing guarantee, every provider's catalogue parser against a
fixture shaped like that lab's real response — with model calls faked at
the narrowest boundary each test needs. `tests/e2e/` is a second, smaller
layer on top: `full-loop.test.mjs` drives the whole chain in the real
order the generated workflow uses — suggest → implement → review → guard →
test → promote (autonomous merge) → verify → notify — against a real git
remote (bare origin + working clone) and a real child-process test run,
faking only the three model calls, the one boundary a repository working
on itself can't cross from the inside. This is the automated version of the
one-off manual end-to-end runs, not a replacement for the
per-module suite — it exists to catch the failure the per-module tests
structurally can't: two pieces individually correct but disagreeing at the
seam (a field name, a branch/tag convention, what a gate result string
actually says once it reaches the digest).

`tests/e2e/mock-labs.test.mjs` is the third layer, and the one that
crosses the boundary the other two stop at. It runs the **scripts** — the
detector, the probe, `rehearse.mjs` (validate → preflight → campaign →
probe → baseline measurement → suggest → rank → implement → in-loop tests →
review → refine → persist → guard → tests), runtime evidence, the themes
review and the report — as child processes on a scratch project, with
`HARNESS_LAB_ENDPOINT` pointing every lab at
[`tests/helpers/mock-labs.mjs`](tests/helpers/mock-labs.mjs): one loopback
server that answers in all nine labs' dialects, checks each lab's own auth
header, serves each lab's catalogue listing and reports usage. Only the
labs' *answers* are scripted; each provider file's real request reaches a
server and comes back through that provider's real parser. Three
generations run across all nine labs, with an in-loop test failure
repaired, a review rejection refined, an escalation reaching consensus,
another resurfaced and retired, a work order carried, and a themes review
whose open question lands in the next prompt. The override is honoured only
for a loopback address, because the request carries the key.

`tests/e2e/bench.test.mjs` runs the [replay bench](docs/Replay-Bench.md)
the same way: three variants of one task through the real
`run-generation.mjs` against the loopback labs, scored by an oracle no model
saw, with the scoped variant shown to have run two-pass.

```bash
npm test
```

Zero dependencies here too: `node:test` and `node:assert` are Node
built-ins, so there's no test framework to install. The count is whatever
`npm test` prints — it is not repeated here, because a hand-typed number
drifted three ways before this sentence replaced it.

**Where it runs.** CI (`.github/workflows/ci.yml`) runs the whole suite on
Ubuntu, on Node 22.11.0 (the declared minimum) and 24, with
`REQUIRE_SHELL_TESTS=true`, so a missing `bash` or `jq` fails the run
instead of skipping the workflow-step tests. Windows is verified locally,
not in CI: run `npm test` there before a change that touches paths, line
endings or shell commands (two Windows-only failures were found that way,
#47). Shell-step tests use Git for Windows' bash and skip, with the reason
printed, when `bash` or `jq` is missing. macOS is not tested
([`WORKPLAN.md`](WORKPLAN.md) 2.3).

**Why this exists, and why it's worth keeping current:** every check here
was, at first, a throwaway script written to confirm one piece of
genericised code actually behaved like its reference-implementation
original before committing it — real verification, but deleted afterward.
Converting them into a permanent suite is the harness practicing its own
first principle: *a gate that cannot fail is not a gate*
([`learning/01-principles.md`](learning/01-principles.md) principle 13).
Without this, a later change to `harness/lib/context-pack.mjs` or the
orchestrator could silently break `edit-format.mjs`'s all-or-nothing
guarantee and nothing would notice until a real, unattended run somewhere
shipped a broken patch. As `harness/` grows, add to this suite rather than
re-verifying by hand and discarding the proof — that discipline is the
entire point of `learning/01-principles.md` principle 23, "generate the
record; never hand-maintain it."

This is **not** the same thing as the `tests/` convention a target project's
own adapter expects (append-only, checked by a guard, run as the
`evaluation.test_commands` in `harness/project-adapter.example.yml`).
That convention is for the project *being improved*; this suite is for the
harness *doing the improving*. Keep the distinction — conflating them was
never intended.

## Where to go deeper

| If you want... | Read |
|---|---|
| Every install step explained — keys, the env file, local testing, GitHub setup, what only you can provide, OS notes | [`docs/INSTALL.md`](docs/INSTALL.md) |
| The status of every component, how install / run / learn fit together, the bet on model releases, and the repo layout | [`ARCHITECTURE.md`](ARCHITECTURE.md#status-in-detail) |
| What's actually built here, as a picture — and the reference implementation's real 7-job workflow alongside it | [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| The design rules a change to this repository has to keep — the dependency rule, the three-way status agreement, where a new file goes | [`CONTRIBUTING.md`](CONTRIBUTING.md) |
| How real outcomes could improve the harness's own context, memory and review strategy | [`docs/harness-kpis/README.md`](docs/harness-kpis/README.md), including [workflow integration](docs/harness-kpis/workflow-integration.md) and [the proposed diagram](ARCHITECTURE.md#proposed-kpi-learning-loop) |
| The concepts, principles, and incidents this is built from — written to be lifted into any project | [`learning/`](learning/), starting with [`learning/README.md`](learning/README.md) |
| Copy-paste templates (agent brief, reviewer brief, guard config, edit format) | [`learning/06-starter-kit.md`](learning/06-starter-kit.md) |
| What's being ported from the reference implementation, what needs genericising, and the proposed repo/CLI structure | [`Portable-Harness-Design.md`](Portable-Harness-Design.md) |
| The academic framing — the ten-component kernel, research questions, threat model, related work | [`Model-Release-Driven-Software-Improvement-Paper-Outline.md`](Model-Release-Driven-Software-Improvement-Paper-Outline.md) |
| The research corpus this draws on (AlphaEvolve, Darwin Gödel Machine, self-rewarding/self-adapting LMs, harness engineering) | [`docs/`](docs/), indexed in [`docs/SOURCES.md`](docs/SOURCES.md) |
| A proposal for a second longitudinal pass — one that asks what the project still doesn't understand about itself, rather than what pattern is repeating | [`docs/Curiosity-Engine-Design.md`](docs/Curiosity-Engine-Design.md), with a build spec per component in [`docs/curiosity/`](docs/curiosity/) |
| The working browser installer, its deployment requirements and limitations | [`console/DEPLOYMENT.md`](console/DEPLOYMENT.md), [`console/IMPLEMENTATION.md`](console/IMPLEMENTATION.md) |
| An outside review of the concept and the code, a SWOT, and the workplan additions it proposes to run this as a product | [`docs/Review-SWOT-2026-09.md`](docs/Review-SWOT-2026-09.md) |
| Whether the models should get tools — MCP, a renderer, a physics engine — which of the three kinds is worth building, and the per-seat rules that keep a gate a gate | [`docs/Tool-Use-Design.md`](docs/Tool-Use-Design.md) |
| What to build next and in what order, every item with a *done when* line | [`WORKPLAN.md`](WORKPLAN.md) |
| How far each generation may reach — focused, earned or ambitious — and how the scope is chosen | [`docs/Ambition-Control.md`](docs/Ambition-Control.md) |
| Giving a game project's models reference-game research, safely, as a context provider | [`docs/Game-Reference-Research.md`](docs/Game-Reference-Research.md) |
| A second review, two days later, and a proposed six-phase plan for a tenfold improvement against the portable-harness objective — reach, yield, magnitude, trust, each with a number to move | [`docs/Review-10x-2026-09.md`](docs/Review-10x-2026-09.md) |
| What happened when the model calls were real — four generations on two projects, the records as written, and the seven harness defects they found | [`docs/campaigns/`](docs/campaigns/) |
| How to compare two ways of running the harness — context strategy, memory, retrieval — on the same tasks before changing a default | [`docs/Replay-Bench.md`](docs/Replay-Bench.md) |
| The end-to-end test plan and its results — project selection, all nine labs, a nine-model generation, repair and refine, the curiosity mechanisms — run against a loopback stand-in for the labs, and what still needs real keys | [`docs/Harness-E2E-Test-Plan-2026-09.md`](docs/Harness-E2E-Test-Plan-2026-09.md) |

### Monthly improvements and frontier sweeps (0.5.0)

Option A uses the project's monthly release detector and existing approval policy. Option B is **Actions → Comprehensive sweep → Run workflow** on the default branch. Name a model served by a configured lab, optionally enter a focus, and choose 1–12 improvements (default 8). The planner ranks tasks and records dependencies. Each eligible item goes through the existing implementation, reviewer and project-test loop. The project budget applies per generation; a sweep can fund one planning call plus up to the selected number of generations.

The sweep opens a human-reviewed PR, with a draft when the combined guard or test suite fails. The response, deferred ideas, open questions, pipeline notes and outcomes live under `docs/sweeps/<run>-<attempt>/`. The next sweep reads the latest merged record alongside the project's normal lessons and themes. Run artifacts preserve evidence if publishing the PR fails. Enable “Allow GitHub Actions to create and approve pull requests” in repository settings for the workflow token to open its PR.

**Seats in a sweep (0.5.2).** The model you name is the **chair**: it makes the one planning call. Each planned item is then suggested and implemented by the project's pinned `roles.implement.model` and reviewed by `roles.review.model`, so chairing a sweep with another lab costs that lab one call, not one full-context call per item. Before 0.5.2 the chair also suggested and wrote every item. Tick **chair_implements** when dispatching to get that behaviour back. Projects must re-render `frontier-sweep.yml` (`init.mjs --force`, or copy the input and env line from `harness/templates/sweep.yml.tmpl`) to see the new input; without it, the default (pinned implementer) applies.

**Keeping the implementer seat pinned in the monthly loop.** Set `roles.implement.accept_suggester_edits: false` and a rotating suggester's own edit blocks are ignored: the pinned implementer writes every change. Default `true`.
