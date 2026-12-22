# meegle-cli skill

An agent skill for [Meegle CLI](https://github.com/larksuite/meegle-cli) (Feishu Project / Lark Project). It is meant to sit **on top of the official `meegle` skill**.

The official skill already covers the full command set. This one only records what was learned in real use and is not in `--help` or the official skill:

- when to ask the user first (bulk writes, ambiguous target fields, closing bugs on the verifier's behalf)
- queries return at most 50 rows per page, so counts are wrong unless you paginate
- write discipline: check for duplicates, `--dry-run`, read back after every write
- which errors mean stop rather than retry (`ErrEditFieldNoPermission`, silently dropped writes)
- multi-file attachment fields must be appended one file at a time
- a generic "complete the whole workflow" loop that does not hardcode node keys

No space, people, or field keys are baked in.

## Install

Install the CLI first (this also installs the official `meegle` skill):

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

## Script

```bash
node skills/meegle-cli/scripts/meegle-board.mjs --project <project_key> [--json] [--stale-days 7] [--done "已关闭,已终止"]
```

Lists my to-dos, my open bugs, and open requirements I participate in, with priority and idle days. It paginates every query, reports per-query failures in `errors` (exit code 1) instead of showing 0, and calls the CLI's native binary directly, so it does not open windows when run from an Electron host.

## Known limits

- Field permissions and estimate units were measured in one space; the docs say to trust the actual response.
- "Unfinished" is decided by status names. Spaces with custom terminal states should pass `--done`.

## License

MIT
