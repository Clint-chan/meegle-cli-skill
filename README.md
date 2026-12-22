# meegle-cli skill

[Meegle CLI](https://github.com/larksuite/meegle-cli)（飞书项目 / Lark Project）的 Agent Skill，定位是**官方 `meegle` 技能的补充层**。

官方技能已经覆盖命令全集。这份技能只写实际操作中踩过、`--help` 和官方技能里找不到的东西：

- 什么时候必须先问用户（批量写、多个候选字段、替验证方关缺陷）
- 查询结果超过 50 条时必须翻页，否则统计是错的
- 写操作的纪律：查重防重复创建、`--dry-run`、写后回读
- 哪些报错应该停下来，而不是换写法重试（`ErrEditFieldNoPermission`、静默丢弃）
- 多文件附件必须逐个追加
- 「点掉流程」的通用循环（不写死节点 key）

不含任何空间、人员、字段 key。

## 安装

先装 CLI（它会同时装好官方 `meegle` 技能）：

```bash
npx -y @lark-project/meegle@latest install --host project.feishu.cn
meegle auth status        # 需要 authenticated: true
```

再装本技能，任选一种：

```bash
# A. 用 skills 安装器（和 Meegle CLI 装官方技能用的是同一个工具）
npx skills add Clint-chan/meegle-cli-skill -g

# B. 手动复制
git clone https://github.com/Clint-chan/meegle-cli-skill.git
cp -r meegle-cli-skill/skills/meegle-cli ~/.agents/skills/
```

## 目录

```
skills/meegle-cli/
├── SKILL.md                     # 入口：问用户的时机、翻页、写操作纪律、停止条件、任务路径
├── references/
│   ├── commands.md              # 参数传递、输出控制、从 Electron 宿主调用 CLI
│   ├── mql.md                   # MQL 易错写法
│   ├── workflow.md              # 节点流 / 状态流 / 角色门槛 / 「点掉流程」循环
│   ├── documents.md             # 附件上传、绑定、多文件追加、回读验收
│   ├── fields-and-roles.md      # 字段值格式、角色、估分、权限实测
│   └── troubleshooting.md       # 错误 → 动作
└── scripts/meegle-board.mjs     # 零依赖看板导出
```

## 脚本

```bash
node skills/meegle-cli/scripts/meegle-board.mjs --project <project_key>
node skills/meegle-cli/scripts/meegle-board.mjs --project <project_key> --json --stale-days 7
```

输出我的待办、我负责的未完成缺陷、我参与的未完成需求，带优先级和停滞天数。

- 所有查询翻页取全。
- 终态按常见状态名过滤，并先和该类型实际存在的状态取交集；状态名不同时用 `--done "已关闭,已终止"` 覆盖。
- 某类查询失败会写进 `errors` 并以退出码 1 结束，不会显示成 0。
- 直接调用 CLI 包里的原生二进制，从 Electron 宿主调用也不会弹窗。

## 已知局限

- 字段权限、估分单位等结论来自一个空间的实测，文中都标注了"以实际返回为准"。
- 脚本的"未完成"依赖状态名过滤，自定义了终态名的空间要传 `--done`。

## License

MIT
