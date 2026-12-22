# 流转：节点流 与 状态流

先判断工作项是哪一种流：`workitem get` 返回的 `work_item_mod` 为「节点流」或「状态流」。
**需求通常是节点流，缺陷通常是状态流**，但以实际返回为准。

## 一、节点流（story）

```bash
# 1) 查全部节点与状态
meegle workflow get-node --work-item-id <id> --project-key <pk> \
  --node-id-list '["_all"]' --format json
# 返回 basic.{name,node_key,status}，status ∈ finished | doing | not_started

# 2) 完成 / 回滚一个节点（只接受 node_key，不接受中文名）
meegle workflow transition --work-item-id <id> --project-key <pk> \
  --node-id <node_key> --action confirm --format json
meegle workflow transition ... --action rollback --rollback-reason "原因"
```

典型 8 节点模板：

```
需求准入 → 技术方案设计与评审 → ┬ QA用例设计    ┐
                                └ 开发联调与自测 ┘ → QA Test → 上线完成 → 线上回归 → PM验收
```

- 确认「技术方案」后会**同时激活两个分支**，两个都要 confirm 才进 QA Test。
- 用户说「点掉流程 / 已完成 / 已上线」= 把剩余节点**一路 confirm 到终态**：

```powershell
foreach ($nid in 'state_25','state_2','state_36','state_38','state_14','state_40','state_32','state_39') {
  $out = meegle workflow transition --work-item-id <id> --project-key <pk> --node-id $nid --action confirm --format json 2>&1
  if ($out -notmatch 'success') { break }
  Start-Sleep -Milliseconds 600
}
```

- 点完必须回读：全部 `finished` + 工作项状态为终态（如「已上线/全量」），才能回话"完成"。

### 节点上的字段

```bash
# 估分 / 排期（毫秒时间戳）
meegle workflow update-node --work-item-id <id> --project-key <pk> --node-id <node_key> \
  --node-schedule '{"estimate_start_date":<ms>,"estimate_end_date":<ms>,"owners":["<user_key>"],"points":<N>}'

# 节点自定义字段（一次只写一个，多个会静默丢弃）
meegle workflow update-node ... --fields '[{"field_key":"<key>","field_value":"<值>"}]'
```

### 角色门槛

节点可能要求角色在位（常见：`pm` 产品经理、`rd_owner` 开发），否则 `transition` 报
`ErrRoleRequired：角色产品经理必填`。顺序是**先补角色 → 再 transition**：

```bash
meegle workitem update --work-item-id <id> --project-key <pk> \
  --role-operate '[{"op":"add","role_key":"pm","user_keys":["<user_key>"]}]'
```

## 二、状态流（issue）

```bash
# 1) 查当前状态能去哪些状态（返回 transition.id）
meegle workflow list-state-transitions --work-item-id <id> --project-key <pk> --format json
# {"state_key":"OPEN","state_name":"新提交",
#  "transition":[{"id":41674906,"state_key":"IN PROGRESS","state_name":"已修复待验证", ...},
#                {"id":41674907,"state_key":"CLOSED","state_name":"挂起", ...}]}

# 2) 用 transition.id 流转（不是 state_key！）
meegle workflow transition-state --work-item-id <id> --project-key <pk> --transition-id 41674906 --format json
```

常见状态机：

```
新提交 → 已修复待验证 → 验证通过 → 已关闭
        ↘ 验证不通过（退回修改）
        ↘ 挂起
```

约定：

- **"改完了" = 新提交 → 已修复待验证**。不要替测试点「已关闭」。
- 流转后回读状态确认；失败多为角色缺失或必填字段未填。
- 修复类工作建议把「根因 / 改法」用 `comment add` 贴到缺陷上，验证方不用再问。

## 三、兼容：状态流的必填项

```bash
meegle workflow list-state-required --work-item-id <id> --project-key <pk> \
  --state-key <目标 state_key> --mode unfinished --format json
```

`actual_work_time`、`owners_finished_info` 一类字段 API 通常写不进（属页面登记），遇到时如实告知，不要反复重试。
