#!/usr/bin/env node
/**
 * meegle-board：零依赖的「我的看板」导出脚本。
 *
 * 用法：
 *   node meegle-board.mjs --project <project_key> [--json] [--stale-days 7] [--done "已关闭,已终止"]
 *
 * 输出：我的待办 / 我负责的未完成缺陷 / 我参与的未完成需求，带优先级与停滞天数。
 * 所有查询都会翻页取全；某类查询失败时写进 errors，不会显示成 0。
 * 需要本机已安装并登录 Meegle CLI（meegle auth status）。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const WIN = process.platform === 'win32'
const PAGE = 50
const MAX_PAGES = 40

// 常见终态名。空间的状态名不同时用 --done 覆盖。
const DEFAULT_DONE = ['已上线/全量', '已关闭', '已终止', '已回退', '验证通过', '挂起']

function parseArgs(argv) {
  const out = { json: false, staleDays: 7, project: '', done: DEFAULT_DONE }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--json') out.json = true
    else if (a === '--project') out.project = argv[++i] ?? ''
    else if (a === '--stale-days') out.staleDays = Number(argv[++i] ?? 7)
    else if (a === '--done') out.done = (argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    else if (a === '-h' || a === '--help') {
      console.log('node meegle-board.mjs --project <project_key> [--json] [--stale-days 7] [--done "已关闭,已终止"]')
      process.exit(0)
    }
  }
  return out
}

const pathDirs = () => (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)

/**
 * 找 CLI 包里的原生二进制。bin/meegle.js 只是启动器，直接跑二进制就不需要 node，
 * 也避开了 Electron 宿主下 process.execPath 是 GUI 程序的问题。
 */
function resolveMeegle() {
  const bin = `meegle-${process.platform}-${os.arch()}${WIN ? '.exe' : ''}`
  const pkgDirs = []
  if (process.env.APPDATA) pkgDirs.push(path.join(process.env.APPDATA, 'npm', 'node_modules', '@lark-project', 'meegle'))
  for (const dir of pathDirs()) {
    pkgDirs.push(path.join(dir, 'node_modules', '@lark-project', 'meegle'))
    pkgDirs.push(path.join(dir, '..', 'lib', 'node_modules', '@lark-project', 'meegle'))
  }
  pkgDirs.push('/opt/homebrew/lib/node_modules/@lark-project/meegle', '/usr/local/lib/node_modules/@lark-project/meegle')
  for (const d of pkgDirs) {
    const p = path.join(d, 'bin', bin)
    if (existsSync(p)) return { file: p, shell: false }
  }
  // 兜底：PATH 上的 shim（Windows 是 meegle.cmd，需要 shell）
  return { file: 'meegle', shell: WIN }
}

const MEEGLE = resolveMeegle()

function run(args, timeoutMs = 90_000) {
  const env = {
    ...process.env,
    MEEGLE_NO_UPDATE_CHECK: '1',
    MEEGLE_TELEMETRY: 'disabled',
    MEEGLE_AI_HANDOFF: 'disabled',
  }
  const child = spawn(MEEGLE.file, args, { env, windowsHide: true, shell: MEEGLE.shell, stdio: ['ignore', 'pipe', 'pipe'] })

  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`超时：meegle ${args.slice(0, 2).join(' ')}`))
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
      const tryJson = (s) => {
        try {
          return JSON.parse(s)
        } catch {
          return undefined
        }
      }
      const body = tryJson(stdout)
      // CLI 出错时错误 JSON 可能在 stdout，也可能在 stderr
      const err = body?.error ?? tryJson(stderr)?.error ?? (code !== 0 ? { message: stderr.trim() || stdout.trim() } : undefined)
      if (err) {
        reject(new Error(String(err.message ?? err).replace(/\s+/g, ' ').slice(0, 300)))
        return
      }
      if (body === undefined) {
        reject(new Error(`输出不是 JSON：${stdout.slice(0, 200)}`))
        return
      }
      resolve(body)
    })
  })
}

/** MQL 结果的一组行 → 行对象 */
function parseRows(entries) {
  return (entries ?? []).map((entry) => {
    const row = {}
    for (const f of entry.moql_field_list ?? []) {
      const v = f.value ?? {}
      switch (f.value_type) {
        case 'string_value': row[f.key] = v.string_value ?? ''; break
        case 'long_value': row[f.key] = v.long_value ?? ''; break
        case 'key_label_value': row[f.key] = v.key_label_value?.label ?? ''; break
        case 'key_label_value_list': row[f.key] = (v.key_label_value_list ?? []).map((x) => x.label).join(','); break
        default: row[f.key] = ''
      }
    }
    return row
  })
}

/** MQL 查询并翻页取全。只支持单分组结果（本脚本的查询没有 GROUP BY）。 */
async function queryAll(pk, mql) {
  const first = await run(['workitem', 'query', '--project-key', pk, '--mql', mql, '--format', 'json'])
  const groupId = Object.keys(first.data ?? {})[0] ?? '1'
  const total = Number(first.list?.[0]?.count ?? 0)
  const rows = parseRows(first.data?.[groupId])
  for (let page = 2; rows.length < total && page <= MAX_PAGES; page += 1) {
    const next = await run([
      'workitem', 'query', '--project-key', pk, '--session-id', first.session_id,
      '--group-pagination-list', JSON.stringify({ group_id: groupId, page_num: page }), '--format', 'json',
    ])
    const more = parseRows(next.data?.[groupId])
    if (more.length === 0) break
    rows.push(...more)
  }
  return { rows, total }
}

/** 我的待办，翻页取全。 */
async function todoAll() {
  const base = ['mywork', 'todo', '--action', 'todo', '--todo-scope', 'all', '--format', 'json']
  const first = await run([...base, '--page-num', '1'])
  const list = [...(first.list ?? [])]
  const total = Number(first.total ?? list.length)
  for (let page = 2; list.length < total && page <= MAX_PAGES; page += 1) {
    const next = await run([...base, '--page-num', String(page), '--session-id', first.session_id])
    if (!next.list?.length) break
    list.push(...next.list)
  }
  return { list, total }
}

const idleDays = (d) => {
  if (!d) return null
  const t = Date.parse(d)
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 86_400_000))
}

const rankOf = (p) => {
  const m = /^P(\d)$/.exec(p ?? '')
  return m ? Number(m[1]) : 9
}

/**
 * 该类型实际存在的终态名。MQL 的 NOT IN 里只要有一个状态名在该类型不存在，整条查询就会报
 * attrValueLabel not found，所以要先和 meta-fields 的状态选项求交集。
 */
async function doneStatusesFor(pk, type, wanted) {
  const meta = await run(['workitem', 'meta-fields', '--project-key', pk, '--work-item-type', type, '--page-num', '1', '--format', 'json'])
  const field = (meta.list ?? []).find((f) => f.field_key === 'work_item_status')
  const names = new Set((field?.option ?? []).map((o) => o.option_name))
  return wanted.filter((s) => names.has(s))
}

const notIn = (statuses) =>
  statuses.length ? ` AND \`work_item_status\` NOT IN (${statuses.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})` : ''

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.project) {
    console.error('缺少 --project <project_key>（用 meegle project search 获取）')
    process.exit(2)
  }
  const pk = args.project
  const errors = {}
  const settle = (name, p) => p.catch((e) => { errors[name] = e.message; return null })

  const auth = await settle('auth', run(['auth', 'status', '--format', 'json']))
  const host = auth?.host ?? 'project.feishu.cn'

  const sel = '`work_item_id`, `name`, `work_item_status`, `priority`, `updated_at`'
  const [issueDone, storyDone] = await Promise.all([
    settle('issues', doneStatusesFor(pk, 'issue', args.done)),
    settle('stories', doneStatusesFor(pk, 'story', args.done)),
  ])
  const [todoRaw, issueRaw, storyRaw] = await Promise.all([
    settle('todo', todoAll()),
    issueDone && settle('issues', queryAll(pk,
      `SELECT ${sel} FROM \`${pk}\`.\`issue\` WHERE array_contains(\`current_status_operator\`, current_login_user())${notIn(issueDone)} ORDER BY \`updated_at\` DESC`)),
    storyDone && settle('stories', queryAll(pk,
      `SELECT ${sel} FROM \`${pk}\`.\`story\` WHERE array_contains(all_participate_persons(), current_login_user())${notIn(storyDone)} ORDER BY \`updated_at\` DESC`)),
  ])

  const norm = (rows, type) =>
    rows
      .map((r) => ({
        id: String(r.work_item_id ?? ''),
        name: r.name ?? '',
        status: r.work_item_status ?? '',
        priority: r.priority ?? '',
        idleDays: idleDays(r.updated_at),
        type,
        url: `https://${host}/${pk}/${type}/detail/${r.work_item_id}`,
      }))
      .sort((a, b) => rankOf(a.priority) - rankOf(b.priority) || (b.idleDays ?? 0) - (a.idleDays ?? 0))

  const todo = (todoRaw?.list ?? []).map((e) => ({
    id: String(e?.work_item_info?.work_item_id ?? ''),
    name: e?.work_item_info?.work_item_name ?? '',
    status: e?.state_info?.start_state_key_name ?? '',
    type: e?.work_item_info?.work_item_type_key ?? '',
  }))
  const issues = norm(issueRaw?.rows ?? [], 'issue')
  const stories = norm(storyRaw?.rows ?? [], 'story')
  const stale = [...issues, ...stories].filter((x) => (x.idleDays ?? 0) >= args.staleDays).length

  const board = {
    generatedAt: new Date().toISOString(),
    host,
    projectKey: pk,
    doneStatuses: { issue: issueDone ?? [], story: storyDone ?? [] },
    stats: { todo: todo.length, issues: issues.length, stories: stories.length, stale, staleDays: args.staleDays },
    errors,
    todo,
    issues,
    stories,
  }

  if (args.json) {
    console.log(JSON.stringify(board, null, 2))
  } else {
    const show = (name, n) => (errors[name] ? '失败' : n)
    const pad = (s, n) => String(s).padEnd(n)
    console.log(`项目 ${pk} · 待办 ${show('todo', todo.length)} · 缺陷 ${show('issues', issues.length)} · 需求 ${show('stories', stories.length)} · 停滞≥${args.staleDays}天 ${stale}`)
    for (const [name, msg] of Object.entries(errors)) console.log(`  ! ${name} 查询失败：${msg}`)
    for (const [title, list] of [['未完成缺陷', issues], ['未完成需求', stories]]) {
      console.log(`\n== ${title} ==`)
      for (const it of list) {
        console.log(`  ${pad(it.priority || '-', 3)} ${pad(it.status, 12)} 停${String(it.idleDays ?? 0).padStart(3)}天  ${it.name}`)
      }
    }
  }
  if (Object.keys(errors).length) process.exitCode = 1
}

main().catch((err) => {
  console.error(`失败：${err.message}`)
  process.exit(1)
})
