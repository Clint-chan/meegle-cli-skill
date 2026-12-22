---
name: meegle-cli
description: |
  飞书项目（Meegle / Lark Project）通用 CLI 工作流：探测空间、查询我的工作项与待办、按 MQL 检索、创建工作项、挂载文档、流转节点流与状态流、生成周报。不绑定任何具体空间或个人默认值，首次使用时现场探测。Use when the user works with 飞书项目 / Meegle / Lark Project: query or create work items, upload attachments, transition workflow nodes or bug states, search with MQL, or write a weekly report. 关键词：飞书项目、meegle、meego、工作项、需求、缺陷、待办、节点流转、状态流转、MQL、周报。
---

# Meegle CLI 通用工作流

一套**与空间无关**的飞书项目操作流程。所有命令都经 [Meegle CLI](https://github.com/larksuite/meegle-cli) 执行，
不依赖具体 project_key、人员或字段配置——这些一律**现场探测**。

> 本技能不含个人默认值。如果你有固定空间/角色约定，另建一层「个人默认」技能叠加在上面。

---

## 0. 前置检查

```bash
meegle auth status --format json        # {"authenticated": true, "host": "..."}
```

未登录：`meegle auth login --device-code`（把 URL 和授权码给用户，等他在浏览器完成）。

`host` 常见两种：`project.feishu.cn`（飞书）与 `meegle.com`（Lark）。**不同 host 是两个数据源**，别混。

## 1. 先探测，别硬编码

每次接触一个新空间/新类型，按这个顺序拿事实，禁止凭经验写死：

```bash
meegle project search --format json                                  # 空间名 → project_key
meegle workitem meta-types --project-key <pk> --format json          # 有哪些类型（story/issue/…）
meegle workitem meta-fields --project-key <pk> --work-item-type <t> --page-num 1 --format json
meegle workitem meta-roles  --project-key <pk> --work-item-type <t> --page-num 1 --format json
meegle user search --project-key <pk> --user-keys "张三" --format json  # 人名 → user_key
```

三条硬规矩：

1. **枚举值（状态、优先级、模板）必须来自 `meta-fields` 的 `options[].option_id`**，不要写「进行中」「已完成」这类中文label，空间之间不一样。
2. **角色名必须来自 `meta-roles`**，`__报告人` 这类想当然的名字会报 `attr label not found`。
3. `meta-fields` 必带 `--page-num`；`--field-keys a,b,c` 多值不生效，一次查一个 key。

## 2. 查询：三种入口

| 目的 | 命令 |
|---|---|
| 我的待办（最省事） | `meegle mywork todo --action todo --page-num 1 --format json` |
| 结构化检索 | `meegle workitem query --project-key <pk> --mql "<SQL>" --format json` |
| 单条详情 | `meegle workitem get --project-key <pk> --work-item-id <id> --fields "<key1>,<key2>" --format json` |

MQL 常用形态（注意反引号包字段、单引号包值、LIMIT ≤50）：

```sql
-- 我作为当前处理人的未完成缺陷
SELECT `work_item_id`, `name`, `work_item_status`, `priority`, `updated_at`
FROM `<pk>`.`issue`
WHERE array_contains(`current_status_operator`, current_login_user())
ORDER BY `updated_at` DESC LIMIT 50

-- 我参与的需求
SELECT `work_item_id`, `name`, `work_item_status`
FROM `<pk>`.`story`
WHERE array_contains(all_participate_persons(), current_login_user())
ORDER BY `updated_at` DESC LIMIT 50
```

完整语法与坑见 [references/mql.md](references/mql.md)。

## 3. 创建工作项

```bash
meegle workitem create --project-key <pk> --work-item-type <type> \
  --params '<JSON>' --format json
```

- 先跑 `workitem meta-create-fields` 拿**必填字段**，缺一个就会被拒。
- `field_value` 协议层是 **STRING**：标量直接字符串化，数组/对象先 `JSON.stringify`。
- **角色在创建时要通过 `role_owners` 一起传**（部分模板的「技术负责人」是创建必填）：
  `[{"role":"<role_id>","owners":["<user_key>"]}]`。
- 先 `--dry-run` 看归一化后的请求，再真执行。

详见 [references/commands.md](references/commands.md)、[references/fields-and-roles.md](references/fields-and-roles.md)。

## 4. 挂文档

三处字段别混用：

| 内容 | 常见字段 |
|---|---|
| PRD / 产品需求说明 | `PRD文档` |
| 技术方案 / 设计 / 集成方案 | `详细设计文档` |
| 原型、参考资料、原始文件 | `附件上传` |
| 测试用例 | `用例文档` |

```bash
# 1) 上传拿 token（15 = 工作项附件字段）
meegle attachment +upload "<本地路径>" --resource-type 15 \
  --project-key <pk> --work-item-id <id> --field-key <field_key> \
  --content-type "text/markdown" --format json
# 2) 用返回的 name/size/mime_type/file_token 组装 field_value 写字段
# 3) workitem get 回读该字段，按文件名与数量验收
```

**多文件必须逐个追加**：一次写两个会触发 `unique` 校验；追加时先回读现有数组、原样保留每项的 `uid/url`，再 push 新项。
详见 [references/documents.md](references/documents.md)。

## 5. 流转

两种流，**不能混用命令**：

| 类型 | 特征 | 命令 |
|---|---|---|
| 节点流（通常是需求 story） | 有「需求准入 / 技术方案 / 开发自测 / QA Test / 上线完成…」 | `workflow get-node` + `workflow transition` |
| 状态流（通常是缺陷 issue） | 状态是「新提交 / 已修复待验证 / 验证通过 / 已关闭…」 | `workflow list-state-transitions` + `workflow transition-state` |

```bash
# 节点流：先查节点与状态，再逐个 confirm
meegle workflow get-node --work-item-id <id> --project-key <pk> \
  --node-id-list '["_all"]' --format json
meegle workflow transition --work-item-id <id> --project-key <pk> \
  --node-id <node_key> --action confirm --format json
```

- 用户说「已完成 / 已上线 / 点掉流程」= **把剩余节点全部推到终态**，不是只点当前一个；点完必须回读校验所有节点 finished。
- 分支节点（如 QA用例设计 + 开发联调）两个都要点才能进下一阶段。
- 缺角色时会报 `角色X必填`：先用 `workitem update --role-operate` 补角色，再重试。

详见 [references/workflow.md](references/workflow.md)。

## 6. 周报

取数窗口默认本周一至今：拉「我参与的 story」与「我处理的 issue」，按 `updated_at` 过滤，再按状态分组。

写作约定（用户普遍接受）：

- 状态**加粗**：完成 / 开发中 / 评审中 / 待验证 / 待准入；
- **不写工作项 ID、链接、表格**；
- 每条一行 `主题：**状态**，一句话结果`；
- 缺陷合并成「闭环 N 条（关闭 X / 待验证 Y）」，不逐条列。

## 7. 排障

| 现象 | 先看 |
|---|---|
| `attr label not found` | 字段/角色名猜错了，重新 `meta-fields` / `meta-roles` |
| `Internal % and _ characters must be escaped` | MQL `LIKE` 模式里中间位置的 `%`/`_`，一个模式只留首尾两个 `%` |
| `ErrEditFieldNoPermission` | 该字段就是不可写（描述、优先级、工作项级排期常见），改用评论或页面手填 |
| `actual_work_time` 写成功但回读 null | 平台不支持 API 写工时，别重试 |
| `角色必填` | 先 `role-operate` 补角色 |
| 命令成功但结果为空 | 检查是否被终止/归档过滤、是否需要 `--features '{"FindAborted":"true"}'` |

完整对照见 [references/troubleshooting.md](references/troubleshooting.md)。

## 8. 参考文件

| 文件 | 内容 |
|---|---|
| [references/commands.md](references/commands.md) | 命令速查、参数传递方式、输出格式、命令发现 |
| [references/mql.md](references/mql.md) | MQL 语法、函数、易错点 |
| [references/workflow.md](references/workflow.md) | 节点流 / 状态流 / 角色门槛 |
| [references/documents.md](references/documents.md) | 附件上传、绑定、多文件追加、回读验收 |
| [references/fields-and-roles.md](references/fields-and-roles.md) | 字段值格式、角色操作、估分口径、读写权限 |
| [references/troubleshooting.md](references/troubleshooting.md) | 错误码 → 自愈动作 |

## 9. 随附脚本

`scripts/meegle-board.mjs` —— 零依赖 Node 脚本，一条命令拉出「我的看板」：

```bash
node scripts/meegle-board.mjs --project <pk> --json
```

输出待办 / 未完成缺陷 / 未完成需求 + 优先级 + 停滞天数。可直接接进看板、日报或 CI。
