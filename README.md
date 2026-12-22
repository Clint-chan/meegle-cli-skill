# meegle-cli skill

一个**与空间无关**的飞书项目（Meegle / Lark Project）Agent Skill，配合
[Meegle CLI](https://github.com/larksuite/meegle-cli) 使用。

不含个人默认值（不写死 project_key、人员、字段 key）——所有事实都在运行时用
`project search` / `meta-fields` / `meta-roles` 现场探测。

## 它解决什么

| 场景 | 覆盖 |
|---|---|
| 「我有哪些工作」 | 待办 + 未完成需求 + 未完成缺陷，带优先级与停滞天数 |
| 「建个需求 / 提个缺陷」 | 探测必填字段、模板、角色，一次创建成功 |
| 「把这个方案挂上去」 | 按内容归位到 PRD / 详细设计 / 附件字段，多文件逐个追加 + 回读验收 |
| 「点掉流程 / 已完成」 | 节点流一路 confirm 到终态；缺陷状态流按 transition-id 推进 |
| 「写周报」 | 取本周数据、按状态分组、统一措辞 |
| 报错自愈 | 20+ 条实测错误 → 对应动作，不靠重试蒙 |

## 目录结构

```
skills/meegle-cli/
├── SKILL.md                     # 主入口（frontmatter + 工作流）
├── references/
│   ├── commands.md              # 命令速查、参数传递、输出控制、跨平台调用
│   ├── mql.md                   # MQL 语法与易错点
│   ├── workflow.md              # 节点流 / 状态流 / 角色门槛
│   ├── documents.md             # 附件上传、绑定、多文件追加、验收
│   ├── fields-and-roles.md      # 字段值格式、角色操作、估分口径、读写权限
│   └── troubleshooting.md       # 错误 → 动作
└── scripts/meegle-board.mjs     # 零依赖看板导出脚本
```

`skills/` 这一层的存在是为了兼容「扫描 `skills/*` 目录」的安装器（Meegle CLI 自带的
skill 安装就是这种形态）。

## 安装

**方式 A：Agent skills 目录（Claude Code / Cursor / Codex / DSH 等通用）**

```bash
git clone https://github.com/Clint-chan/meegle-cli-skill.git
cp -r meegle-cli-skill/skills/meegle-cli ~/.agents/skills/
# Windows: xcopy /E /I meegle-cli-skill\skills\meegle-cli %USERPROFILE%\.agents\skills\meegle-cli
```

**方式 B：交给安装器扫描 `skills/`**

把本仓库地址给支持该约定的安装器（例如 Meegle CLI 的 skill 安装流程），它会挑出
`skills/meegle-cli` 并分发到各 Agent 的 skills 目录。

**方式 C：只手动指路**

在 Agent 里说一句「按 `skills/meegle-cli/SKILL.md` 的流程操作」即可，无需安装。

## 前置

```bash
npx -y @lark-project/meegle@latest install --host project.feishu.cn
meegle auth status        # 需要 authenticated: true
```

## 脚本

```bash
node skills/meegle-cli/scripts/meegle-board.mjs --project <project_key>
node skills/meegle-cli/scripts/meegle-board.mjs --project <project_key> --json --stale-days 7
```

输出示例：

```
项目 6a97… · 待办 39 · 缺陷 10 · 需求 4 · 停滞≥7天 0

== 未完成缺陷 ==
  P0  已修复待验证  停  0天  已存档计划按审批通过时间倒序
  P1  新提交       停  0天  推送卡片显示系统名称而非 id
```

脚本会自动找真正的 `node`（避免 Electron 宿主弹窗），并关掉 CLI 的遥测与更新检查。

## 设计约定

- **先探测再写入**：字段 key、角色名、枚举值都来自 `meta-*`，不猜。
- **写后必回读**：附件按文件名+数量验收，流转按节点/状态验收。
- **不可写字段不硬试**：`description` / `priority` / 工作项级排期 / `actual_work_time` 常无权限，改用评论或提示页面操作。
- **成功不等于可见**：API 通了只说「API 写入并回读成功」，页面效果需另行确认。

## License

MIT
