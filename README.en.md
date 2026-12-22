# meegle-cli skill

A **space-agnostic** agent skill for Feishu Project / Meegle / Lark Project, driven by
[Meegle CLI](https://github.com/larksuite/meegle-cli).

No personal defaults baked in — no hardcoded `project_key`, people, or field keys. Every fact is
discovered at runtime through `project search`, `meta-fields`, and `meta-roles`.

## What it covers

| Task | Coverage |
|---|---|
| "What am I working on?" | to-dos + open requirements + open bugs, with priority and idle days |
| "Create a requirement / bug" | discover required fields, templates, roles; create in one shot |
| "Attach this document" | route to PRD / detailed design / attachment fields; append multi-file one by one; verify by reading back |
| "Click through the workflow" | node-flow: confirm every remaining node; bug state-flow: advance via transition id |
| "Write my weekly report" | pull the week's data, group by status, normalise wording |
| Error recovery | 20+ observed errors mapped to actions |

## Layout

```
skills/meegle-cli/
├── SKILL.md                  # entry point (frontmatter + workflows)
├── references/               # commands, MQL, workflow, documents, fields, troubleshooting
└── scripts/meegle-board.mjs  # zero-dependency board exporter
```

The `skills/` level exists so installers that scan `skills/*` (the Meegle CLI skill installer does)
can pick it up.

## Install

```bash
git clone https://github.com/Clint-chan/meegle-cli-skill.git
cp -r meegle-cli-skill/skills/meegle-cli ~/.agents/skills/
```

Or point any installer at this repository — it will find `skills/meegle-cli`.
You can also skip installation and tell the agent to follow `skills/meegle-cli/SKILL.md` directly.

## Requirements

```bash
npx -y @lark-project/meegle@latest install --host project.feishu.cn
meegle auth status
```

## Script

```bash
node skills/meegle-cli/scripts/meegle-board.mjs --project <project_key> [--json] [--stale-days 7]
```

The script prefers a real `node` binary (so an Electron host never flashes console windows) and
disables the CLI's telemetry and update checks.

## Conventions

- **Discover before writing** — field keys, role names and enums come from `meta-*`.
- **Read back after writing** — attachments verified by name and count; transitions verified by node/state.
- **Do not retry unwritable fields** — `description`, `priority`, item-level schedule and `actual_work_time` are often read-only over the API.
- **API success is not UI success** — say "written and verified via API", not "visible on the page".

## License

MIT
