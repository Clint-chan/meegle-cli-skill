# 个人默认值与跨 harness 迁移

本技能故意不含任何空间、人员、字段 key。你的个人默认值放在同目录的 `LOCAL.md` 里。

```
skills/meegle-cli/
├── SKILL.md            # 公开
├── LOCAL.md            # ← 你的，被 .gitignore 忽略，不入库
├── LOCAL.example.md    # 公开模板
└── references/ ...
```

## 为什么要拆成两层

- 公开仓库可以放心分发、给别人用、随便 fork。
- 你的空间、人名、字段 key 不会因为一次 `git push` 泄漏。
- 换机器、换 Agent 时，只要带上这一个文件。

## 怎么建

```bash
cd ~/.agents/skills/meegle-cli
cp LOCAL.example.md LOCAL.md
# 编辑 LOCAL.md，把 <...> 换成真实值
```

值从哪来：

| 要填的 | 怎么拿到 |
|---|---|
| project_key | `meegle project search --format json` |
| 自己的 user_key | `meegle user me --format json` |
| 别人的 user_key | `meegle user search --project-key <pk> --user-keys "<姓名>"` |
| 字段 key | `meegle workitem meta-fields --project-key <pk> --work-item-type <t> --page-num 1 --format json` |
| 模板 / 优先级 | `meegle workitem meta-create-fields --project-key <pk> --work-item-type <t> --format json` |
| 角色 key | `meegle workitem meta-roles --project-key <pk> --work-item-type <t> --page-num 1 --format json` |
| 节点 key 与顺序 | `meegle workflow get-node --work-item-id <id> --project-key <pk> --node-id-list '["_all"]' --format json` |
| 状态名 | `meegle workitem meta-fields` 里 `work_item_status` 的 `option[].option_name` |

填完先验证一次：让 Agent 用 `LOCAL.md` 里的值跑一个只读查询（例如「我有哪些逾期的」），对得上再依赖它。

## 换一个 harness 怎么用

技能就是几个 markdown 文件，任何能读指令的 Agent 都能用。按目标选一种：

### 支持 `~/.agents/skills/` 约定的（Claude Code、Cursor、Codex、DSH 等）

```bash
git clone https://github.com/Clint-chan/meegle-cli-skill.git
cp -r meegle-cli-skill/skills/meegle-cli ~/.agents/skills/
cp <你的 LOCAL.md 备份> ~/.agents/skills/meegle-cli/LOCAL.md
```

或者用安装器（它只装公开部分，`LOCAL.md` 要自己补）：

```bash
npx skills add Clint-chan/meegle-cli-skill -g
```

### 只支持项目级指令文件的（在仓库里放 `AGENTS.md` / `CLAUDE.md` / `.cursorrules`）

不要复制 skill 内容，指向它即可：

```markdown
## 飞书项目 / Meegle 操作

处理飞书项目相关任务前，先读：
- `~/.agents/skills/meegle-cli/SKILL.md`（通用规则）
- `~/.agents/skills/meegle-cli/LOCAL.md`（本机默认值）

命令全集见官方 `meegle` 技能，参数以 `meegle <group> <cmd> --help` 为准。
```

### 只有一次性对话、没有文件系统访问

把 `SKILL.md` 和 `LOCAL.md` 的内容直接粘进系统提示或首条消息。只粘 `SKILL.md` 也能用，只是每次都要探测空间和字段。

## 备份 `LOCAL.md`

它不在公开仓库，所以要单独备份。推荐放一个私有仓库，换机器时拉下来：

```bash
# 私有仓库，只放这一个文件
git init meegle-local && cp ~/.agents/skills/meegle-cli/LOCAL.md meegle-local/
```

## 和单独的个人技能怎么取舍

如果你已经有一份"个人默认"技能（例如 `linker-meegle`），两条路选一条，不要同时维护：

- **用 `LOCAL.md`**：一份通用技能 + 一份本机私有文件，最少重复。
- **用独立技能**：个人默认单独成一个技能，触发词自己独立，适合有多个空间、需要按场景切换的情况。

两边都写会让同一件事有两个来源，改一处忘一处。
