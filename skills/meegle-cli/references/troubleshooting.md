# 排障：错误 → 动作

| 报错片段 | 含义 | 动作 |
|---|---|---|
| `attr label not found` / `attribute not found` | 字段 key 或角色名在该空间/类型不存在 | 重新 `meta-fields` / `meta-roles`，用返回里的真实 key 与 role_name |
| `available roles: '__创建人', '__处理人'` | 用了想当然的角色名 | 只用报错里列出的角色名 |
| `Internal % and _ characters must be escaped` | MQL `LIKE` 模式内部有 `%`/`_` | 一个模式只留首尾 `%`；多个关键词拆成多个 `OR LIKE` |
| `semantic error … participate_persons()` | 函数位置不对 | `participate_persons()` 只能作 `get_node_attribute()` 第二参；全量参与人用 `all_participate_persons()` |
| `ErrRoleRequired：角色X必填` | 节点流转需要角色在位 | 先 `role-operate` 补角色，再重试流转 |
| `ErrEditFieldNoPermission：无权编辑"X"` | 当前空间或账号不允许 API 改该字段 | 改用评论或页面手填，**别重试** |
| `need STRING type, but got: LIST` | `field_value` 直接传了数组 | 先 `JSON.stringify` |
| `cannot unmarshal array into Go value of type pkg.requiredFile` | 文件数组多包了一层 | 用单层 `[{...}]` |
| `arguments.fields[0] must be object, got array` | `fields` 被包成二维 | `[{field_key,field_value}, …]` |
| `Files failed on the 'unique' tag` | 一次写了多个文件 | 改为逐个追加 |
| `projectKey is empty` | `workitem get` 没带 `--project-key` | 补上项目 key |
| `unclosed quote` / MQL 语法错误 | 引用被 shell 吃掉或引号不配对 | 先写文件再 `--input-file`，或改单引号字符串 |
| 命令成功但结果为空 | 被终止/归档机制过滤，或条件过窄 | 放宽条件；查已终止需 `--features '{"FindAborted":"true"}'` |
| 结果正好 50 条 | 被单页上限截断 | 看 `list[0].count`，用 `session_id` 翻页 |
| `Work-hour registration is not enabled` | 该类型未开工时登记 | 直接告知用户平台限制 |
| `ErrApiNotFound` / `not entitled` | 该空间未开通对应能力（WBS、AI handoff 等） | 查 `meta-types` 的开关字段；不可用就换方案 |
| 上传成功但回读为空 | 没写进字段，只上传了 | 走「写字段 + 回读验收」三步 |
| 页面显示「未授权 / unauthorized」 | 要么 CLI 未登录，要么自建路由鉴权写错 | `meegle auth status` → 重新 `auth login` |

## 排查顺序

1. `meegle auth status` —— 排除未登录/过期。
2. `meegle config show` —— 确认 host 与 profile（飞书 / Lark 是两个数据源）。
3. 用 `--dry-run` 看归一化后的请求是否符合预期。
4. 单条最小命令复现（`workitem get` 不带 `--fields`）。
5. 再查 `meta-fields` / `meta-roles` 对齐真实 key。

## 不要做的事

- 不因为一次失败就换一种完全不同的调用方式硬试；先读错误里的 `Context`，它通常直接点名问题字段。
- 不在没回读的情况下宣称"已写入/已流转/已完成"。
- 不把 API 成功当作用户可见效果（页面布局、权限生效需要另行确认）。
