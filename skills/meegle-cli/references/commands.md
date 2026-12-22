# 命令速查

## 命令发现

```bash
meegle inspect                 # 列出全部命令（含服务端 MCP 工具映射的）
meegle <group> <cmd> --help    # 任意命令的完整参数
meegle config show             # 当前 profile 与 host
meegle url decode --url "<工作项链接>"   # 贴进来的链接先解码，拿 project/type/id
```

> 子命令必须逐个 token 传：`meegle workitem get --help`。把整串当一个参数（如 PowerShell 里 `meegle "workitem get" --help`）会报 `unknown command`。

## 参数传递的三种方式

```bash
# 1) 逐 flag（日常最顺手）
meegle workitem get --project-key <pk> --work-item-id <id> --fields "name,priority"

# 2) --params 传整个 JSON（复杂结构、数组字段）
meegle workitem create --project-key <pk> --work-item-type story \
  --params '{"fields":[{"field_key":"name","field_value":"标题"}]}'

# 3) --input-file @path 从文件读 JSON（内容大、含中文换行时最稳）
meegle workitem update --work-item-id <id> --project-key <pk> --input-file @params.json
```

Windows/PowerShell 里含中文、反引号、单引号的 MQL 建议**先写文件再 `--input-file`**，或用单引号字符串（PS 单引号内反引号是字面量）。

## 输出控制

```bash
--format json|table|ndjson     # 默认 json
--select "data.list.name"      # 点路径投影，减少体积
--envelope                     # 包 {data, meta, error}
--output-file '{"path":"out.json","fields":["data.items"]}'   # 大字段落盘
--dry-run                      # 只渲染归一化请求，不发请求
```

大结果不要直接 dump 进上下文：先 `--format json > file`，再用脚本解析聚合。

## 常用命令分组

| 组 | 命令 |
|---|---|
| 空间 | `project search` |
| 人员 | `user search`、`user me` |
| 类型/字段/角色 | `workitem meta-types`、`meta-fields`、`meta-roles`、`meta-create-fields` |
| 工作项 | `workitem get`、`workitem query`、`workitem create`、`workitem update`、`workitem list-op-records` |
| 我的 | `mywork todo --action todo|done|overdue|this_week` |
| 节点流 | `workflow get-node`、`workflow transition`、`workflow update-node`、`workflow list-state-required` |
| 状态流 | `workflow list-state-transitions`、`workflow transition-state` |
| 附件 | `attachment +upload`、`attachment +download`、`attachment prepare-upload`、`prepare-download` |
| 评论 | `comment add`、`comment list` |
| 视图/图表 | `view search`、`view get`、`chart list`、`chart get` |
| 团队/关系/交付物 | `team list`、`relation list`、`deliverable list` |
| 工时 | `workhour list-records`、`workhour list-schedule` |
| 认证/维护 | `auth status|login`、`config`、`completion install`、`telemetry` |

## 跨平台调用注意

`@lark-project/meegle` 包里的 `bin/meegle.js` 只是启动器：它检查更新，然后 spawn 同目录下的原生二进制
`bin/meegle-<platform>-<arch>[.exe]`。

宿主进程如果是 Electron（如 DSH Desktop），`process.execPath` 指向的是 GUI 可执行文件。用它跑
`meegle.js` 会把脚本当应用入口，弹出窗口。程序化调用时：

1. 直接 spawn 原生二进制，加 `windowsHide: true`。这样不经过 node，也就不会碰到 Electron 的问题；
2. 找不到二进制时，再用 PATH 上的 `meegle` shim。

给子进程设置这些环境变量，避免交互和额外的网络请求：

| 变量 | 值 | 作用 |
|---|---|---|
| `MEEGLE_NO_UPDATE_CHECK` | `1` | 关闭启动时的更新检查（非 TTY 下本来也会跳过） |
| `MEEGLE_TELEMETRY` | `disabled` | 关闭 CLI 遥测 |
| `MEEGLE_AI_HANDOFF` | `disabled` | 本地禁用 AI 助手接力 |
