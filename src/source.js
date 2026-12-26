// A read-only source for the existing Home and Projects views.
const shortText = (text, max = 42) => {
  const s = (text || '')
    .replace(/\s+/g, ' ')
    .replace(/^[#*\s>-]+/, '')
    .trim()
  if (s.length <= max) return s
  const cut = s.slice(0, max - 1)
  return (cut.lastIndexOf(' ') > max * 0.55 ? cut.slice(0, cut.lastIndexOf(' ')) : cut) + '…'
}
function phrase(text) {
  return shortText(
    text
      .replace(
        /^(?:please\s+|(?:could|can|would) you (?:please )?|i (?:want|need)(?: you)? to |i(?:'|’)ll )+/i,
        '',
      )
      .split(/[.!?\n](?:\s|$)/)[0],
    34,
  ).replace(/^./, (s) => s.toUpperCase())
}
function phaseOf(t) {
  if (t.stageLabel && t.stepLabel) return { phase: t.stageLabel, title: t.stepLabel, follow: !!t.follow }
  const q = t.questions[0] || ''
  const follow =
    !q ||
    /^(?:yes|ok(?:ay)?|go ahead|please do|keep going|continue|resume|thanks|great|proceed|do it|work on it|what next|next)[.!?,\s]*$/i.test(
      q,
    )
  const source = follow ? t.activity[0]?.text || t.answer : q
  const found = [
    [
      'Verify',
      /\b(test(?:ing|s)?|verify|validation|validate|audit|check|review|confirm|benchmark|proofread)\b/i,
    ],
    ['Release', /\b(publish|release|share|export|ship|deploy|package|submit|deliver)\b/i],
    [
      'Build',
      /\b(build|implement|add|fix|code|make|create|write|enable|set up|change|update|improve|edit|remove|revise|debug|develop)\b/i,
    ],
    ['Design', /\b(plan|design|sketch|prototype|outline|draft|layout|propose)\b/i],
    [
      'Explore',
      /\b(explore|read|search|look|research|investigate|compare|why|what|how|find|inspect|analyze|analyse|explain|show|idea)\b/i,
    ],
  ]
    .map(([name, re]) => [name, source.search(re)])
    .filter((x) => x[1] >= 0)
    .sort((a, b) => a[1] - b[1])[0]
  return { phase: follow ? '' : found?.[0] || '', title: phrase(source) || 'Turn ' + t.number, follow }
}
function handoff(text) {
  const m =
    text.match(/(?:^|\n)\s*#*\s*(?:next steps?|up next)\s*(?:[:—–-]|\n)\s*(?:[-*•]|1[.)])?\s*([^\n]{4,})/i) ||
    text.match(/(?:^|[.?!)]+\s+)next,?\s+(?:i|we)(?:['’]ll| will)\s+([^\n]{4,})/i)
  return m ? phrase(m[1]) : ''
}
const excerpt = (t) =>
  t.caption || t.answer || t.activity.at(-1)?.text || t.questions[0] || (t.portable ? t.title : '')
// Compress a busy turn into contiguous progress groups without dropping any updates.
function progressGroups(t) {
  if (t.activity.length < 2) return []
  const groups = []
  t.activity.forEach((note, j) => {
    const { phase } = phaseOf({ questions: [note.text], activity: [], answer: '' })
    const last = groups.at(-1)
    if (last && phase && phase === last.phase && last.updates < 4) {
      last.eventEnd++
      last.updates++
      last.excerpt = note.text
      last.end = note.time
    } else
      groups.push({
        id: t.id + '-u' + j,
        phase,
        source: 'updates',
        eventStart: j,
        eventEnd: j + 1,
        first: t.number,
        last: t.number,
        title: phrase(note.text) || 'Update ' + (j + 1),
        updates: 1,
        start: note.time,
        end: note.time,
        state: 'Recorded',
        excerpt: note.text,
        excerptType: 'Update',
      })
  })
  if (t.answer)
    groups.push({
      id: t.id + '-reply',
      first: t.number,
      last: t.number,
      source: 'answer',
      title: 'Final reply',
      eventStart: t.activity.length,
      eventEnd: t.activity.length,
      updates: 0,
      start: t.end,
      end: t.end,
      excerpt: t.answer,
      excerptType: 'Reply',
    })
  Object.assign(groups.at(-1), { latest: true, state: t.state })
  return groups
}
function validateGroups(groups) {
  if (
    groups.some((a, i) =>
      groups.some((b, j) => i !== j && a.thread === b.thread && a.first <= b.last && a.last >= b.first),
    )
  )
    throw Error('Remove the overlapping group first.')
}
function outline(xs, groups, edits) {
  const blocks = []
  for (const t of xs) {
    const g = groups.find((g) => g.first <= t.number && g.last >= t.number)
    const last = blocks.at(-1)
    const { phase, title, follow } = phaseOf(t)
    t.title = title
    t.moments = t.portable ? [] : progressGroups(t)
    const renamed = edits?.labels[edits.id + ':' + t.id]
    const stepName = edits?.labels[edits.id + ':step:' + t.id]
    const next = !last || last.g !== g || (!g && (renamed || (phase && phase !== last.phase)))
    if (next) blocks.push({ phase: phase || 'Explore', g, items: [] })
    blocks.at(-1).items.push({ t, follow: follow && !stepName })
  }
  function span(a, b, title) {
    const list = xs.slice(a.number - 1, b.number)
    return {
      id: a.id,
      title,
      first: a.number,
      last: b.number,
      start: a.start,
      end: b.end,
      state: b.state,
      excerpt: excerpt(b),
      excerptType: b.portable ? 'Summary' : b.answer ? 'Reply' : b.activity.length ? 'Update' : 'Request',
      updates: list.reduce((n, t) => n + t.updates, 0),
      interruptions: list.filter((t) => t.state === 'Interrupted').length,
    }
  }
  return blocks.map(({ phase, g, items }) => {
    const first = items[0].t,
      last = items.at(-1).t,
      parts = []
    for (const { t, follow } of items) {
      if (parts.length && follow) parts.at(-1).end = t
      else parts.push({ start: t, end: t })
    }
    const steps = parts.map((p) => span(p.start, p.end, p.start.title))
    const title =
      g?.name ||
      first.stageLabel ||
      (items.length === 1
        ? phaseOf(first).phase && (first.number === 1 || !first.moments.length)
          ? phase
          : first.title
        : blocks.filter((b) => b.phase === phase).length === 1
          ? phase
          : first.title)
    const moments = first === last && first.moments.length > 1 ? first.moments : undefined
    return {
      ...span(first, last, title),
      id: g ? 'g' + g.id : first.id,
      summary: shortText(excerpt(last), 220),
      steps,
      moments,
      earlier: last.earlier,
      source: g ? 'Your group' : last.caption ? 'Terra Medium' : 'Local grouping',
    }
  })
}
function workerReader() {
  const src = document.getElementById('logParser').textContent
  const uri = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))
  const worker = new Worker(uri)
  URL.revokeObjectURL(uri)
  let seq = 0,
    fatal = false
  const requests = new Map()
  worker.onmessage = ({ data }) => {
    const { resolve, reject } = requests.get(data.key)
    requests.delete(data.key)
    data.failed ? reject(Error('File unavailable')) : resolve(data.result)
  }
  worker.onerror = () => {
    fatal = true
    for (const x of requests.values()) x.reject(Error('Reader unavailable'))
    requests.clear()
  }
  return {
    parse: (id, file, preview) =>
      new Promise((resolve, reject) => {
        if (fatal) return reject(Error('Reader unavailable'))
        requests.set(++seq, { resolve, reject })
        worker.postMessage({ key: seq, id, file, preview })
      }),
    close: () => worker.terminate(),
  }
}
function browserSource({ directory = null, files = [], progress }) {
  const reader = workerReader(),
    all = new Map(),
    bySession = new Map(),
    byFile = new Map()
  let serial = 0,
    scanned = 0,
    skipped = 0,
    more = false,
    limit = directory ? 320 : files.length,
    checked = 0
  const prefs = { version: 1, pins: [], names: {}, layout: {}, labels: {}, groups: [], notes: [] }
  const pinSync = { state: 'local', mapOnly: [] }
  // Descend only through the date hierarchy. Do not open unrelated files.
  async function* list(dir, prefix = '', depth = 0) {
    const entries = []
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'directory' && depth < 3 && /^(?:\d{4}|\d{2})$/.test(name)) entries.push([name, h])
      if (h.kind === 'file' && /^rollout-[\w.-]+\.jsonl$/i.test(name)) entries.push([name, h])
    }
    entries.sort(([a], [b]) => b.localeCompare(a))
    for (const [name, h] of entries) {
      if (h.kind === 'directory') yield* list(h, prefix + name + '/', depth + 1)
      else yield { fileKey: prefix + name, handle: h }
    }
  }
  async function* exampleFiles() {
    for (const [i, f] of files.entries()) {
      if (/\.jsonl$/i.test(f.name)) yield { fileKey: String(i), handle: { getFile: async () => f } }
    }
  }
  const meta = (r) => ({
    id: r.id,
    name: r.name,
    real: r.name,
    project: '',
    updated: r.updated,
    archived: false,
  })
  const ordered = () => [...all.values()].sort((a, b) => b.updated - a.updated)
  const recent = () => ordered().map(meta)
  async function readPart(entry, preview, retried = false) {
    const file = await entry.handle.getFile()
    if (!file.size) throw Error('Empty log')
    if (entry.full && entry.mtime === file.lastModified && entry.size === file.size) {
      entry.stale = false
      return true
    }
    let log
    try {
      log = await reader.parse(entry.id, file, preview)
    } catch (error) {
      // Chrome can invalidate a File while Codex appends to it.
      if (directory && !retried) return readPart(entry, preview, true)
      throw error
    }
    if (log.ignore) {
      entry.ignore = true
      return false
    }
    if (!log.sid && !log.name) return false
    if (entry.sid && log.sid !== entry.sid) throw Error('Session changed')
    const updated = file.lastModified / 1000 || log.stamp
    const name = shortText(log.name, 44)
    Object.assign(entry, log, {
      updated,
      name,
      mtime: file.lastModified,
      size: file.size,
      full: !preview,
      stale: false,
    })
    return true
  }
  // A continued chat can span multiple rollout files. Keep their incremental
  // parser caches separate, then join on the recorded session and turn IDs.
  function mergeParts(entry) {
    const parts = [...entry.parts].sort(
      (a, b) => a.startOrdinal - b.startOrdinal || a.fileKey.localeCompare(b.fileKey),
    )
    const head = parts[0]
    const updated = Math.max(...parts.map((p) => p.updated))
    const named = parts.find((p) => p.title)?.title || parts.find((p) => p.name)?.name
    const name = shortText(named, 44) || 'Session · ' + new Date(updated * 1000).toLocaleString()
    const full = parts.every((p) => p.full)
    let turns
    if (full) {
      turns = []
      const seen = new Map()
      for (const part of parts)
        for (const turn of part.turns) {
          const index = turn.originKey ? seen.get(turn.originKey) : null
          if (index != null) {
            if (turn.end >= turns[index].end) turns[index] = turn
          } else {
            if (turn.originKey) seen.set(turn.originKey, turns.length)
            turns.push(turn)
          }
        }
      turns.sort((a, b) => a.start - b.start || a.ordinal - b.ordinal)
      turns = turns.map((t, i) => ({ ...t, id: 't' + (i + 1), number: i + 1 }))
    }
    Object.assign(entry, {
      sid: head.sid,
      parent: parts.find((p) => p.parent)?.parent || '',
      split: parts.find((p) => p.split != null)?.split ?? null,
      full,
      updated,
      name,
      stamp: Math.max(...parts.map((p) => p.stamp)),
      partial: parts.some((p) => p.partial),
      size: parts.reduce((s, p) => s + p.size, 0),
      mtime: updated * 1000,
      stale: false,
      rawTurns: turns,
      turns,
    })
  }
  async function loadEntry(entry) {
    if (!entry) return
    try {
      const changed = []
      for (const part of entry.parts) {
        const next = { ...part }
        if (!(await readPart(next, false))) throw Error('Session unavailable')
        changed.push(next)
      }
      if (!entry.full || changed.some((p, j) => p.turns !== entry.parts[j].turns)) {
        entry.parts = changed
        mergeParts(entry)
      }
      entry.stale = false
    } catch {
      entry.stale = true
    }
  }
  async function scan(extend = false) {
    if (extend) limit += 320
    let n = 0,
      unread = 0
    more = false
    const touched = new Set()
    for await (const descriptor of directory ? list(directory) : exampleFiles()) {
      if (n >= limit) {
        more = true
        break
      }
      n++
      if (byFile.has(descriptor.fileKey)) continue
      const part = { ...descriptor, id: 'f' + ++serial }
      if (!checked || extend) progress('Looking for conversations · ' + n + ' files')
      try {
        if (await readPart(part, true)) {
          let entry = part.sid && bySession.get(part.sid)
          if (!entry) {
            entry = { id: 'p' + (all.size + 1), parts: [] }
            if (part.sid) bySession.set(part.sid, entry)
            all.set(entry.id, entry)
          }
          entry.parts.push(part)
          touched.add(entry)
          byFile.set(part.fileKey, entry)
        } else {
          byFile.set(part.fileKey, null)
          if (!part.ignore) unread++
        }
      } catch {
        unread++
      }
    }
    for (const entry of touched) mergeParts(entry)
    skipped = unread
    scanned = n
    checked = Date.now()
  }
  function activity(r, last) {
    const open = last?.state === 'Open turn'
    const age = Date.now() / 1000 - (r.stamp || r.updated)
    const fresh = age >= -30 && age < 120
    return r.stale
      ? 'Unavailable'
      : !last
        ? 'Unknown'
        : !open
          ? last.state
          : !directory && last.stageLabel
            ? 'Quiet'
            : directory && fresh
              ? 'Active'
              : 'Quiet'
  }
  // A fork can contain just its new messages or replay a shared prefix.
  // Never subtract the parent's length, or infer kinship from similar text.
  function branchView(child, base) {
    const raw = child.rawTurns
    if (!raw) return
    const history = base.rawTurns || []
    let shared = 0
    while (shared < Math.min(raw.length, history.length)) {
      const a = raw[shared],
        b = history[shared]
      if (
        !a.originKey ||
        a.originKey !== b.originKey ||
        a.questions[0] !== b.questions[0] ||
        (child.split != null && b.ordinal >= child.split)
      )
        break
      shared++
    }
    if (child.shared === shared && child.seen === raw) return
    child.shared = shared
    child.seen = raw
    child.turns = shared ? raw.slice(shared).map((t, j) => ({ ...t, id: 't' + (j + 1), number: j + 1 })) : raw
    if (shared)
      child.name =
        shortText(child.turns.find((t) => t.questions.length)?.questions[0]?.split('\n')[0], 44) ||
        'New branch'
  }
  async function relations(rows) {
    const refs = new Map()
    for (const x of all.values()) if (x.sid) refs.set(x.sid, x)
    const wanted = new Set(rows)
    for (const child of all.values()) if (rows.includes(refs.get(child.parent))) wanted.add(child)
    for (const entry of wanted) {
      const parent = refs.get(entry.parent)
      if (parent) wanted.add(parent)
      await loadEntry(entry)
    }
    const links = []
    for (const child of wanted) {
      const base = refs.get(child.parent)
      if (base && base !== child) branchView(child, base)
    }
    for (const child of all.values()) {
      const base = refs.get(child.parent)
      if (!base || base === child) continue
      const split = child.split
      const completed =
        split == null
          ? null
          : base.turns
              ?.filter((t) => {
                const end = t.endOrdinal >= t.ordinal ? t.endOrdinal : t.ordinal
                return Number.isSafeInteger(end) && end < split
              })
              .at(-1)?.number
      const inherited = (child.shared || 0) - (base.shared || 0)
      const after = completed || (inherited > 0 ? inherited : null)
      const turns = child.turns
      links.push({
        parent: base.id,
        child: child.id,
        after,
        count: turns?.length,
        status: turns ? activity(child, turns.at(-1)) : '',
      })
    }
    return { links, refs }
  }
  function row(r, refs) {
    const xs = r.turns || [],
      last = xs.at(-1)
    const status = activity(r, last)
    const q = xs.find((t) => t.questions.length),
      pulse = last?.activity.at(-1)
    const stages = outline(
      xs,
      prefs.groups.filter((g) => g.thread === r.id),
    )
    return {
      ...meta(r),
      count: xs.length,
      status,
      partial: !!r.partial,
      stages,
      goal: shortText(q?.questions[0] || r.name, 75),
      origin: q ? { turn: q.number, text: q.questions[0] } : null,
      nextHint: last && last.state !== 'Interrupted' ? handoff(last.answer || pulse?.text || '') : '',
      createdThreads: xs
        .flatMap((t) => t.created.map((id) => ({ child: refs.get(id)?.id, after: t.number })))
        .filter((l) => l.child && l.child !== r.id),
      current: last?.title,
      pulse: last?.answer ? '' : pulse?.text || '',
      pulseTime: last?.answer ? null : pulse?.time,
      reply: last?.answer || '',
      replyTime: last?.end,
      recentUpdates: last?.updates || 0,
      lastActivity: last?.updates ? last.updates + (last.updates === 1 ? ' update' : ' updates') : '',
      revision: [r.size, r.mtime],
      summaryState: { covered: xs.length, dirty: false, source: 'local' },
    }
  }
  let scanning = null,
    paused = false
  function rescan(extend) {
    return (scanning ??= scan(extend)
      .then(() => {
        paused = false
      })
      .catch(() => {
        paused = true
      })
      .finally(() => {
        scanning = null
      }))
  }
  const info = () => ({
    paused,
    skipped,
    scanned,
    more,
    count: all.size,
    stale: [...all.values()].filter((x) => x.stale).length,
    partial: [...all.values()].filter((x) => x.partial).length,
  })
  async function api(route, payload) {
    const [op, query] = route.split('?'),
      args = new URLSearchParams(query)
    if (op === 'catalog') return { threads: recent(), prefs: structuredClone(prefs), pinSync }
    if (op === 'settings') {
      validateGroups(payload.groups)
      Object.assign(prefs, structuredClone(payload), { version: prefs.version + 1 })
      return structuredClone(prefs)
    }
    if (op === 'state') {
      if (directory && Date.now() - checked > 15000) await rescan(false)
      const rows = args
        .getAll('id')
        .map((id) => all.get(id))
        .filter(Boolean)
      const { links, refs } = await relations(rows)
      return {
        build: 2,
        version: prefs.version,
        shown: rows.map((r) => row(r, refs)),
        recent: recent(),
        pinSync,
        links,
        branchesReady: true,
        summaries: { enabled: false },
      }
    }
    const entry = all.get(args.get('id'))
    if (entry && !entry.full) await relations([entry])
    const turns = entry?.turns || []
    if (op === 'turns') return { turns: turns.slice(+args.get('first') - 1, +args.get('last')) }
    if (op === 'find') {
      const q = args.get('q').toLowerCase()
      return {
        hits: turns
          .flatMap((t) => {
            const text = [t.title, ...t.questions, t.answer, ...t.activity.map((x) => x.text)].find(
              (x) => x && x.toLowerCase().includes(q),
            )
            return text || t.number === Number(q.replace('#', ''))
              ? [{ number: t.number, section: t.title, text: shortText(text || t.title, 140) }]
              : []
          })
          .reverse()
          .slice(0, 40),
      }
    }
    throw Error('This action is unavailable on the web.')
  }
  return {
    info,
    api,
    rescan,
    close: reader.close,
    async open() {
      await scan()
      if (!all.size) throw Error('empty')
      for (const e of ordered()) {
        if (prefs.pins.length === 4) break
        progress('Opening conversation ' + (prefs.pins.length + 1) + '…')
        await loadEntry(e)
        if (e.turns?.length) prefs.pins.push(e.id)
      }
      if (!prefs.pins.length) throw Error('empty')
    },
  }
}
