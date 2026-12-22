# 扩展能力：实测结果与用法

本文对照官方 CLI README 的 16 个业务域，记录主线（建、挂、流转、查）之外的能力在真实空间里的表现。

标记含义：

- ✅ 实测：只读命令已在真实空间跑通，并核对了返回结构。
- 🧪 仅演练：写命令只跑过 `--dry-run`，请求体正确，但没有真正写入。
- ⛔ 空间相关：命令存在，但依赖空间开通的能力，没开通时会直接报错。

## 一览

| 能力 | 命令 | 状态 | 用途 |
|---|---|---|---|
| 已办 / 逾期 / 本周 | `mywork todo --action done\|overdue\|this_week` | ✅ | 周报取数、逾期提醒、本周排期 |
| 批量读详情 | `workitem +batch-get` | ✅ | 一次读多条，替代循环 `get` |
| 操作记录 | `workitem list-op-records` | ✅ | 谁在什么时候改了状态、节点、字段 |
| 节点字段配置 | `workflow meta-node-fields` | ✅ | 写节点字段前查 key |
| 评论列表 | `comment list` | ✅ | 读修复说明、讨论记录 |
| 评论并通知 | `comment add --notify-user-list` | 🧪 | 通知指定成员 |
| 人员排期 | `workhour list-schedule --user-keys` | ✅ | 看某人在时间段内的节点排期和估分 |
| 工作项排期 | `workhour list-schedule --work-item-id` | ✅ | 看一个需求每个节点的排期、估分、负责人 |
| 工时登记记录 | `workhour list-records` | ⛔ | 类型未开工时登记时返回提示文字 |
| 关系定义 | `relation meta-definitions` | ✅ | 查空间里有哪些关联关系及其 id |
| 关联工作项 | `relation list --relation-id` | ✅ | 查一个需求关联的缺陷、版本等 |
| 视图 | `view search` / `view get` | ✅ | 按团队已有视图取数 |
| 图表 | `chart list` / `chart get` | ✅ | 直接拿聚合数字（MQL 不支持聚合） |
| 固定视图 | `view create-fixed` | 🧪 | 把一批工作项存成视图分享 |
| 子任务 | `subtask update --action create\|confirm\|rollback` | 🧪 | 在节点下拆子任务 |
| 团队 | `team list` / `team list-members` | ✅ | 团队成员（只返回 user_key） |
| 当前用户 | `user me` | ✅ | 拿自己的 user_key |
| 链接解析 | `url decode` | ✅ | 用户贴的链接 → project_key / 类型 / ID |
| 交付物 | `deliverable list` | ⛔ | 只对交付物类型的工作项有效 |
| 资源库 / WBS | `resource *` / `wbs *` | ⛔ | 只在 IPD 空间可用，否则报 `ErrNotIPDProject` |
| AI 助手接力 | `ai-handoff *` | 不适配 | 生成飞书项目内置 AI 的链接，与外部 Agent 的场景重复 |

## 用法与实测细节

### 周报：用记录取数，不要靠记忆

三个来源，从准到粗：

```bash
# 1) 已办：每条带 finish_time 和完成的节点名，按时间筛出本周
meegle mywork todo --action done --page-num 1 --format json
#   list[].finish_time.finish_time = "2026-12-22 14:39"
#   list[].node_info.node_name      = 完成的节点
#   注意：按节点计数，一个需求本周点了 4 个节点就有 4 条，汇总前按 work_item_id 去重

# 2) MQL：本周有变动的需求 / 本周进入某状态的缺陷
#   RELATIVE_DATETIME_EQ(`updated_at`, 'current_week')
#   status_time('<状态名>') between '<周一>' and '<周日>'

# 3) 操作记录：精确到"谁把状态从 A 改成 B"
meegle workitem list-op-records --project-key <pk> --work-item-id <id> \
  --op-record-module work_item_mod --start <毫秒> --end <毫秒> --format json
#   op_records[].object_property = "workitem_status" 时，old/new 是状态 key
#   operation_time 是毫秒时间戳；每页 20 条，用 --start-from <上页 start_from> 翻页
```

`list-op-records` 的实测细节：

- `total` 返回 0，但 `has_more` 为 true。判断还有没有下一页时看 `has_more`，不要看 `total`。
- `--start` 和 `--end` 必须一起传，只传一个会报错。
- 相邻两页的记录可能有相同的 `operation_time`（同一次操作产生多条记录），这不代表重复，不要按时间去重。

### 统计：用图表拿聚合

MQL 不支持 `count` 和 `GROUP BY`。团队已经建了度量图表时，直接读图表更快更准：

```bash
meegle view search --project-key <pk> --key-word "<关键词>" --view-scope <type> --format json
meegle chart list --project-key <pk> --view-id <view_id> --format json   # view_id 必填
meegle chart get  --project-key <pk> --chart-id <chart_id> --format json
#   Data.chart_data_list[][] = {dim: {"0": "P0"}, value: {"0": "97"}}
```

没有现成图表时，按 SKILL.md 第 3 节翻页取全，再在本地计数。

### 排期与负载

```bash
# 某人在时间段内的排期（最多 3 人，跨度不超过 2 个月，日期格式 2006-01-02）
meegle workhour list-schedule --project-key <pk> --user-keys <user_key> \
  --start-time <开始日期> --end-time <结束日期> --format json
#   user_workload_list[].tasks[] = 节点名、起止时间、duration、所属工作项

# 一个工作项每个节点的排期、估分、负责人
meegle workhour list-schedule --project-key <pk> --work-item-id <id> --format json
#   instance_workload.nodes[] = state_name、time、total_score、user_workload_list
```

适合在填估分前看同类需求的既有填法，或检查某人下周是否排满。

### 关联工作项

```bash
meegle relation meta-definitions --project-key <pk> --format json   # 拿 relation id
meegle relation list --project-key <pk> --work-item-id <id> --relation-id <id> --format json
```

`--help` 里 `--relation-id` 标为可选，实测不传会报 `relation_id is required`。

### 评论通知与 @ 人

```bash
meegle user search --project-key <pk> --user-keys "<姓名或 user_key>" --format json
#   返回 user_key 和 lark_user_id，两者用途不同

meegle comment add --project-key <pk> --work-item-id <id> \
  --content "<正文>" --notify-user-list <user_key> --notify-user-type user_key
```

- 只发通知：用 `--notify-user-list`，填 **user_key**。
- 正文里显示 @：写成 `@张三<!-- mention:{"id":"lark_user_id_<lark_user_id>","cn_name":"张三","blockType":"AT_USER_BLOCK"} -->`，这里用的是 **lark_user_id**。

发评论会通知到人，属于对外动作，发之前让用户确认内容和接收人。

### 子任务与固定视图

这两类只跑过 `--dry-run`：

```bash
meegle subtask update --action create --project-key <pk> --work-item-id <id> \
  --node-id <node_key> --fields '[{"field_key":"name","field_value":"<子任务名>"}]'

meegle view create-fixed --project-key <pk> --work-item-type <type> \
  --name "<视图名>" --work-item-id-list <id1>,<id2>
```

第一次真实使用时，先建一条，回读确认，再批量建。

## 和官方 README 说法不一致的地方

| 官方说法 | 实测 |
|---|---|
| `--auto-paginate` 自动拉取并合并所有页 | `mywork todo`（224 条）和 `workitem query`（134 条）都只返回第 1 页的 50 条。这两个命令要手动翻页 |
| `relation list` 的 `--relation-id` 可选 | 必填 |
| `list-op-records` 返回 `total` | `total` 为 0，以 `has_more` 判断翻页 |

## 排查"返回成功但没生效"

加 `--envelope`，输出变成 `{data, meta, error}`，`meta.logid` 是这次请求的日志 ID。把 logid 和命令一起交给用户，用于向平台反馈。
