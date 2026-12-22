# 文档与附件

## 三个独立阶段

```text
① 上传到对象存储      → ② 把文件对象写进目标字段 → ③ 回读目标字段验收
```

**上传成功 ≠ 写入成功**，只有三步都过才能说"已挂上"。

## 一、选定目标字段

每次都要针对**当前空间 + 当前类型**实时查，不要凭记忆：

```bash
meegle workitem meta-fields --project-key <pk> --work-item-type <type> \
  --page-num 1 --field-types multi-file --format json
```

常见语义（key 因空间而异，以查询结果为准）：

| 内容 | 字段名 | 典型 key |
|---|---|---|
| PRD / 产品需求说明 | PRD文档 | `field_61c87d` |
| 技术方案 / 设计 / 集成方案 | 详细设计文档 | `field_cbbeb9` |
| 原型、参考资料、原始文件 | 附件上传 | `field_c51160` |
| 测试用例 | 用例文档 | `field_706799` |

用户点名了字段名 → 只接受精确匹配；只说"附件"且有多个候选 → 列出来让用户选，**不要默认取第一个**。

## 二、上传

```bash
meegle attachment +upload "<本地路径>" \
  --resource-type 15 \
  --project-key <pk> --work-item-id <id> --field-key <field_key> \
  --content-type "text/markdown" --format json
```

`--resource-type`：13 评论附件 / 14 评论图片 / 15 工作项附件字段 / 16 富文本图片。
返回 `file_token`、`name`、`size`、`mime_type`、`file_url`。

## 三、写字段

`field_value` 必须是**字符串**，内容是一个文件对象数组（注意是**单层**数组）：

```json
[{"name":"方案.md","type":"text/markdown","size":"9628","fileToken":"<token>"}]
```

整体再 `JSON.stringify` 一次塞进 `field_value`。常见写法（PowerShell）：

```powershell
$fileJson = '[{"name":"<文件名>","type":"text/markdown","size":"<字节>","fileToken":"<token>"}]'
$fields = '[{"field_key":"<field_key>","field_value":' + (ConvertTo-Json $fileJson -Compress) + '}]'
meegle workitem update --work-item-id <id> --project-key <pk> --fields $fields --format json
```

坑：

- 多包一层数组 → `cannot unmarshal array into Go value of type pkg.requiredFile`
- `fields` 写成 `[[{...}]]` → `arguments.fields[0] must be object, got array`

## 四、多文件：必须逐个追加

一次写多个文件会触发 `MultiFileFieldStruct.Files` 的 `unique` 校验。正确姿势：

1. 写第 1 个文件；
2. 回读字段，拿到带 `uid`、`url` 的完整对象；
3. **原样保留**这些对象（未知字段也不能丢），在末尾 push 新文件；
4. 再写回、再回读，重复到全部写完。

## 五、验收

```bash
meegle workitem get --project-key <pk> --work-item-id <id> --fields "<field_key>" --format json
```

按**文件名 + 数量**核对。回读的对象可能比上传结果多出 `uid`/`url`，属正常。
无法查看页面布局时，结论要限定为「API 字段写入并回读成功」，不要宣称页面可见性。

## 六、下载

```bash
meegle attachment +download "<file_url>" --project-key <pk> --work-item-id <id> --output "<本地路径>"
```

`file_url` 来自字段回读，**不要手工拼接**。下载后可校验哈希确认完整。
