# MQL 速查

## 语句形态

```sql
SELECT 字段列表 FROM `<project_key>`.<类型> [WHERE 条件] [ORDER BY 字段 [ASC|DESC]] [LIMIT n]
```

- 字段、表名用**反引号**；字符串值用**单引号**（中文也一样）。
- `FROM` 必须两段完整：`` `<pk>`.`story` ``。
- 单次最多 50 条；`LIMIT` 只截断不翻页。`list[0].count` 是命中总数，超过 50 就要翻页（见 SKILL.md 第 3 节）。
- 不支持 `SELECT *`、字段之间比较、多表 `FROM`。
- 聚合语法受限：`count(...)`、`COUNT(*)` 实测报语义或语法错误。要统计就拉明细后在本地计数。

## 常用条件

```sql
-- 我（MQL 内置函数，不是字段）
array_contains(`current_status_operator`, current_login_user())
array_contains(all_participate_persons(), current_login_user())   -- 全量参与人
array_contains(participate_persons(), ...)                        -- ❌ 只能作 get_node_attribute 第二参

-- 状态/优先级用 options 的 label 或 <id:option_id>
`work_item_status` != '<已关闭 label>'
`work_item_status` NOT IN ('<终态1 label>','<终态2 label>')
`priority` = 'P0'

-- 节点流工作项"未完成"：还有进行中的节点
in_progress_nodes_name() is not null

-- 时间
RELATIVE_DATETIME_LT(`<日期字段>`, 'today')
`updated_at` >= '2026-12-01'

-- 名称
`name` LIKE '%关键词%'
`name` LIKE '%关键词1%' OR `name` LIKE '%关键词2%'
```

## 日期与类型

| 字段类型 | 写法 |
|---|---|
| date | `'2026-12-01'`（必须加引号，裸日期会被当减法） |
| datetime / schedule | `'2026-12-01T10:00:00+08:00'` |
| 人员 | `'<id:user_key>'`（裸 userkey 可能被当姓名解析） |
| 多值 | 元组 `('a','b')`，配 `IN` / `array_contains` |

## 易错点

| 写法 | 结果 | 正确做法 |
|---|---|---|
| `LIKE '%存档%排序%'` | `Internal % and _ characters must be escaped` | 一个模式只保留首尾 `%`，多个词拆成多个 `OR ... LIKE` |
| `LIKE '%test_case%'` | 同上（`_` 被当通配符） | `LIKE '%test\_case%'` |
| `currentUser()` / `status` / `state_key` | 报错或空 | `current_login_user()` / `work_item_status` |
| `SELECT *` | 不支持 | 显式列字段 |
| 用状态 label 判断「已终止」 | 不可靠 | `` `abort_reason` IS NOT NULL `` + `--features '{"FindAborted":"true"}'` |

## 返回结构

```json
{ "data": { "1": [ { "moql_field_list": [ { "key": "name", "value": {"string_value": "..."}, "value_type": "string_value" } ] } ] },
  "list": [ { "count": 12 } ] }
```

解析时按 `data.*[].moql_field_list[]` 逐项取 `value_type` → `value`，不要假设字段顺序。
`list[0].count` 是命中总数。
