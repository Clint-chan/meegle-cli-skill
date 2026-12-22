#!/usr/bin/env node
/**
 * meegle-board —— 零依赖的「我的看板」导出脚本。
 *
 * 用法：
 *   node scripts/meegle-board.mjs --project <project_key> [--json] [--stale-days 7] [--limit 50]
 *
 * 输出：待办 / 未完成缺陷 / 未完成需求，带优先级与停滞天数。
 * 需要本机已安装并登录 Meegle CLI（meegle auth status）。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const WIN = process.platform === 'win32'

function parseArgs(argv) {
  const out = { json: false, staleDays: 7, limit: 50, project: '' }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--json') out.json = true
    else if (a === '--project') out.project = argv[++i] ?? ''
    else if (a === '--stale-days') out.staleDays = Number(argv[++i] ?? 7)
    else if (a === '--limit') out.limit = Number(argv[++i] ?? 50)
    else if (a === '-h' || a === '--help') {
      console.log('node meegle-board.mjs --project <project_key> [--json] [--stale-days 7] [--limit 50]')
      process.exit(0)
    }
  }
  return out
}

const pathDirs = () => (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)

/** 找真正的 node（避免用 Electron 的 GUI 可执行文件弹窗）。 */
function resolveNode() {
  const name = WIN ? 'node.exe' : 'node'
  const candidates = pathDirs().map((d) => path.join(d, name))
  if (WIN) candidates.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'node.exe'))
  else candidates.push('/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node')
  candidates.push(process.execPath)
  for (const c of candidates) {
    if (!existsSync(c)) continue
    const gui = /DeepSeek Harness(\.exe)?$/i.test(c)
    if (!gui) return { exe: c, asNode: false }
  }
  return { exe: process.execPath, asNode: true }
}

const NODE = resolveNode()

/** 定位 meegle 的入口：优先包内 bin/meegle.js，其次 PATH 上的 shim。 */
function resolveMeegle() {
  const candidates = []
  if (WIN && process.env.APPDATA) {
    candidates.push(path.join(process.env.APPDATA, 'npm', 'node_modules', '@lark-project', 'meegle', 'bin', 'meegle.js'))
  }
  for (const dir of pathDirs()) {
    candidates.push(path.join(dir, 'node_modules', '@lark-project', 'meegle', 'bin', 'meegle.js'))
    candidates.push(path.join(dir, '..', 'lib', 'node_modules', '@lark-project', 'meegle', 'bin', 'meegle.js'))
  }
  if (!WIN) {
    candidates.push(
      '/opt/homebrew/lib/node_modules/@lark-project/meegle/bin/meegle.js',
      '/usr/local/lib/node_modules/@lark-project/meegle/bin/meegle.js',
    )
  }
  const js = candidates.find((c) => existsSync(c))
  if (js) return { mode: 'node', file: js }
  return { mode: 'shim' }
}

const MEEGLE = resolveMeegle()

function run(args, timeoutMs = 90_000) {
  const env = {
    ...process.env,
    MEEGLE_NO_UPDATE_CHECK: '1',
    MEEGLE_TELEMETRY: 'disabled',
    MEEGLE_AI_HANDOFF: 'disabled',
  }
  if (NODE.asNode) env.ELECTRON_RUN_AS_NODE = '1'
  const child =
    MEEGLE.mode === 'node'
      ? spawn(NODE.exe, [MEEGLE.file, ...args], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
      : spawn('meegle', args, { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })

  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {}
      reject(new Error(`meegle 超时：${args.slice(0, 2).join(' ')}`))
    }, timeoutMs)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (c) => (stdout += c))
    child.stderr.on('data', (c) => (stderr += c))
    child.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0) {
        let msg = stderr.trim() || stdout.trim()
        try {
          const j = JSON.parse(stderr.trim())
          msg = j?.error?.message ?? msg
        } catch {}
        reject(new Error(msg.slice(0, 400)))
        return
      }
      try {
        resolve(JSON.parse(stdout))
      } catch {
        reject(new Error(`meegle 输出不是 JSON：${stdout.slice(0, 200)}`))
      }
    })
  })
}

/** MQL 结果 → 行对象 */
function parseMoql(payload) {
  const rows = []
  const groups = payload?.data
  if (!groups) return rows
  for (const key of Object.keys(groups)) {
    for (const entry of groups[key] ?? []) {
      const row = {}
      for (const f of entry.moql_field_list ?? []) {
        const v = f.value ?? {}
        row[f.key] =
          f.value_type === 'string_value'
            ? v.string_value ?? ''
            : f.value_type === 'long_value'
              ? v.long_value ?? ''
              : f.value_type === 'key_label_value'
                ? v.key_label_value?.label ?? ''
                : f.value_type === 'key_label_value_list'
                  ? (v.key_label_value_list ?? []).map((x) => x.label).join(',')
                  : ''
      }
      rows.push(row)
    }
  }
  return rows
}

const idleDays = (d) => {
  if (!d) return null
  const t = Date.parse(d)
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 86_400_000))
}

const DONE = ['已上线/全量', '已关闭', '已终止', '已回退', '灰度中', '实验中', '版本发布中']
const rank = { P0: 0, P1: 1, P2: 2, P3: 3 }

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.project) {
    console.error('缺少 --project <project_key>（用 meegle project search 获取）')
    process.exit(2)
  }
  const pk = args.project
  const sel = '`work_item_id`, `name`, `work_item_status`, `priority`, `updated_at`'
  const [todoRaw, issueRaw, storyRaw] = await Promise.all([
    run(['mywork', 'todo', '--action', 'todo', '--page-num', '1', '--format', 'json']).catch(() => ({ list: [] })),
    run([
      'workitem', 'query', '--project-key', pk, '--format', 'json',
      '--mql', `SELECT ${sel} FROM \`${pk}\`.\`issue\` WHERE array_contains(\`current_status_operator\`, current_login_user()) ORDER BY \`updated_at\` DESC LIMIT ${args.limit}`,
    ]).catch(() => null),
    run([
      'workitem', 'query', '--project-key', pk, '--format', 'json',
      '--mql', `SELECT ${sel} FROM \`${pk}\`.\`story\` WHERE array_contains(all_participate_persons(), current_login_user()) ORDER BY \`updated_at\` DESC LIMIT ${args.limit}`,
    ]).catch(() => null),
  ])

  const norm = (rows, type) =>
    rows
      .filter((r) => !DONE.includes(r.work_item_status ?? ''))
      .map((r) => ({
        id: String(r.work_item_id ?? ''),
        name: r.name ?? '',
        status: r.work_item_status ?? '',
        priority: r.priority ?? '',
        idleDays: idleDays(r.updated_at),
        type,
        url: `https://project.feishu.cn/${pk}/${type}/detail/${r.work_item_id}`,
      }))
      .sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9) || (b.idleDays ?? 0) - (a.idleDays ?? 0))

  const todo = (todoRaw?.list ?? []).map((e) => ({
    id: String(e?.work_item_info?.work_item_id ?? ''),
    name: e?.work_item_info?.work_item_name ?? '',
    status: e?.state_info?.start_state_key_name ?? '',
    type: e?.work_item_info?.work_item_type_key ?? '',
  }))
  const issues = norm(parseMoql(issueRaw), 'issue')
  const stories = norm(parseMoql(storyRaw), 'story')
  const stale = [...issues, ...stories].filter((x) => (x.idleDays ?? 0) >= args.staleDays).length

  const board = {
    generatedAt: new Date().toISOString(),
    projectKey: pk,
    stats: { todo: todo.length, issues: issues.length, stories: stories.length, stale, staleDays: args.staleDays },
    todo,
    issues,
    stories,
  }

  if (args.json) {
    console.log(JSON.stringify(board, null, 2))
    return
  }
  const pad = (s, n) => String(s).padEnd(n)
  console.log(`项目 ${pk} · 待办 ${todo.length} · 缺陷 ${issues.length} · 需求 ${stories.length} · 停滞≥${args.staleDays}天 ${stale}`)
  for (const [title, list] of [['未完成缺陷', issues], ['未完成需求', stories]]) {
    console.log(`\n== ${title} ==`)
    for (const it of list) {
      const pr = it.priority || '  '
      console.log(`  ${pad(pr, 3)} ${pad(it.status, 12)} 停${String(it.idleDays ?? 0).padStart(3)}天  ${it.name}`)
    }
  }
}

main().catch((err) => {
  console.error(`失败：${err.message}`)
  process.exit(1)
})
