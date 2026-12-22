# meegle-cli skill

Lets an AI agent (Claude Code, Cursor, Codex, DSH, and others) work in Feishu Project / Meegle / Lark Project for you. You say what you want in one sentence. The agent uses [Meegle CLI](https://github.com/larksuite/meegle-cli) to query, create, attach documents, move work items through their workflow, and report, and it reads every write back to confirm it.

This skill sits **on top of the official `meegle` skill**. The official skill covers the command set. This one adds the rules you only learn in real use: when to ask you first, how to get complete data, how to keep writes safe, and which errors mean stop.

## Where the manual work goes

Take one requirement from proposal to sign-off. In the web UI you have to:

- **Create it**: pick a template, fill in name, priority, type, and several required custom fields, then add the PM, tech owner, and QA one by one. Miss one required field and the form will not submit.
- **Attach documents**: PRD, design, and test cases live in different fields. Each file is uploaded separately, then opened again to check.
- **Move the workflow**: a typical template has 8 nodes, two of them parallel. Each node is opened and confirmed by hand. If a required role is empty, the node will not move until you go back and add someone.
- **Estimate and schedule**: owner, estimate, start, and end date on every node.
- **Track bugs**: open each bug, read it, fix it, change its state, write a fix note.
- **Weekly report**: open everything that changed this week, note the state, write it up.

No single step is hard. There are just many of them, across many pages, and things get missed. With the agent you state the outcome and it does the clicking and checking.

## What it covers, by lifecycle stage

"Tested" means run against a real space and read back. "Supported" means the CLI has the command but this skill has not verified it in a real space yet.

### Requirements (node flow)

| Stage | You say | The agent | Status |
|---|---|---|---|
| Propose | "Create a P1 requirement: shared daily reports" | Finds required fields and template, checks for a duplicate, creates it with roles, reads it back | Tested |
| Gate | "Pass the intake gate" | Checks the roles the gate needs, asks you who to add if one is empty, confirms the node | Tested |
| Design | "Attach the design doc from my desktop" | Uploads, writes the right field, appends multiple files one at a time, checks names and count | Tested |
| Estimate | "Dev is 4 person-days, starting Monday" | Writes owner, estimate, and dates on the node | Tested |
| Build / test | "Dev is done, hand to QA" | Confirms the dev node, both parallel branches if needed | Tested |
| Ship | "This shipped, close out the workflow" | Lists remaining nodes for your OK, confirms each, checks every node is finished | Tested |
| Roll back | "Send the design back" | Rolls the node back with a reason | Supported |

### Bugs (state flow)

| Stage | You say | The agent | Status |
|---|---|---|---|
| List | "Which of my bugs are open" | Queries my open bugs, all pages, sorted by priority | Tested |
| Understand | "What is this bug about" | Reads description and comments, summarizes repro and expected behavior | Tested |
| Fix | "Fixed this one" | Moves it to "fixed, awaiting verification" and posts root cause and fix as a comment | Tested |
| Close | "Verified, close it" | Does not close on QA's behalf unless you say so explicitly | Supported |
| Report | "File a bug: export truncates content" | Finds required fields, creates it with an assignee | Supported |

### Project and team

| Scenario | You say | The agent | Status |
|---|---|---|---|
| Personal board | "What's on my plate" | To-dos, open requirements, open bugs, with idle days | Tested |
| Stalled work | "What's stuck" | Finds items not updated for N days | Tested |
| Weekly report | "Write this week's report" | Pulls what changed this week, groups by state, counts bugs | Tested |
| Stats | "How many bugs this month, how many closed" | Queries, fetches all pages, counts locally | Tested |
| Overdue | "What's overdue for me" | Lists overdue to-dos with node and schedule | Tested |
| Change history | "Who moved this bug to awaiting verification, and when" | Reads operation records: every state, node, and field change | Tested |
| Workload | "Am I fully booked next week" | Reads a person's schedule or one item's per-node schedule and estimates | Tested |
| Relations | "Which bugs are linked to this requirement" | Reads relation definitions, then lists linked items | Tested |
| Mention | "Tell QA on this item it's ready to test" | Posts a comment mentioning that member | Tested |
| Subtasks | "Split the dev node into three subtasks" | Creates, completes, or rolls back subtasks under a node | Supported |
| Saved view | "Save these requirements as a view for the team" | Creates a fixed view | Supported |

## By role

| Role | Typical use |
|---|---|
| PM | Create requirements, attach PRDs, pass gates, close out the workflow at sign-off |
| Engineer | Attach designs, estimate, move dev nodes, fix bugs with a fix note |
| QA | Attach test cases, list bugs awaiting verification, file bugs |
| Lead | Find stalled and overdue work, read dashboard charts, check workload, trace changes, write weekly reports |

## What it cannot do

These come from platform permissions as measured in one space. Other spaces may differ; the actual response wins.

- Editing description, priority, or the overall schedule after creation returns `ErrEditFieldNoPermission`. The agent posts a comment instead, or asks you to edit in the page.
- Logging actual hours returns success but has no effect. It has to be done in the page.
- Resource library and WBS plans only work in IPD spaces; deliverables only work on deliverable-type items.
- Whether the page displays correctly. The agent can only confirm the API write and read-back.

## Rules the agent follows

- **Asks before bulk or irreversible writes**: 3+ items, closing out a workflow, ambiguous target field, closing a bug for QA.
- **Never guesses keys**: fields, roles, and states are queried from the current space.
- **No duplicates**: checks for an existing item before creating; after a timeout, checks before retrying.
- **Reads back every write**: it does not report "done" without checking.
- **Fetches everything**: pages past the 50-row limit so counts are not short.
- **Stops when it should**: no retrying permission errors; the same error twice goes to you verbatim.

## Install

Install the CLI (this also installs the official `meegle` skill) and log in:

```bash
npx -y @lark-project/meegle@latest install --host project.feishu.cn
meegle auth status        # expect authenticated: true
```

Then install this skill:

```bash
# A. skills installer (the same tool Meegle CLI uses for its own skill)
npx skills add Clint-chan/meegle-cli-skill -g

# B. manual copy
git clone https://github.com/Clint-chan/meegle-cli-skill.git
cp -r meegle-cli-skill/skills/meegle-cli ~/.agents/skills/
```

## Personal defaults, and moving to another agent

This repository intentionally contains no project key, people, team names, or field keys, so a clone is clean anywhere. Your fixed values live in a **gitignored** file next to `SKILL.md`:

```bash
cd ~/.agents/skills/meegle-cli
cp LOCAL.example.md LOCAL.md    # fill in space, user keys, roles, field keys, node order, report style
```

With `LOCAL.md` present the agent uses those defaults instead of asking; without it everything is discovered at runtime. See [references/personalize.md](skills/meegle-cli/references/personalize.md) for how to obtain each value and how to install this skill into harnesses that only support `AGENTS.md` / `CLAUDE.md`, or have no filesystem access.

## Board script

Export a personal board without the agent:

```bash
node skills/meegle-cli/scripts/meegle-board.mjs --project <project_key> [--json] [--stale-days 7] [--done "已关闭,已终止"]
```

It fetches all pages, reports per-query failures (exit code 1) instead of showing 0, and does not open windows when run from an Electron host. Pass `--done` if your space uses different terminal state names.

## License

MIT
