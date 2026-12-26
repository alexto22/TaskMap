// Portable maps contain summaries and event counts. Never interpret their text
// as links, JS, markup, filenames, CSS or commands. Project keys stay internal.
const mapFileLimit = 8 * 1024 * 1024
function mapProblem(message) {
  return Object.assign(new Error(message), { userMessage: message })
}
function parseMap(raw) {
  const invalid = () => {
    throw mapProblem('Waiting for valid live data.')
  }
  let doc
  try {
    doc = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    invalid()
  }
  if (
    !doc ||
    doc.taskMap !== 1 ||
    !Array.isArray(doc.threads) ||
    !doc.threads.length ||
    doc.threads.length > 100
  )
    invalid()
  function text(s, fallback = '', max = 88) {
    if (s == null) return fallback
    if (typeof s !== 'string') invalid()
    return (
      shortText(s.slice(0, 512).replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' '), max) || fallback
    )
  }
  function timestamp(s) {
    if (s == null) return 0
    const n = typeof s === 'number' ? s : Date.parse(s) / 1000
    if (!Number.isFinite(n) || n < 0 || n > 4102444800) invalid()
    return n
  }
  function key(s) {
    if (typeof s !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(s)) invalid()
    return s
  }
  const ids = new Map()
  const states = new Map([
    ['done', 'Answered'],
    ['open', 'Open turn'],
    ['stopped', 'Interrupted'],
    ['finished', 'Finished'],
    ['unknown', 'Unknown'],
  ])
  let total = 0
  const rows = doc.threads.map((item, j) => {
    const k = key(item?.id)
    if (
      ids.has(k) ||
      !Array.isArray(item.turns) ||
      item.turns.length === 0 ||
      (total += item.turns.length) > 12000
    )
      invalid()
    const name = text(item.name, 'Conversation ' + (j + 1), 64)
    const turns = item.turns.map((v, n) => {
      if (!v || !states.has(v.state)) invalid()
      const first = timestamp(v.start ?? v.time),
        end = timestamp(v.time) || first
      const stage = text(v.stage, 'Work', 48),
        label = text(v.label, 'Turn ' + (n + 1), 64)
      const progress = v.progress ?? []
      if (!Array.isArray(progress) || progress.length > 500) invalid()
      const activity = progress.map((a) => ({
        time: timestamp(a?.time),
        text: text(a?.label, 'Progress recorded', 82),
      }))
      const updates = v.updates ?? activity.length
      if (!Number.isSafeInteger(updates) || updates < activity.length || updates > 1000000) invalid()
      return {
        number: n + 1,
        id: 't' + (n + 1),
        state: states.get(v.state),
        title: label,
        caption: text(v.caption, '', 190),
        earlier: v.earlier === true,
        stageLabel: stage,
        stepLabel: label,
        start: first,
        end,
        updates,
        activity,
        actions: 0,
        questions: [],
        answer: '',
        moments: [],
        opened: [],
        created: [],
        portable: true,
      }
    })
    for (let n = 1; n < turns.length; n++) {
      const a = turns[n - 1],
        b = turns[n]
      b.follow = a.stageLabel === b.stageLabel && a.stepLabel === b.stepLabel
    }
    const terra = item.terra
    if (terra && (!Number.isSafeInteger(terra.covered) || terra.covered < 1 || terra.covered > turns.length))
      invalid()
    const r = {
      terra: terra
        ? {
            covered: terra.covered,
            time: timestamp(terra.time),
            sampled: terra.sampled === true,
            current: terra.current === true,
          }
        : null,
      id: 'map-' + k,
      k,
      name,
      turns,
      partial: item.partial === true,
      pinned: item.pinned === true,
      parent: item.parent == null ? null : key(item.parent),
      after: item.after ?? null,
      updated: timestamp(item.updated) || turns.at(-1).end,
      goal: text(item.goal, name, 100),
      nextHint: text(item.next, '', 100),
    }
    ids.set(k, r)
    return r
  })
  // A bad fork must not make Home recursive, point to a guessed turn or cause
  // a half-written replacement to discard the last verified map.
  for (const r of rows) {
    if (!r.parent && r.after != null) invalid()
    const chain = new Set()
    for (let x = r; x.parent; x = ids.get(x.parent)) {
      if (chain.has(x.k) || !ids.has(x.parent)) invalid()
      chain.add(x.k)
      if (
        x.after != null &&
        (!Number.isSafeInteger(x.after) || x.after < 1 || x.after > ids.get(x.parent).turns.length)
      )
        invalid()
    }
  }
  const stats = doc.summaries
  if (
    stats &&
    (!['calls', 'input', 'output', 'total', 'covered', 'pending'].every(
      (k) => Number.isSafeInteger(stats[k]) && stats[k] >= 0,
    ) ||
      !/^[a-z]{1,20}$/.test(stats.state))
  )
    invalid()
  return {
    summaries: stats
      ? {
          state: stats.state,
          covered: stats.covered,
          total: stats.total,
          calls: stats.calls,
          input: stats.input,
          output: stats.output,
          running: stats.running,
        }
      : null,
    rows,
    ids,
    helper: doc.generatedBy === 'task-map-local-v1',
    live: doc.live === true,
    captured: timestamp(doc.captured),
    skipped: Number.isSafeInteger(doc.skipped) && doc.skipped > 0 ? doc.skipped : 0,
  }
}

function portableSource({ reader }) {
  let data = null,
    lastFile = '',
    reading = null,
    paused = false,
    closed = false,
    basePins = []
  const prefs = { version: 1, pins: [], names: {}, layout: {}, labels: {}, groups: [], notes: [] }
  const pinSync = { state: 'local', mapOnly: [] }
  const available = () =>
    !!reader && !paused && data?.live && data.captured > 0 && Math.abs(Date.now() / 1000 - data.captured) < 35
  function statusOf(r) {
    const last = r.turns.at(-1)
    if (last.state !== 'Open turn') return last.state
    if (!available()) return 'Paused'
    const age = Date.now() / 1000 - last.end
    return age >= -30 && age < 120 ? 'Active' : 'Quiet'
  }
  const meta = (r) => ({
    id: r.id,
    name: r.name,
    real: r.name,
    project: '',
    updated: r.updated,
    archived: false,
  })
  function view(r) {
    const xs = r.turns,
      last = xs.at(-1)
    if (!r.stages || r.version !== prefs.version) {
      r.stages = outline(
        xs,
        prefs.groups.filter((g) => g.thread === r.id),
        { id: r.id, labels: prefs.labels },
      )
      r.version = prefs.version
    }
    const stages = r.stages
    const note = last.activity.at(-1)
    return {
      ...meta(r),
      stages,
      goal: r.goal,
      count: xs.length,
      status: statusOf(r),
      partial: r.partial,
      origin: null,
      nextHint: r.nextHint,
      createdThreads: [],
      current: last.title,
      portable: true,
      pulse: (!last.earlier && last.caption) || note?.text || '',
      pulseTime: !last.earlier && last.caption ? last.end : note?.time || last.end,
      reply: '',
      replyTime: last.end,
      recentUpdates: last.updates,
      lastActivity: last.updates ? count(last.updates, 'update') : '',
      revision: [r.updated, xs.length, last.updates],
      summaryState: {
        covered: r.terra?.covered || 0,
        dirty: !r.terra?.current,
        source: r.terra ? 'terra' : 'local',
        time: r.terra?.time || 0,
        sampled: r.terra?.sampled || false,
        loading: data.summaries?.running === r.k,
        state: data.summaries?.state,
      },
    }
  }
  async function read() {
    if (closed) return
    const raw = await reader()
    if (closed) return
    if (typeof raw !== 'string' || raw.length > mapFileLimit) throw mapProblem('Invalid update.')
    if (raw === lastFile && !paused) return
    const parsed = parseMap(raw)
    if (!parsed.helper || !parsed.captured || (!parsed.live && !data))
      throw mapProblem('Waiting for live updates.')
    if (!data && Math.abs(Date.now() / 1000 - parsed.captured) >= 35)
      throw mapProblem('Updates have stopped. Ask Codex to restart live tracking before connecting.')
    if (data && (!parsed.live || Math.abs(Date.now() / 1000 - parsed.captured) >= 35)) {
      data.live = false
      lastFile = raw
      paused = false
      return
    }
    if (closed) return
    // Follow changes in exported pins without undoing explicit choices in
    // this tab. The source never receives edits from the website.
    const selected = parsed.rows.filter((r) => r.pinned)
    const incoming = (selected.length ? selected : parsed.rows.slice(0, 4)).map((r) => r.id)
    const removed = new Set(basePins.filter((id) => !prefs.pins.includes(id)))
    const present = new Set(parsed.rows.map((r) => r.id))
    const added = prefs.pins.filter((id) => !basePins.includes(id) && present.has(id))
    prefs.pins = [...new Set([...incoming.filter((id) => !removed.has(id)), ...added])]
    basePins = incoming
    data = parsed
    lastFile = raw
    paused = false
  }
  async function refreshFile() {
    if (!reader || closed) return
    if (!reading)
      reading = read()
        .catch(() => {
          paused = true
        })
        .finally(() => {
          reading = null
        })
    await reading
  }
  const info = () => ({
    summaries: data?.summaries,
    count: data?.rows.length || 0,
    skipped: data?.skipped || 0,
    partial: data?.rows.filter((x) => x.partial).length || 0,
    paused,
    live: !!available(),
    outdated: !!(data && reader && !available() && !paused),
    captured: data?.captured,
    watching: !!reader,
    portable: true,
    hasPins: data?.rows.some((r) => r.pinned),
  })
  async function api(route, payload) {
    const [op, query] = route.split('?'),
      args = new URLSearchParams(query)
    if (op === 'catalog') return { threads: data.rows.map(meta), prefs: structuredClone(prefs), pinSync }
    if (op === 'settings') {
      validateGroups(payload.groups)
      Object.assign(prefs, structuredClone(payload), { version: prefs.version + 1 })
      return structuredClone(prefs)
    }
    if (op === 'state') {
      await refreshFile()
      const keep = new Set([...args.getAll('id'), ...prefs.pins])
      const links = data.rows
        .filter((r) => r.parent)
        .map((r) => ({
          parent: data.ids.get(r.parent).id,
          child: r.id,
          after: r.after,
          count: r.turns.length,
          status: statusOf(r),
        }))
      return {
        build: 2,
        version: prefs.version,
        shown: data.rows.filter((r) => keep.has(r.id)).map(view),
        recent: data.rows.map(meta),
        links,
        pinSync,
        branchesReady: true,
        summaries: data.summaries,
        filePins: [...prefs.pins],
        replaceCatalog: true,
      }
    }
    const xs = data.rows.find((r) => r.id === args.get('id'))?.turns || []
    if (op === 'turns') return { turns: xs.slice(+args.get('first') - 1, +args.get('last')) }
    if (op === 'find') {
      const q = (args.get('q') || '').toLowerCase()
      return {
        hits: xs
          .flatMap((t) => {
            const hit = [t.title, t.stageLabel, ...t.activity.map((a) => a.text)].find((s) =>
              s.toLowerCase().includes(q),
            )
            return hit || t.number === Number(q.replace('#', ''))
              ? [{ number: t.number, section: t.title, text: hit || t.title }]
              : []
          })
          .reverse()
          .slice(0, 40),
      }
    }
    throw Error('Unavailable for map exports')
  }
  return {
    api,
    open: read,
    info,
    close() {
      closed = true
      data = null
      reader = null
    },
  }
}
