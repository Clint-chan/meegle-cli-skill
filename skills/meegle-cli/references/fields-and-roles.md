# 字段与角色

## 字段值格式（`field_value` 一律是 STRING）

| 字段类型 | 写法 |
|---|---|
| text / multi_text | 直接字符串；**Markdown 会原样保存并渲染** |
| select / radio | `option_id` 字符串（来自 `meta-fields.options[].option_id`） |
| multi-select | stringified 数组 `'["a","b"]'` |
| number | `"3"`（字符串形式） |
| date | `"2026-12-22"`；schedule 用毫秒时间戳 |
| user / multi-user | `'["<user_key>"]'` |
| role_owners（仅创建） | `'[{"role":"<role_id>","owners":["<user_key>"]}]'` |
| multi-file | `'[{"name":"…","type":"…","size":"…","fileToken":"…"}]'` |
| 关联工作项 | 一般传 ID 字符串；类型校验失败时数字/字符串切换重试 |

数组/对象**必须先 `JSON.stringify`**，否则报 `need STRING type, but got: LIST`。

## 创建时必填

```bash
meegle workitem meta-create-fields --project-key <pk> --work-item-type <type> --format json
```

返回 `FieldConfList[].is_required = 1` 的就是必填（常见：名称、优先级、模板/需求类型、描述、几个自定义单选/多选）。
缺一个就被拒，报错里会指出字段名。

**角色也可能是创建必填**：若报 `角色X必填`，把角色塞进 `fields` 的 `role_owners`：

```json
{"field_key":"role_owners","field_value":"[{\"role\":\"leader\",\"owners\":[\"<user_key>\"]},{\"role\":\"pm\",\"owners\":[\"<user_key>\"]}]"}
```

## 角色

角色不是普通字段，只能通过 `role-operate` 改（创建时除外）：

```bash
meegle workitem update --work-item-id <id> --project-key <pk> \
  --role-operate '[{"op":"add","role_key":"qa","user_keys":["<user_key>"]},
                   {"op":"remove","role_key":"leader","user_keys":["<user_key_old>"]}]'
```

- `role_key` 来自 `meta-roles`；系统角色常见 `pm` / `leader` / `rd_owner` / `qa` / `operator` / `reporter`。
- 想**控制角色内顺序**：先 `remove` 再 `add`，`user_keys` 里的顺序就是展示顺序。
- 一次可传多个 op，顺序执行。

## 估分 / 排期 / 工时

| 项 | 写法 | 说明 |
|---|---|---|
| 节点估分 | `workflow update-node --node-schedule '{...,"points":N}'` | ✅ 可写 |
| 节点排期 | 同上 `estimate_start_date` / `estimate_end_date`（毫秒） | ✅ 可写；平台按小时取整 |
| 工作项总排期 | `workitem update --fields '[{"field_key":"schedule","field_value":"[startMs,endMs]"}]'` | ⚠️ 常报 `无权编辑"排期"` |
| 实际工时 | `actual_work_time` | ❌ 假成功（返回 success、回读 null），只能页面登记 |

**估分口径**：多数空间把 `points` 当**人天**（界面上「估分 8」显示为「8 人天」）。
单人一个「方案→测试」的合理量级：方案 1 / 开发 3~5 / QA用例 1~3 / QA测试 1~3。
上生产前先看同空间在跑工作项的既有填法，跟着走，别按故事点的直觉给 8、13。

## 字段读写权限（实测口径）

| 字段 | 可写 |
|---|---|
| 节点估分 / 节点排期 / 角色 / 附件字段 / 评论 | ✅ |
| 需求描述 `description`、优先级 `priority`、工作项总排期 `schedule` | ❌ 常见 `ErrEditFieldNoPermission`，只有创建时可写 |
| 实际工时 `actual_work_time` | ❌ |

遇到 `ErrEditFieldNoPermission` **不要换写法重试**：改用评论补充内容，或提示用户在页面修改。
