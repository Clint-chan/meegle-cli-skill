# 流转：节点流与状态流

先看 `workitem get` 返回的 `work_item_attribute.work_item_mod`：值为 `节点流` 或 `状态流`。两种流的命令不能混用。需求通常是节点流，缺陷通常是状态流，但要以返回值为准。

## 一、节点流

```bash
meegle workflow get-node --work-item-id <id> --project-key <pk> \
  --node-id-list '["_all"]' --format json
# list[].basic = {name, node_key, status}，status ∈ finished | doing | not_started
# 注意：list 的顺序不是流程顺序

meegle workflow transition --work-item-id <id> --project-key <pk> \
  --node-id <node_key> --action confirm --format json
meegle workflow transition ... --action rollback --rollback-reason "<原因>"
```

`--node-id` 只接受 `node_key`，不接受节点中文名。

### 「点掉流程 / 已完成 / 已上线」

意思是把剩余节点全部推到终态，而不是只点当前一个。每个空间的节点 key 和数量都不同，**不要写死节点列表**。一些模板有并行分支，确认一个节点后可能同时激活两个节点，都要点。

通用循环：每轮重新查一次，把所有 `doing` 节点都 confirm，直到没有 `doing` 节点为止。

```powershell
$args0 = @('--work-item-id', '<id>', '--project-key', '<pk>', '--format', 'json')
for ($round = 0; $round -lt 20; $round++) {
  $nodes = (meegle workflow get-node @args0 --node-id-list '["_all"]' | ConvertFrom-Json).list
  $doing = $nodes | Where-Object { $_.basic.status -eq 'doing' }
  if (-not $doing) { break }
  foreach ($n in $doing) {
    $out = meegle workflow transition @args0 --node-id $n.basic.node_key --action confirm 2>&1 | Out-String
    if ($out -match '"error"') { Write-Host "停在 $($n.basic.name)：$out"; return }
  }
}
```

结束后要回读：全部节点为 `finished`，并且 `work_item_status` 进入终态，才能告诉用户"已完成"。循环中途报错时，先报告停在哪个节点、错误原文是什么，不要跳过这个节点继续点。

动手前先把要点掉的节点列给用户确认，因为节点确认后要用 rollback 才能撤回。

### 节点上的字段

```bash
# 估分 / 排期（毫秒时间戳；排期可能按小时取整）
meegle workflow update-node --work-item-id <id> --project-key <pk> --node-id <node_key> \
  --node-schedule '{"estimate_start_date":<ms>,"estimate_end_date":<ms>,"owners":["<user_key>"],"points":<N>}'

# 节点表单字段：一次只写一个，写多个时实测有静默丢弃
meegle workflow update-node ... --fields '[{"field_key":"<key>","field_value":"<值>"}]'
```

### 角色门槛

节点可能要求某些角色已经有人，否则 `transition` 报 `ErrRoleRequired：角色X必填`。先补角色，再流转：

```bash
meegle workitem meta-roles --project-key <pk> --work-item-type <type> --format json   # 拿 role key
meegle workitem update --work-item-id <id> --project-key <pk> \
  --role-operate '[{"op":"add","role_key":"<role_key>","user_keys":["<user_key>"]}]'
```

补谁要问用户，除非用户已经给出默认人选。

## 二、状态流

```bash
# 1) 查当前状态能去哪
meegle workflow list-state-transitions --work-item-id <id> --project-key <pk> --format json
# 返回当前 state_key 和 transition[]，每项有 id、state_key、state_name

# 2) 用 transition 的 id 流转（不是 state_key）
meegle workflow transition-state --work-item-id <id> --project-key <pk> \
  --transition-id <transition.id> --format json
```

transition id 随空间和工作流配置变化，**每次都从第 1 步取**，不要复用别处的数字。

约定：

- "改完了" = 推到「已修复待验证」一类的状态。不要替验证方点「已关闭」或「验证通过」。
- 流转后回读状态。失败多半是缺角色或缺必填字段：

```bash
meegle workflow list-state-required --work-item-id <id> --project-key <pk> \
  --state-key <目标 state_key> --mode unfinished --format json
```

- 修复类工作建议用 `comment add` 写下根因和改法，验证方就不用再问。
