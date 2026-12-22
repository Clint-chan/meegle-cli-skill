---
name: meegle-cli
description: |
  Meegle CLI（飞书项目 / Lark Project）的实战补充层：写操作前的探测、写后回读验收、查询翻页取全、附件挂载、"点掉流程"批量流转、权限类报错的停止条件。与官方 meegle 技能配合使用，命令全集仍以官方技能和 --help 为准。Use when performing Meegle CLI write operations (create, update, upload attachment, transition nodes/states), when a query must return complete results beyond 50 rows, or when a Meegle CLI call fails with ErrEditFieldNoPermission, ErrRoleRequired, unique, or MQL escape errors.
---

# Meegle CLI 实战补充

本技能只写**模型从 `--help` 和官方 `meegle` 技能里拿不到、实际踩过才知道的东西**。命令参数以 `meegle <group> <cmd> --help` 为准。

不含任何空间、人员、字段 key。凡是带 `<尖括号>` 的值，都要在当前空间现场探测。

## 1. 每次会话先做

**先看本技能目录下有没有 `LOCAL.md`**。有就先读它：里面是本机的空间、人员、字段 key、节点顺序、汇报口径等默认值。用户没主动说的，用 `LOCAL.md` 的值，不要反问；用户明确说了的，以用户为准。没有 `LOCAL.md` 就按下面现场探测。

怎么建 `LOCAL.md` 见 [references/personalize.md](references/personalize.md)。

```bash
meegle auth status --format json   # 要 authenticated=true；记下 host
```

- `host` 决定数据源（`project.feishu.cn` 与 `meegle.com` 互不相通）。拼链接、跨空间引用都用这里的 host，不要写死。
- 用户贴了链接：`meegle url decode --url "<链接>"` 拿 project_key / 类型 / ID，别自己解析 URL。
- 不知道 project_key：`meegle project search --format json`。

## 2. 什么时候必须先问用户

- 要写入的字段有**多个候选**（例如好几个附件字段），且用户没有点名。
- 批量写：一次要动 **3 个以上**工作项，或要把节点一路推到终态。先列清单，确认后再执行。
- 要改别人负责的工作项的角色、状态。
- 缺陷要流转到「已关闭 / 验证通过」这类**验证方**的状态。修复方默认只推到「已修复待验证」。

其余情况按下面的默认路径直接做，并说明你的假设。

## 3. 查询：必须取全

`workitem query` 单页最多 50 条，`LIMIT` 只截断。**`list[0].count` 大于已拿到的行数时，必须翻页**，否则统计结论就是错的：

```bash
# 第 1 页：返回 session_id 和 list[0].count
meegle workitem query --project-key <pk> --mql "<SQL>" --format json
# 第 N 页：只传 session_id 和分页参数，不要再传 --mql（否则按新查询执行）
meegle workitem query --project-key <pk> --session-id <sid> \
  --group-pagination-list '{"group_id":"1","page_num":2}' --format json
```

`mywork todo` 同理：返回 `total` 和 `session_id`，用 `--page-num N --session-id <sid>` 翻页。它默认只查「进行中」，要全部得加 `--todo-scope all`。

「未完成」不要靠客户端去掉若干中文状态名来判断，状态名因空间而异。优先在 MQL 里过滤：

- 节点流（需求）：`in_progress_nodes_name() is not null`
- 状态流（缺陷）：先 `meta-fields` 查 `work_item_status` 的选项，再写 `` `work_item_status` NOT IN ('<终态1>','<终态2>') ``

MQL 的易错写法见 [references/mql.md](references/mql.md)。

## 4. 写操作的通用纪律

1. **先探测**：`meta-create-fields`（必填项）、`meta-fields`（字段 key 与选项 ID）、`meta-roles`（角色 key）。不要沿用别的空间的 key。
2. **防重复**：创建前用 `name LIKE '%<标题关键词>%'` 查一次，已有同名工作项就先问。创建超时后**不要直接重试**，先查是否已经建成。
3. **先演练**：复杂请求先加 `--dry-run` 看归一化后的请求体。
4. **写后必回读**：用 `workitem get --fields <key>` 或 `workflow get-node` 回读并核对。没回读就不能说"已完成"。
5. **只报事实**：结论写「API 写入并回读成功」。页面是否可见，要用户另行确认。

## 5. 遇到这些错误就停

| 报错 | 含义 | 动作 |
|---|---|---|
| `ErrEditFieldNoPermission` | 当前账号或空间配置不允许 API 改这个字段 | **不要换写法重试**。改用 `comment add` 补充内容，或请用户在页面改 |
| 写入返回 success，回读却为空 | 平台静默丢弃（`actual_work_time` 就是这样） | 停止，如实告知 |
| `ErrRoleRequired` / `角色X必填` | 流转或创建要求角色在位 | 用 `meta-roles` 查角色 key，补上后重试**一次** |
| `Files failed on the 'unique' tag` | 一次写了多个文件 | 改为逐个追加，见 [references/documents.md](references/documents.md) |
| `Internal % and _ characters must be escaped` | `LIKE` 模式中间有 `%` 或 `_` | 拆成多个 `OR ... LIKE`，或写成 `\%`、`\_` |
| 同一个错误连续出现 2 次 | 不是写法问题 | 停下来把错误原文给用户 |

更多错误见 [references/troubleshooting.md](references/troubleshooting.md)。

## 6. 常见任务的最短路径

| 任务 | 路径 | 细节 |
|---|---|---|
| 建工作项 | 探测必填 → 查重 → `--dry-run` → `create`（角色经 `role_owners` 一起传）→ 回读 | [fields-and-roles.md](references/fields-and-roles.md) |
| 挂文档 | 选字段 → `attachment +upload` → 写字段 → 回读文件名与数量 | [documents.md](references/documents.md) |
| 点掉流程 / 已上线 | 循环：`get-node` 取 `doing` 节点 → 逐个 `confirm` → 直到没有 `doing` | [workflow.md](references/workflow.md) |
| 缺陷改完了 | `list-state-transitions` 拿 transition id → `transition-state` → 回读状态 | [workflow.md](references/workflow.md) |
| 看我的工作 | 跑 `scripts/meegle-board.mjs`，或按第 3 节自己翻页取全 | 见第 7 节 |
| 写周报 | 用 `mywork todo --action done` 的完成时间、`list-op-records` 的状态变更取本周数据，再按用户给的格式写 | [capabilities.md](references/capabilities.md) |
| 统计 / 排期 / 关联 / 子任务 | MQL 不支持聚合，优先读团队已有的图表；排期看 `workhour list-schedule` | [capabilities.md](references/capabilities.md) |

节点流和状态流的命令不能混用。`workitem get` 返回的 `work_item_mod` 会告诉你是哪一种。

`--auto-paginate` 对 `mywork todo` 和 `workitem query` 实测不生效（只返回第 1 页），这两个命令要按第 3 节手动翻页。

## 7. 随附脚本

```bash
node scripts/meegle-board.mjs --project <pk>            # 文本看板
node scripts/meegle-board.mjs --project <pk> --json     # 结构化输出
```

脚本会翻页取全，拿当前 host 拼链接，并把每类查询的失败写进 `errors`，不会静默显示 0。终态判断默认按常见状态名匹配；空间的状态名不同时，用 `--done "已关闭,已终止"` 覆盖。

从 Electron 宿主（例如 DSH Desktop）调用 CLI 时，直接用 `process.execPath` 跑 `.js` 会弹出窗口。脚本会直接调用 CLI 包里的原生二进制，避开这个问题，原因见 [references/commands.md](references/commands.md)。
