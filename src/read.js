// Runs in a dedicated worker. Only visible conversation text crosses to the map.
'use strict'
const cache = new Map()
const cap = 2 * 1024 * 1024
function clean(s, limit = 1300, request = false) {
  if (typeof s !== 'string') return ''
  if (request) {
    const prompt = /^#{1,4}\s*My request(?: for Codex)?:?\s*/im.exec(s)
    if (prompt) s = s.slice(prompt.index + prompt[0].length)
    else if (
      /^\s*(# AGENTS\.md|<(environment_context|turn_aborted|send_user|subagent|permissions|INSTRUCTIONS|app-context|collaboration_mode|local-command|user_instructions|system-reminder|appshot)\b)/i.test(
        s,
      )
    )
      return ''
  }
  s = s
    .slice(0, 22000)
    .replace(
      /<(environment_context|appshot|INSTRUCTIONS|ide_opened_file|file_reference|image|oai-mem-citation)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,
      ' ',
    )
    .replace(
      /^(?:#{1,4}\s*)?(?:files mentioned by the user|applications mentioned by the user|context from my IDE|codex-clipboard-|image attachment:|distinguish instructions in attached documents|source files id:).*$/gim,
      '',
    )
    .replace(
      /::(?:created-thread|browser-complete|browser-action|code-comment|artifact|task-progress|open-url|plan|output-file)\{[^\n}]*\}/g,
      '',
    )
    .replace(/!?\[([^\]\n]{0,600})\]\([^\n)]*\)/g, '$1')
    .replace(
      /(?:\/Users\/|\/home\/|\/tmp\/|\/var\/folders\/|https?:\/\/|file:\/\/|sandbox:\/|[a-z]:\\Users\\)\S+/gi,
      ' ',
    )
    .replace(
      /\b(?:bearer\s+|sk-|ghp_|xoxb-|AIza)[\w.-]{10,}|[\w.+-]+@[\w.-]+\.[a-z]+|[a-z0-9_/-]{55,}/gi,
      '[hidden]',
    )
    .replace(/\b(password|secret|token|api[_ -]?key|authorization)\s*[:=]\s*\S+/gi, '$1 [hidden]')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\u200b\u202a-\u202e\u2066-\u2069\ue000-\uf8ff]/g, '')
    .replace(/\*\*|\x60/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return s.length > limit ? s.slice(0, limit - 1) + '…' : s
}
function session() {
  return {
    sid: '',
    parent: '',
    split: null,
    turns: [],
    byKey: new Map(),
    partial: 0,
    offset: 0,
    mtime: 0,
    ignore: false,
    stamp: 0,
  }
}
const ident = (s) => (typeof s === 'string' && /^[\w-]{1,100}$/.test(s) ? s : '')
function ingest(log, line) {
  if (!line.trim()) return
  let r
  try {
    r = JSON.parse(line)
  } catch {
    log.partial++
    return
  }
  const p = r?.payload
  if (!p || typeof p !== 'object') return
  if (r.type === 'session_meta') {
    if (log.sid) return
    log.sid = ident(p.id)
    log.startOrdinal = Number.isSafeInteger(r.ordinal) ? r.ordinal : 0
    log.title = clean(p.thread_name, 80, true)
    log.parent = ident(p.forked_from_id)
    log.split = Number.isSafeInteger(p.forked_from_ordinal_exclusive) ? p.forked_from_ordinal_exclusive : null
    log.ignore = !!(
      p.agent_path ||
      p.source?.subagent ||
      p.source === 'subagent' ||
      (p.source === 'exec' && p.agent_role)
    )
    return
  }
  if (!['event_msg', 'response_item'].includes(r.type)) return
  const stamp = Date.parse(r.timestamp) / 1000
  if (!Number.isFinite(stamp)) return
  const kind = p.type,
    item = kind === 'item_completed' ? p.item : p
  const key = ident(p.turn_id || p.internal_chat_message_metadata_passthrough?.turn_id)
  const begin = () => {
    const turn = {
      number: log.turns.length + 1,
      ordinal: r.ordinal,
      originKey: key,
      stageLabel: clean(p.task_map_stage, 60),
      stepLabel: clean(p.task_map_label, 65),
      start: stamp,
      end: Number.isFinite(Date.parse(p.task_map_updated)) ? Date.parse(p.task_map_updated) / 1000 : stamp,
      state: 'Open turn',
      questions: [],
      answer: '',
      activity: [],
      moments: [],
      actions: 0,
      updates: 0,
      opened: [],
      created: [],
    }
    turn.id = 't' + turn.number
    if (key) log.byKey.set(key, turn)
    log.turns.push(turn)
    log.active = turn
    return turn
  }
  if (kind === 'task_started' && r.type === 'event_msg') {
    log.active = log.byKey.get(key) || begin()
    log.stamp = stamp
    return
  }
  const author = item?.type === 'message' ? item.role : null
  const user = kind === 'user_message' || author === 'user' || item?.type === 'UserMessage'
  const assistant = kind === 'agent_message' || author === 'assistant' || item?.type === 'AgentMessage'
  const done = r.type === 'event_msg' && ['task_complete', 'turn_aborted'].includes(kind)
  if (!user && !assistant && !done) return
  if (
    [r, p, item].some(
      (o) =>
        o &&
        ((o.channel != null && !['commentary', 'final', 'final_answer'].includes(o.channel)) ||
          (o.phase != null && !['commentary', 'final', 'final_answer'].includes(o.phase)) ||
          (o.recipient != null && !['user', 'all'].includes(o.recipient))),
    )
  )
    return
  const body = Array.isArray(item?.content)
    ? item.content
        .filter((x) => ['text', 'input_text', 'output_text'].includes(x?.type) && typeof x.text === 'string')
        .map((x) => x.text)
        .join('\n')
    : ''
  const raw = done ? p.last_agent_message : p.message || body
  const text = clean(raw, user ? 1500 : 2600, user)
  let t = log.byKey.get(key) || log.active
  if (
    user &&
    text &&
    (!t || (((key && !log.byKey.has(key)) || t.state !== 'Open turn') && !t.questions.includes(text)))
  )
    t = begin()
  if (!t) return
  const final = () => {
    if (!text) return
    t.answer = text
    if (t.activity.at(-1)?.text === text) t.activity.pop()
    t.created = [...String(raw).matchAll(/::created-thread\{\s*threadId="([\w-]+)"/g)].map((m) => m[1])
  }
  if (done) {
    final()
    t.state =
      kind === 'turn_aborted' ? 'Interrupted' : t.answer || p.has_reply === true ? 'Answered' : 'Finished'
    t.endOrdinal = r.ordinal
  } else if (user) {
    if (text && !t.questions.includes(text)) t.questions.push(text)
  } else if (text) {
    const phase = item.phase || p.phase || item.channel || p.channel || r.channel
    if (phase === 'final_answer' || phase === 'final') {
      final()
      t.state = 'Answered'
    } else if (text !== t.activity.at(-1)?.text && text !== t.answer)
      t.activity.push({ time: stamp, text: text.slice(0, 800) })
  }
  t.end = stamp
  t.updates = t.activity.length
  log.stamp = stamp
}
async function edges(file, n) {
  const a = await file.slice(0, Math.min(384, n)).text()
  return a + (n > 384 ? await file.slice(Math.max(384, n - 384), n).text() : '')
}
// Read a bounded block at a time. Leave an incomplete JSON record for the next read.
async function read(file, log, preview = false) {
  if (log && file.size === log.size && file.lastModified === log.mtime) return log
  if (!log || file.size <= log.size || (await edges(file, log.offset)) !== log.edges) log = session()
  const end = preview ? Math.min(file.size, 512 * 1024) : file.size
  const decoder = new TextDecoder()
  let pos = log.offset,
    tail = '',
    oversize = false
  while (pos < end && !log.ignore) {
    const bytes = new Uint8Array(
      await file.slice(pos, Math.min(pos + (preview ? 48 : 512) * 1024, end)).arrayBuffer(),
    )
    if (!bytes.length) break
    let i = 0
    while (i < bytes.length) {
      const j = bytes.indexOf(10, i),
        next = j < 0 ? bytes.length : j
      if (!oversize) {
        tail += decoder.decode(bytes.subarray(i, next), { stream: j < 0 })
        if (tail.length > cap) {
          oversize = true
          tail = ''
          log.partial++
        }
      }
      if (j < 0) break
      if (!oversize) ingest(log, tail)
      tail = ''
      oversize = false
      i = j + 1
      log.offset = pos + i
    }
    pos += bytes.length
    if (preview && log.turns.some((t) => t.questions.length)) break
  }
  if (!preview && tail && !oversize && pos === file.size) {
    try {
      JSON.parse(tail)
      ingest(log, tail)
      log.offset = pos
    } catch {}
  }
  log.edges = await edges(file, log.offset)
  log.mtime = file.lastModified
  log.size = file.size
  return log
}
async function update({ file, id, preview }) {
  const old = cache.get(id)
  const log = await read(file, old, preview)
  if (!preview) cache.set(id, log)
  const { sid, parent, split, stamp, partial, turns, ignore } = log
  const name = turns.find((t) => t.questions.length)?.questions[0]?.split('\n')[0] || ''
  return {
    sid,
    parent,
    split,
    stamp,
    partial,
    ignore,
    name,
    startOrdinal: log.startOrdinal || 0,
    title: log.title,
    turns: preview ? undefined : turns,
  }
}
let queue = Promise.resolve()
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      self.postMessage({ key: data.key, result: await update(data) })
    } catch {
      cache.delete(data.id)
      self.postMessage({ key: data.key, failed: true })
    }
  })
}
