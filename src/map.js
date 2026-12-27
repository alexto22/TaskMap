'use strict'
// Standalone browser client. Session text only enters the DOM as escaped text.
const $ = (selector, root = document) => root.querySelector(selector)
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
const el = (id) => document.getElementById(id)
const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
const icons = {
  link: '<path d="M10 13a4.5 4.5 0 0 0 6.5.5l4-4A4.6 4.6 0 0 0 14 3l-2 2M14 11a4.5 4.5 0 0 0-6.5-.5l-4 4A4.6 4.6 0 0 0 10 21l2-2"/>',
  digest: '<path d="M11 3H5v18h14V9M11 3l8 6h-8Z"/><path d="M8.5 13h7M8.5 16.5h5"/>',
  check: '<path d="m5 12 4 4L19 6" stroke-width="2.4"/>',
  live: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/>',
  dot: '<circle cx="12" cy="12" r="6" stroke="none" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  forward: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  more: '<path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  pin: '<path d="M8 3h8v2l-1 1v5l4 4H5l4-4V6L8 5zM12 15v6"/>',
  unpin: '<path d="M10 3h6v2l-1 1v5l4 4M16 15H5l4-4V8M12 15v6M3 3l18 18"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  edit: '<path d="M4 20l4-1L20 7l-3-3L5 16l-1 4zM14 7l3 3"/>',
  branch: '<path d="M6 5v14m0-6c9 0 12-3 12-7"/><circle cx="18" cy="5" r="2"/><circle cx="6" cy="19" r="2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  fit: '<path d="M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5"/>',
  grip: '<path d="M9 5h.1M9 12h.1M9 19h.1M15 5h.1M15 12h.1M15 19h.1" stroke-width="3"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  restore: '<path d="M4 5v6h6M4 11a8 8 0 1 1 2 7"/>',
  clipboard: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H3V3h12v2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
  book: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 4v16"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5m0 4h.1"/>',
}
function icon(key, size = 16) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" class="' +
    (key === 'live' ? 'liveMark' : '') +
    '">' +
    icons[key] +
    '</svg>'
  )
}
function btn(cmd, id, label, pic = '', cl = 'btn', extra = '') {
  return (
    '<button type="button" data-cmd="' +
    cmd +
    '" data-id="' +
    esc(id) +
    '" class="' +
    cl +
    '" ' +
    extra +
    '>' +
    (pic ? icon(pic) : '') +
    esc(label) +
    '</button>'
  )
}
const tool = (cmd, id, label, pic, extra = '') =>
  btn(cmd, id, '', pic, 'icon', 'aria-label="' + esc(label) + '" title="' + esc(label) + '" ' + extra)
const count = (n, noun = 'turn') => n + ' ' + noun + (n === 1 ? '' : 's')
const sizeOf = (s) => s.last - s.first + 1
const range = (s) => (s.last === s.first ? 'Turn ' + s.last : 'Turns ' + s.first + '–' + s.last)
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const dayYear = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const hm = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const hms = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})
const dateOf = (n) => new Date(typeof n === 'number' ? n * 1000 : n)
const timeStr = (n) => (n ? hm.format(dateOf(n)) : '')
const stamp = (n) => (n ? hms.format(dateOf(n)) : '')
const dateStr = (n) => (n ? day.format(dateOf(n)) : '')
const recent = (n) =>
  n ? (dateOf(n).toDateString() === new Date().toDateString() ? timeStr(n) : dateStr(n)) : ''
const fullDate = (n) => (n ? dayYear.format(dateOf(n)) + ' · ' + timeStr(n) : '')
const viewport = el('viewport'),
  dock = el('dock'),
  library = el('library'),
  toolbar = el('toolbar')
const menu = el('menu'),
  editor = el('editor'),
  drawer = el('drawer'),
  finder = el('find')
const threads = new Map(),
  records = new Map()
let links = [],
  cfg,
  page = 'home',
  focusId = '',
  selection = null,
  dockDismissed = false
let lastSync = 0,
  renderKey = '',
  refreshing = false,
  pending = false,
  saving = false,
  seq = 0,
  version = 0
let drag = null,
  pan = null,
  dragSource = '',
  pickerOpen = false,
  limit = 60,
  zoom = 1,
  resizeFrame = 0,
  toastTimer
let pinInfo = { state: 'local' }
const mapOnly = (i) => pinInfo.mapOnly?.includes(i)
const hasSidebar = () => pinInfo.state === 'linked'

let progressRoute = null
let detailKey = '',
  librarySearch = '',
  busyDetails = false
let remembered = { home: null, board: null },
  scrolls = { home: [0, 0], board: [0, 0], custom: [0, 0] }
const nameOf = (i) => cfg.names[i] || threads.get(i)?.name || records.get(i)?.name || 'Unavailable thread'
const rec = (i) =>
  records.get(i) || {
    id: i,
    count: 0,
    stages: [],
    status: lastSync ? 'Unavailable' : 'Loading',
    updated: 0,
  }
const plans = (i) => cfg.notes.filter((n) => n.thread === i)
const groupsFor = (i) => (cfg.groups || []).filter((g) => g.thread === i)
const pinned = (i) => cfg.pins.includes(i)
const onMap = (i) => Object.hasOwn(cfg.layout, i)
const stageKey = (i, s) => i + ':' + s.id
const parts = (s) => s.moments || s.steps
const titleOf = (i, s) => cfg.labels[stageKey(i, s)] || s.title
const stepKey = (i, z) => i + ':step:' + z.id
const stepTitle = (i, z) => cfg.labels[stepKey(i, z)] || z.title
const activeIds = () =>
  page === 'board' ? Object.keys(cfg.layout) : page === 'home' ? cfg.pins : [mindId].filter(Boolean)
const parentOf = (i) => links.find((l) => l.child === i)
function notice(text, undo) {
  clearTimeout(toastTimer)
  const bar = el('toast')
  bar.textContent = text
  if (undo) {
    const b = document.createElement('button')
    b.textContent = 'Undo'
    b.onclick = () => {
      bar.hidePopover()
      undo()
    }
    bar.append(b)
  }
  if (!bar.matches(':popover-open')) bar.showPopover()
  toastTimer = setTimeout(() => bar.hidePopover(), undo ? 6000 : 3600)
}
const api = (route, payload) => webSource.api(route, payload)
function remember(list) {
  for (const x of list) threads.set(x.id, x)
}
async function load() {
  const d = await api('catalog')
  cfg = d.prefs
  pinInfo = d.pinSync || { state: 'local' }
  cfg.labels ??= {}
  cfg.groups ??= []
  threads.clear()
  remember(d.threads)
  version++
}
const saveEdits = (_, draft) => api('settings', draft)
async function save(change, message, undo) {
  if (saving) {
    notice('Saving the last change. Please try again.')
    return false
  }
  saving = true
  try {
    const d = structuredClone(cfg)
    change(d)
    cfg = await saveEdits(cfg, d)
    version++
    if (message) notice(message, undo)
    render(true)
    return true
  } catch (e) {
    if (e.code === 409) {
      await load()
      render(true)
    } else render(true)
    notice(
      e.code === 409
        ? 'A different window saved changes. Please try again.'
        : 'Change not saved. ' + e.message,
    )
    return false
  } finally {
    saving = false
    refresh()
  }
}
function sync(state) {
  const meta = webSource.info?.()
  const paused = state === 'offline' || meta?.paused || meta?.stale
  const demo = webMode === 'demo'
  const live = !paused && !demo && !!meta?.live
  $('.sync').dataset.state = demo ? 'local' : live ? 'online' : 'offline'
  el('syncText').textContent = demo ? 'Demo' : live ? 'Live' : paused ? 'Reconnecting' : 'Paused'
  const summaries = meta?.summaries
  let indicator = el('terraIndicator')
  if (summaries && !indicator) {
    indicator = document.createElement('span')
    indicator.id = 'terraIndicator'
    $('.sync').append(indicator)
  }
  if (indicator && summaries) {
    const state = summaries.state
    const label =
      state === 'current'
        ? 'Terra Medium'
        : state === 'working'
          ? 'Summarizing…'
          : state === 'waiting'
            ? 'Terra ' + summaries.covered + '/' + summaries.total
            : state === 'paused' || state === 'unknown'
              ? 'Summaries paused'
              : state === 'budget'
                ? 'Daily limit'
                : 'Check summaries'
    indicator.textContent = label
    indicator.hidden = !live
  }
  $('.sync').title = summaries ? 'Live tracking and Terra Medium usage' : 'Session source and privacy'
}
function watchIds() {
  // Opening Home should not pull every unpinned conversation in Projects.
  const extra = page === 'board' ? Object.keys(cfg.layout) : page === 'custom' ? [mindId] : []
  return [...new Set([...cfg.pins, ...extra, focusId].filter(Boolean))]
}
async function refresh() {
  if (!cfg) return
  if (refreshing) {
    pending = true
    return
  }
  if (saving || drag || pan || dragSource) return
  refreshing = true
  try {
    let ticket = version
    const ids = watchIds()
    const project = page === 'custom' && mindId && !focusId ? mindId : ''
    const args = new URLSearchParams()
    for (const id of ids) args.append('id', id)
    if (project) args.set('project', project)
    const result = await api('state?' + args)
    if (ticket !== version || saving || drag || pan || dragSource) {
      pending = true
      return
    }
    if (result.build !== 2) throw Error('Service is being updated')
    if (cfg.version !== result.version) {
      pending = true
      return
    }
    pinInfo = result.pinSync || { state: 'local' }
    const beforeCount = threads.size
    if (result.replaceCatalog) {
      threads.clear()
      cfg.pins = result.filePins
      const kept = new Set(result.recent.map((t) => t.id))
      for (const id of records.keys()) if (!kept.has(id)) records.delete(id)
    }
    remember(result.recent)
    if (beforeCount !== threads.size && finder.open && el('findInput')) el('findInput').oninput?.()
    links = result.links
    if (project) {
      loadedProject = project
      branchesReady = result.branchesReady !== false
      if (!branchesReady) pending = true
    } else loadedProject = ''
    const shown = new Set()
    for (const row of result.shown) {
      // Respect an open turn when a summary groups its neighbours differently.
      const previous = records.get(row.id)
      const refreshOutline = previous?.summaryState?.time !== row.summaryState?.time
      if (refreshOutline && previous?.stages?.length) {
        if (row.id === focusId && focusStage && !pendingTurn) {
          const z = currentStep()
          if (z) {
            pendingTurn = selectedTurn || z.last
            pendingMoment = selectedTurn ? null : (z.eventStart ?? null)
          }
        }
        if (row.id === selection?.i && !selection.follow) {
          const before = stageOf(row.id, selection.id)
          const replacement =
            before && row.stages.find((s) => s.first <= before.first && s.last >= before.first)
          if (replacement) selection.id = replacement.id
        }
      }
      records.set(row.id, row)
      shown.add(row.id)
    }

    for (const i of ids) if (!shown.has(i)) records.delete(i)
    lastSync = Date.now()
    sync('online')
    if (el('connection').open && webMode === 'map') showConnection()
    if (drawer.open) {
      updatePanel()
      refreshProgress()
    }
    const relevant = focusId ? [focusId] : activeIds()
    const key = JSON.stringify([
      page,
      focusId,
      cfg.version,
      pinInfo,
      webMode === 'map' && [webSource.info().live, webSource.info().hasPins],
      relevant.map((i) => {
        const r = rec(i)
        return [
          r.id,
          r.count,
          r.status,
          r.partial,
          r.unlabelled,
          recent(r.updated),
          nameOf(i),
          r.lastActivity,
          r.current,
          r.pulse,
          r.pulseTime,
          r.reply,
          r.replyTime,
          r.recentUpdates,
          r.summaryState?.dirty,
          r.summaryState?.time,
          plans(i).length,
          r.stages,
        ]
      }),
      links,
      project && [
        branchesReady,
        rec(project).origin,
        rec(project).goal,
        rec(project).createdThreads,
        rec(project).nextHint,
        cfg.pins.map((i) => [nameOf(i), rec(i).status]),
      ],
    ])
    const paused = editor.open || menu.matches(':popover-open') || window.getSelection()?.toString()
    if (!paused) {
      if (key !== renderKey) {
        renderKey = key
        render(false)
      }
      // A selection or an open menu may have deferred a prior update.
      if (
        focusId &&
        currentStep() &&
        !busyDetails &&
        detailKey !== detailVersion() &&
        document.activeElement?.id !== 'activitySearch'
      )
        loadDetail(true)
    }
    if (progressRoute && !editor.open && !finder.open && !drawer.open) {
      const { id, n } = progressRoute
      progressRoute = null
      const wanted = rec(id).stages.find((s) => s.first <= n && s.last >= n)
      if (wanted) {
        if (!focusId && page === 'home' && pinned(id)) select(id, wanted.id, true)
        progressPanel(id, n)
      } else {
        notice('This turn is no longer available.')
        history.replaceState(null, '', '#home')
      }
    }
  } catch (e) {
    sync('offline')
  } finally {
    refreshing = false
    if (pending) {
      pending = false
      setTimeout(refresh, 80)
    }
  }
}
function stateFor(i, s) {
  const r = rec(i)
  if (s.source === 'actions' && s.exit) return 'Nonzero'
  if (s.eventStart != null && !s.latest) return 'Recorded'
  if (s.last === r.count) return r.status
  return s.state === 'Interrupted' ? 'Interrupted' : s.state === 'Open turn' ? 'Unknown' : 'Done'
}
const tone = (s) =>
  ({
    Answered: 'done',
    Finished: 'done',
    Done: 'done',
    Recorded: 'done',
    Nonzero: 'failed',
    Active: 'active',
    Interrupted: 'failed',
    Quiet: 'quiet',
    Paused: 'quiet',
  })[s] || 'neutral'
const glyph = (s) =>
  ({ done: 'check', active: 'live', failed: 'close', quiet: 'clock', neutral: 'dot' })[tone(s)]
function status(s, text) {
  return '<span class="status ' + tone(s) + '">' + icon(glyph(s), 14) + esc(text || s) + '</span>'
}
function liveLabel(i, s) {
  const r = rec(i),
    last = parts(s).at(-1),
    step = last && stepTitle(i, last)
  const useful = (text) =>
    text &&
    text !== titleOf(i, s) &&
    text.length <= 26 &&
    !/^\d+ updates?$/.test(text) &&
    !(r.recentUpdates > 1 && /^(restore checkpoint|continue work|resume|first update)$/i.test(text))
  const fresh = r.summaryState?.covered === r.count && !r.summaryState.dirty
  if (fresh && useful(step) && last.last === last.first && !/^resume\b/i.test(step)) return step
  if (useful(r.current) && /^(?:phase|rounds?) /i.test(r.current)) return r.current
  return r.lastActivity || recent(r.pulseTime || r.updated)
}
function summaryStatus(i, s) {
  const r = rec(i),
    state = stateFor(i, s)
  if (state === 'Active') {
    const note = liveLabel(i, s)
    return status(state, 'Active' + (note ? ' · ' + note : ''))
  }
  if (state === 'Quiet') return status(state, 'Quiet · ' + recent(r.updated))
  if (state === 'Interrupted') return status(state, 'Interrupted')
  if (s.interruptions) return status('Quiet', count(sizeOf(s)) + ' · ' + s.interruptions + ' stopped')
  if (state === 'Answered' || state === 'Finished')
    return status(
      state,
      (state === 'Answered' ? 'Replied' : 'Finished') +
        (s.end || r.updated ? ' · ' + recent(s.end || r.updated) : ''),
    )
  return status(state, state === 'Done' ? 'Done · ' + count(sizeOf(s)) : state)
}
function projectInfo(i) {
  const r = rec(i)
  if (!r.count) return esc(r.status)
  return (
    count(r.count) +
    (r.updated ? ' · ' + recent(r.updated) : '') +
    (plans(i).length ? ' · ' + count(plans(i).length, 'plan') : '') +
    (r.partial ? ' · Partial' : r.unlabelled ? ' · Turn numbers' : '')
  )
}
function forkHint(i) {
  const f = parentOf(i)
  return f ? 'Forked from ' + nameOf(f.parent) + (f.after ? ' after turn ' + f.after : '') : ''
}
function subTitle(i) {
  const f = parentOf(i)
  return f
    ? '<span class="forkBadge" title="' +
        esc(forkHint(i)) +
        '">' +
        icon('branch', 13) +
        count(rec(i).count) +
        '</span>' +
        (rec(i).updated ? ' · ' + recent(rec(i).updated) : '')
    : projectInfo(i)
}
function opening(i, cl = 'project node') {
  const r = rec(i),
    f = parentOf(i)
  const origin =
    f?.after && threads.has(f.parent)
      ? btn(
          'origin',
          f.parent,
          'Fork at #' + f.after,
          'branch',
          'originLink',
          'title="' + esc(forkHint(i)) + '" aria-label="' + esc(forkHint(i)) + '" data-n="' + f.after + '"',
        )
      : ''
  const forks = links.filter((l) => l.parent === i && !l.created)
  const single = forks.length === 1 ? forks[0] : null
  const tip = single
    ? 'Open ' +
      nameOf(single.child) +
      (single.after ? ' · Fork at turn ' + single.after : '') +
      (single.count ? ' · ' + count(single.count) : '')
    : 'Show branches for ' + nameOf(i)
  const shortcut =
    forks.length && !origin && !mapOnly(i)
      ? '<span aria-hidden="true">·</span>' +
        btn(
          single ? 'mindProject' : 'homeBranches',
          single?.child || i,
          single ? (single.after ? 'Branch at #' + single.after : '1 branch') : forks.length + ' branches',
          'branch',
          'originLink homeBranch',
          'title="' + esc(tip) + '" aria-label="' + esc(tip) + '"' + (single ? '' : ' aria-haspopup="true"'),
        )
      : ''
  const meta = mapOnly(i)
    ? 'Map only · ' + count(r.count)
    : origin
      ? count(r.count) + '<span aria-hidden="true">·</span>' + origin
      : shortcut
        ? count(r.count) + shortcut
        : subTitle(i)
  return (
    '<div class="' +
    cl +
    '" data-origin="' +
    i +
    '"><div class="name">' +
    '<button class="projectTitle" data-id="' +
    i +
    '" data-cmd="focus" title="Open ' +
    esc(nameOf(i)) +
    '"><strong>' +
    esc(nameOf(i)) +
    '</strong></button><small>' +
    meta +
    '</small></div>' +
    tool('menu', i, 'Options for ' + nameOf(i), 'more', 'aria-haspopup="true"') +
    '</div>'
  )
}
function ordered(ids) {
  const set = new Set(ids),
    seen = new Set(),
    out = []
  function visit(i) {
    if (seen.has(i)) return
    seen.add(i)
    out.push(i)
    links.filter((l) => l.parent === i && set.has(l.child)).forEach((l) => visit(l.child))
  }
  ids.filter((i) => !set.has(parentOf(i)?.parent)).forEach(visit)
  ids.forEach(visit)
  return out
}
const wide = matchMedia('(min-width:1240px)')
function recentStages(i) {
  const all = rec(i).stages,
    capacity = page === 'home' && (wide.matches || mobile()) ? 4 : 3
  if (all.length <= capacity) return all
  const chosen = selection?.i === i ? all.findIndex((s) => s.id === selection.id) : -1
  if (page !== 'home') {
    const first = chosen >= 0 && chosen < all.length - capacity + 1 ? all[chosen] : all[0]
    return [first, ...all.slice(1 - capacity)]
  }
  const list = [0, ...Array.from({ length: capacity - 1 }, (_, n) => all.length - capacity + 1 + n)]
  if (chosen > 0 && !list.includes(chosen)) list[1] = chosen
  return list.map((n) => all[n])
}
function isSelected(i, s) {
  return selection?.i === i && selection?.id === s.id
}
function moreStages(i, n, cl) {
  return n > 0
    ? btn(
        'all',
        i,
        cl === 'stack' ? '+' + n : 'All ' + rec(i).stages.length,
        '',
        cl,
        'aria-label="Show all stages for ' +
          esc(nameOf(i)) +
          '" title="' +
          esc(count(n, 'hidden stage') + ' · Show all') +
          '" aria-haspopup="true"',
      )
    : ''
}
function paint(node, html) {
  if (node._rendered === html) return
  node.innerHTML = html
  node._rendered = html
}
function projectLane(i) {
  const r = rec(i),
    visible = homeFold(i) ? [] : recentStages(i),
    fork = parentOf(i)
  const idToIndex = new Map(r.stages.map((s, n) => [s.id, n]))
  const cells = visible
    .map((s, k) => {
      const a = idToIndex.get(s.id),
        b = visible[k + 1] ? idToIndex.get(visible[k + 1].id) : a + 1
      const omitted = r.stages.slice(a + 1, b),
        last = s.last === r.count
      const describe = omitted
        .slice(0, 4)
        .map((x) => titleOf(i, x))
        .join(' · ')
      const fold = omitted.length
        ? btn(
            'summary',
            i,
            '+' + omitted.length,
            '',
            'stack',
            'aria-label="Show all stages for ' +
              esc(nameOf(i)) +
              '. ' +
              esc(count(omitted.length, 'stage')) +
              ' hidden after ' +
              esc(titleOf(i, s)) +
              '" title="' +
              esc(describe) +
              (omitted.length > 4 ? '…' : '') +
              ' · Show all stages" aria-haspopup="dialog"',
          )
        : ''
      if (homeFold(i, s)) return homeCompact(i, s, fold)
      const tooltip = titleOf(i, s) + ' · ' + range(s) + (last && r.pulse ? '\n' + r.pulse : '')
      return (
        '<div class="slot' +
        (last ? ' latest' : '') +
        '">' +
        '<button data-cmd="select" data-id="' +
        i +
        '" data-stage="' +
        esc(s.id) +
        '" aria-pressed="' +
        isSelected(i, s) +
        '" class="node ' +
        tone(stateFor(i, s)) +
        '" title="' +
        esc(tooltip) +
        '"><span class="label">' +
        esc(titleOf(i, s)) +
        '</span>' +
        summaryStatus(i, s) +
        '</button>' +
        childTool(i, s) +
        fold +
        '</div>'
      )
    })
    .join('')
  return (
    '<div role="group" aria-label="' +
    esc(nameOf(i)) +
    '" class="lane ' +
    (visible.length === 4 ? 'four ' : '') +
    (fork && pinned(fork.parent) ? 'fork' : '') +
    '" data-stages="' +
    visible.length +
    '" data-lane="' +
    i +
    '">' +
    opening(i) +
    (homeFold(i) ? foldedProject(i) : cells) +
    '</div>'
  )
}
function empty(title, description, html = '') {
  return '<div class="empty"><h2>' + esc(title) + '</h2><p>' + esc(description) + '</p>' + html + '</div>'
}
function home() {
  const order = ordered(cfg.pins)
  const total = order.filter((i) => rec(i).status === 'Active').length
  const remote = pinInfo.remote || 0
  const label =
    webMode === 'demo'
      ? 'Fictional projects'
      : !webSource.info().live
        ? 'Updates paused · Ask Codex to resume'
        : webSource.info().hasPins
          ? 'Following Codex pins · Edits stay here'
          : 'Live · Edits stay here'
  const help = 'View source and access details'
  const detail =
    pinInfo.state === 'loading'
      ? ''
      : btn(
          'sync',
          '',
          label,
          'link',
          'pinSource' + (pinInfo.state === 'paused' ? ' warn' : ''),
          'title="' + esc(help) + '" aria-label="Session source · ' + esc(label) + '" aria-haspopup="dialog"',
        )
  toolbar.innerHTML =
    '<div class="homeIntro"><div class="titles"><h1>Home</h1><small>' +
    (remote && !pinInfo.mapOnly?.length ? order.length + ' local' : count(order.length, 'project')) +
    (remote ? ' · ' + remote + ' remote' : '') +
    (total ? ' · ' + total + ' active' : '') +
    '</small>' +
    '</div>' +
    detail +
    '</div>' +
    btn(
      'pinSearch',
      '',
      'Pin thread',
      'plus',
      'btn',
      'aria-haspopup="dialog" title="' +
        (hasSidebar() ? 'Pin a thread in Codex and on this map' : 'Find a thread to pin') +
        '"',
    )
  if (!order.length) {
    viewport.innerHTML = empty(
      'No pinned threads',
      'Pin any conversation to follow it here.',
      btn('pinSearch', '', 'Find a thread', 'search'),
    )
    return
  }
  // Keep stable nodes while another project is updating.
  if (!el('lanes') || el('lanes').dataset.ids !== order.join(' ')) {
    viewport.innerHTML = '<div id="lanes"><svg class="wires" aria-hidden="true"></svg></div>'
    el('lanes').dataset.ids = order.join(' ')
    el('lanes').style.setProperty('--rows', order.length)
    el('lanes').classList.toggle('many', order.length >= 5)
    el('lanes').classList.toggle('compact', order.length >= 7)
  }
  const root = el('lanes')
  for (const i of order) {
    const lane = $('[data-lane="' + i + '"]', root),
      html = projectLane(i)
    if (lane?._rendered === html) continue
    if (lane) lane.outerHTML = html
    else root.insertAdjacentHTML('beforeend', html)
    $('[data-lane="' + i + '"]', root)._rendered = html
  }
}
function stageOf(i, id) {
  const s = rec(i).stages
  return s.find((x) => x.id === id) || s.at(-1)
}
function partStatus(i, z) {
  const state = stateFor(i, z)
  if (z.source === 'answer') return status(state, 'Replied · ' + recent(z.start))
  if (state === 'Nonzero') return status(state, 'Exit ' + z.exit + ' · ' + stamp(z.start))
  if (z.eventStart != null)
    return status(
      state,
      (state === 'Active'
        ? 'Active'
        : state === 'Interrupted'
          ? 'Stopped'
          : state === 'Quiet'
            ? 'Quiet'
            : recent(z.start)) + (z.updates ? ' · ' + count(z.updates, 'update') : ''),
    )
  return status(state, range(z) + (z.updates ? ' · ' + count(z.updates, 'update') : ''))
}
function dockView() {
  const i = selection?.i,
    s = i && stageOf(i, selection.id)
  dock.hidden = !s || !!focusId || page === 'custom'
  if (dock.hidden) {
    paint(dock, '')
    return
  }
  const r = rec(i)
  const all = parts(s),
    older = Math.max(0, all.length - 5)
  const steps = all
    .slice(older)
    .map((z, j) => {
      const direct = page === 'home' && z.first === z.last && z.eventStart == null && z.updates > 0
      const attrs = direct
        ? 'data-cmd="progress" data-n="' +
          z.first +
          '" aria-haspopup="dialog" title="See progress in turn ' +
          z.first +
          '"'
        : 'data-cmd="step" data-stage="' + esc(s.id) + '" data-step="' + (older + j) + '"'
      if (page === 'home' && homeFold(i, s, z)) return homeCompact(i, s, '', z)
      return (
        (page === 'home' ? '<div class="childStep">' : '') +
        '<button class="stepNode ' +
        tone(stateFor(i, z)) +
        '" data-id="' +
        i +
        '" ' +
        attrs +
        '><span class="label">' +
        esc(stepTitle(i, z)) +
        '</span>' +
        partStatus(i, z) +
        '</button>' +
        (page === 'home' ? childTool(i, s, z) + '</div>' : '')
      )
    })
    .join('')
  const current = s.last === r.count
  const update =
    current && r.pulse && r.status !== 'Interrupted' && (r.status === 'Active' || r.status === 'Quiet')
  const isHome = page === 'home'
  const replied = isHome && current && r.reply && r.status === 'Answered'
  const caption = update ? r.pulse : replied ? r.reply : s.summary || range(s)
  const latestLink =
    isHome && !current
      ? btn('latest', i, 'Latest', 'forward', 'flat latestLink', 'title="Jump to the latest stage"')
      : ''
  const stepSummary = isHome ? tool('summary', i, 'Thread summary', 'digest', 'aria-haspopup="dialog"') : ''
  const phaseTitle = replied
    ? 'Reply · ' + recent(r.replyTime)
    : update && isHome
      ? 'Latest · ' + recent(r.pulseTime || r.updated)
      : recent(r.pulseTime || r.updated)
  const canInspect = isHome && current && (r.recentUpdates || replied)
  const earlierTurn = isHome && !current && s.first === s.last && s.updates
  const prefix = earlierTurn
    ? '<button class="pulseTime progressLink" data-cmd="progress" data-id="' +
      i +
      '" data-n="' +
      s.first +
      '" aria-haspopup="dialog">' +
      count(s.updates, 'update') +
      icon('chevron', 13) +
      '</button>'
    : canInspect
      ? '<button class="pulseTime progressLink" data-cmd="progress" data-id="' +
        i +
        '" aria-haspopup="dialog" title="See progress in turn ' +
        r.count +
        '">' +
        esc(update || replied ? phaseTitle : 'Turn ' + r.count) +
        (r.recentUpdates ? '<span>· ' + count(r.recentUpdates, 'update') + '</span>' : '') +
        icon('chevron', 13) +
        '</button>'
      : update
        ? '<span class="pulseTime">' + esc(phaseTitle) + '</span>'
        : ''
  const opener = btn(
    'full',
    i,
    all.length > 1 ? 'All steps' : 'View turns',
    'list',
    'flat',
    'data-stage="' + esc(s.id) + '"',
  )
  const row =
    all.length > 1
      ? '<div class="stepRow">' +
        (older
          ? btn(
              'step',
              i,
              '+' + older + ' earlier',
              '',
              'older',
              'data-stage="' + esc(s.id) + '" data-step="0"',
            )
          : '') +
        steps +
        '</div>'
      : ''
  const header =
    '<div class="between"><div class="titles"><span class="path"><button class="ellipsis" data-cmd="' +
    (isHome ? 'summary' : 'focus') +
    '" data-id="' +
    i +
    '">' +
    esc(nameOf(i)) +
    '</button>' +
    icon('chevron', 14) +
    '</span><h2>' +
    esc(titleOf(i, s)) +
    '</h2><small>' +
    range(s) +
    '</small></div><div class="tools">' +
    latestLink +
    (isHome ? childTool(i, s, null, true) : '') +
    stepSummary +
    opener +
    tool('dismiss', '', 'Collapse selection', 'close') +
    '</div></div>'
  const y = dock.scrollTop,
    x = $('.stepRow', dock)?.scrollLeft || 0,
    last = dock.dataset.for
  const key = i + ':' + s.id
  paint(
    dock,
    '<div class="dockInner">' +
      header +
      '<p class="caption">' +
      prefix +
      esc(caption) +
      '</p>' +
      row +
      '</div>',
  )
  dock.dataset.for = key
  dock.scrollTop = last === key ? y : 0
  if ($('.stepRow', dock)) $('.stepRow', dock).scrollLeft = last === key ? x : current ? 9999 : 0
}
function lineSVG(d, t = 'done', dashed = false) {
  return (
    '<path class="' +
    t +
    '" d="' +
    d +
    '" stroke="var(--tone)" stroke-width="1.65" stroke-opacity=".56" stroke-linecap="round" fill="none" ' +
    (dashed ? 'stroke-dasharray="4 4"' : '') +
    '/>'
  )
}
function box(n, parent, k = 1) {
  const b = n.getBoundingClientRect(),
    left = (b.left - parent.left) / k,
    top = (b.top - parent.top) / k
  return {
    x: left,
    y: top,
    r: left + b.width / k,
    b: top + b.height / k,
    cx: left + b.width / 2 / k,
    cy: top + b.height / 2 / k,
  }
}
function curve(x, y, u, v) {
  const mid = (x + u) / 2
  return 'M' + x + ' ' + y + ' C' + mid + ' ' + y + ' ' + mid + ' ' + v + ' ' + u + ' ' + v
}
function drawLines() {
  const root = el('lanes') || el('world') || el('journey') || el('mindTree')
  if (!root) return
  const svg = $('.wires', root),
    b = root.getBoundingClientRect()
  if (!svg) return
  let paths = ''
  if (root.id === 'lanes') {
    for (let lane of $$('.lane', root)) {
      const nodes = $$('.node', lane)
      for (let j = 1; j < nodes.length; j++) {
        const a = box(nodes[j - 1], b),
          d = box(nodes[j], b)
        const c = nodes[j].classList[1]
        paths += lineSVG(curve(a.r, a.cy, d.x, d.cy), c)
      }
      const l = parentOf(lane.dataset.lane),
        p = l && $('[data-origin="' + l.parent + '"]', root)
      if (p) {
        const a = box(p, b),
          d = box(nodes[0], b),
          x = Math.min(a.x, d.x) - 17
        paths += lineSVG(
          'M' +
            a.x +
            ' ' +
            a.cy +
            ' Q' +
            x +
            ' ' +
            a.cy +
            ' ' +
            x +
            ' ' +
            (a.cy + 16) +
            ' V' +
            (d.cy - 16) +
            ' Q' +
            x +
            ' ' +
            d.cy +
            ' ' +
            (x + 16) +
            ' ' +
            d.cy +
            ' H' +
            d.x,
          'neutral',
        )
      }
    }
  } else if (root.id === 'mindTree') paths = mindLines(root, b)
  else if (root.id === 'world') paths = customLines(root, b)
  else paths = journeyLines(root, b)
  svg.innerHTML = paths
}
function scheduleLines() {
  cancelAnimationFrame(resizeFrame)
  resizeFrame = requestAnimationFrame(drawLines)
}
const resizer = new ResizeObserver(scheduleLines)

// Project view. A selected stage leads to one ordered list of steps, never
// to a speculative fork. Only the right side needs message excerpts.
let focusStage = '',
  focusStep = -1,
  focusRange = '',
  focusTurns = [],
  selectedTurn = 0,
  pendingTurn = 0,
  pendingMoment = null
const currentStage = () => stageOf(focusId, focusStage)
function currentStep() {
  const s = currentStage()
  return s && (parts(s)[focusStep] || parts(s).at(-1))
}
function detailVersion() {
  const s = currentStage(),
    z = currentStep(),
    r = rec(focusId)
  if (!z) return ''
  return JSON.stringify([
    focusId,
    titleOf(focusId, s),
    s.summary,
    s.source,
    z.id,
    z.last,
    z.eventEnd,
    z.last === r.count ? r.revision : 0,
    r.status,
  ])
}
function journeyLines(root, b) {
  let paths = ''
  for (const col of $$('.chain', root)) {
    const ns = $$('.node', col)
    for (let j = 1; j < ns.length; j++) {
      const a = box(ns[j - 1], b),
        d = box(ns[j], b)
      paths += lineSVG('M' + a.cx + ' ' + a.b + ' V' + d.y, ns[j].classList[1])
    }
  }
  const list = $$('[aria-pressed=true]', root)
  if (list.length === 2) {
    const a = box(list[0], b),
      d = box(list[1], b)
    paths += lineSVG(curve(a.r, a.cy, d.x, d.cy), list[1].classList[1])
  }
  return paths
}
function focusMap() {
  if (pendingTurn && rec(focusId).stages.length) {
    const n = pendingTurn
    const found = rec(focusId).stages.find((x) => x.first <= n && n <= x.last)
    if (found) {
      focusStage = found.id
      focusStep = parts(found).findIndex(
        (z) => z.first <= n && n <= z.last && (z.eventStart == null || z.eventStart === pendingMoment),
      )
      selectedTurn = pendingMoment == null ? n : 0
    }
    pendingTurn = 0
    pendingMoment = null
  }
  const i = focusId,
    r = rec(i),
    s = currentStage(),
    step = currentStep()
  const parent = parentOf(i)
  const family = links.filter((l) => l.parent === i)
  const crumb = page === 'board' ? 'Saved layout' : page === 'custom' ? 'Projects' : 'Home'
  toolbar.innerHTML =
    '<div class="row focusTools">' +
    btn('back', '', crumb, 'back', 'flat') +
    '<span class="sep"></span><h1 class="ellipsis">' +
    esc(nameOf(i)) +
    '</h1><small>' +
    count(r.count) +
    '</small></div>' +
    '<div class="row actions">' +
    (plans(i).length ? btn('plans', i, count(plans(i).length, 'plan'), 'list') : '') +
    tool('summary', i, 'Thread summary', 'digest') +
    tool('turnSearch', i, 'Find a turn', 'search') +
    btn('plan', i, 'New plan', 'plus') +
    tool('menu', i, 'Project options', 'more', 'aria-haspopup="true"') +
    '</div>'
  if (!s) {
    viewport.innerHTML = empty(
      r.status === 'Loading' ? 'Loading thread…' : 'No recorded steps',
      r.status === 'Loading' ? '' : 'No local turns are available for this conversation.',
      btn('back', '', 'Go back', 'back'),
    )
    return
  }
  const group = (x, j, selected, isStage) => {
    const label = isStage ? titleOf(i, x) : stepTitle(i, x)
    const text = isStage ? count(sizeOf(x)) : range(x)
    const st = stateFor(i, x)
    const data = isStage ? 'data-stage="' + esc(x.id) + '"' : 'data-step="' + esc(x.id) + '"'
    const meta =
      x.eventStart != null
        ? partStatus(i, x)
        : status(
            st,
            st === 'Active'
              ? 'Active · ' + (r.lastActivity || text)
              : st === 'Quiet'
                ? 'Quiet · ' + text
                : st === 'Interrupted'
                  ? 'Interrupted'
                  : x.interruptions
                    ? text + ' · ' + x.interruptions + ' stopped'
                    : text + ' · ' + recent(x.end || x.start),
          )
    return (
      '<button class="node ' +
      tone(st) +
      '" aria-pressed="' +
      selected +
      '" data-cmd="' +
      (isStage ? 'stageFocus' : 'stepFocus') +
      '" ' +
      data +
      ' data-n="' +
      j +
      '" title="' +
      esc(label + ' · ' + range(x)) +
      '"><span class="label">' +
      esc(label) +
      '</span>' +
      meta +
      '</button>'
    )
  }
  const stageColumn = r.stages.map((st, j) => group(st, j, st.id === s.id, true)).join('')
  const stepColumn = parts(s)
    .map((z, j) => group(z, j, z.id === step.id, false))
    .join('')
  const related =
    (parent
      ? btn(
          'origin',
          parent.parent,
          forkHint(i),
          'branch',
          'flat',
          'data-n="' + (Number(parent.after) || 0) + '"',
        )
      : '') +
    family
      .map((l) =>
        btn(
          'focus',
          l.child,
          'Fork' + (l.after ? ' at #' + l.after : '') + ' · ' + nameOf(l.child),
          'branch',
          'flat',
        ),
      )
      .join('')
  const key = i + ':' + s.id + ':' + step.id + ':' + selectedTurn
  if (!el('journey')) {
    viewport.innerHTML =
      '<div class="focusGrid"><div class="chains"><div class="chainTitles"><h3>Stages</h3><h3>Steps</h3></div>' +
      '<div id="journey"><svg class="wires" aria-hidden="true"></svg><div class="chainWindow"><div class="chain"></div></div><div class="chainWindow"><div class="chain"></div></div></div>' +
      '<div class="related"></div></div><section id="evidence" aria-label="Turn details"></section></div>'
    for (const n of $$('.chainWindow')) n.addEventListener('scroll', scheduleLines, { passive: true })
  }
  const alone = parts(s).length === 1 && s.steps[0].title === s.title
  $('.chains').classList.toggle('alone', alone)
  const [colA, colB] = $$('.chain')
  paint(colA, stageColumn)
  paint(colB, alone ? '' : stepColumn)
  paint($('.related'), related)
  $('.related').hidden = !related
  const evidence = el('evidence')
  const selected = key !== evidence.dataset.key
  if (selected) {
    evidence.dataset.key = key
    evidence.innerHTML = '<p class="muted">Loading steps…</p>'
    focusTurns = []
    fitSelection()
    loadDetail()
  }
}
const updateRow = (a) =>
  '<li><time title="' +
  esc(fullDate(a.time)) +
  '">' +
  esc(stamp(a.time)) +
  '</time><span>' +
  esc(a.text) +
  '</span></li>'
function actionRow(a) {
  return (
    '<li class="op"><time>' +
    esc(stamp(a.time)) +
    '</time><span>' +
    esc(a.kind) +
    (a.count > 1 ? ' × ' + a.count : '') +
    '</span>' +
    (a.exit != null ? status(a.exit ? 'Interrupted' : 'Done', 'Exit ' + a.exit) : '') +
    '</li>'
  )
}
function eventView(x) {
  const updates = x.activity.filter((z) => z.text),
    actions = x.activity.filter((z) => z.kind)
  const rows = updates.map(updateRow).join('')
  const counts = actions.reduce((n, a) => n + (a.exit ? a.count : 0), 0)
  const log = actions.map(actionRow).join('')
  const moment = currentStep()?.eventStart != null
  const narrative =
    x.moments?.length && !moment
      ? '<div class="moments"><h3>Steps in turn ' +
        x.number +
        '</h3>' +
        x.moments
          .filter((m) => m.source !== 'answer')
          .map((m) => {
            const list =
              m.source === 'actions'
                ? actions.slice(m.eventStart, m.eventEnd).map(actionRow)
                : updates.slice(m.eventStart, m.eventEnd).map(updateRow)
            const state = stateFor(focusId, m)
            const explanation =
              m.source === 'actions' ? (m.exit ? 'Failed' : m.exit === 0 ? 'Passed' : '') : ''
            const result = explanation ? '<small class="' + tone(state) + '">' + explanation + '</small>' : ''
            return (
              '<details class="updates moment" data-keep="m' +
              x.number +
              '-' +
              m.eventStart +
              '" ' +
              (m.latest && state === 'Active' ? 'open' : '') +
              '><summary>' +
              '<span class="momentName ' +
              tone(state) +
              '">' +
              icon(glyph(state), 14) +
              esc(stepTitle(focusId, m)) +
              '</span>' +
              result +
              '<time>' +
              esc(stamp(m.start)) +
              '</time></summary><ol>' +
              list.join('') +
              '</ol></details>'
            )
          })
          .join('') +
        '</div>'
      : ''
  return (
    narrative +
    (rows && (!narrative || x.moments[0].source === 'actions')
      ? '<details data-keep="u' +
        x.number +
        '" class="updates" ' +
        (x.state === 'Open turn' && !moment ? 'open' : '') +
        '><summary>' +
        count(updates.length, 'progress update') +
        '</summary><ol>' +
        rows +
        '</ol></details>'
      : '') +
    (log && (!narrative || x.moments[0].source !== 'actions')
      ? '<details data-keep="a' +
        x.number +
        '" class="updates ops"><summary>' +
        count(x.actions, 'recorded action') +
        (counts ? ' · ' + counts + ' nonzero' : '') +
        '</summary><ol>' +
        log +
        '</ol></details>'
      : '')
  )
}
function momentView(z, x) {
  if (!x || z.eventStart == null) return ''
  if (z.source === 'answer')
    return (
      '<div class="replyText">' + collapsible(x.answer, 'Reply excerpt', 'outcome' + x.number, 480) + '</div>'
    )
  const ops = z.source === 'actions'
  const rows = x.activity.filter((a) => (ops ? a.kind : a.text)).slice(z.eventStart, z.eventEnd)
  return (
    '<div class="updates chosenMoment"><ol>' + rows.map(ops ? actionRow : updateRow).join('') + '</ol></div>'
  )
}
// Plain text plus a limited, escaped subset of block formatting. Session
// content cannot create links, attributes, controls or active HTML.
function prose(text) {
  const lines = text.split('\n'),
    html = []
  let k = 0
  const cells = (t) =>
    t
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim())
  while (k < lines.length) {
    const line = lines[k]
    if (!line) {
      k++
      continue
    }
    if (
      line.includes('|') &&
      lines[k + 1]?.includes('|') &&
      cells(lines[k + 1]).every((c) => /^:?-{2,}:?$/.test(c))
    ) {
      const head = cells(line),
        rows = []
      k += 2
      while (k < lines.length && lines[k].includes('|')) {
        const row = cells(lines[k])
        if (row.length !== head.length) break
        rows.push('<tr>' + row.map((v) => '<td>' + esc(v) + '</td>').join('') + '</tr>')
        k++
      }
      html.push(
        '<div class="tableWrap" tabindex="0"><table><thead><tr>' +
          head.map((v) => '<th scope="col">' + esc(v) + '</th>').join('') +
          '</tr></thead><tbody>' +
          rows.join('') +
          '</tbody></table></div>',
      )
    } else if (/^#{1,5}\s+/.test(line)) {
      html.push('<h3>' + esc(line.replace(/^#+\s+/, '')) + '</h3>')
      k++
    } else if (/^[-*]\s+/.test(line)) {
      const items = []
      while (k < lines.length && /^[-*]\s+/.test(lines[k]))
        items.push('<li>' + esc(lines[k++].slice(2)) + '</li>')
      html.push('<ul>' + items.join('') + '</ul>')
    } else {
      html.push('<p>' + esc(line) + '</p>')
      k++
    }
  }
  return '<div class="prose">' + html.join('') + '</div>'
}
const collapsible = (text, kind, key, len = 300) => {
  if (!text) return ''
  const normal = text.trim()
  const progress = key === 'progressReply' || key === 'progressLatest'
  let cut = normal.slice(0, len)
  if (progress) {
    const lead = cut.split(/\n\s*\n|\n(?=(?:[-*]|[0-9]+\.)\s)/, 1)[0].trim()
    if (lead.length > 20) cut = lead
  }
  if (/(?:^|\n)\|/m.test(cut)) cut = cut.split(/(?:^|\n)\|/m)[0].trim() || 'Table'
  if (cut.length < normal.length && cut.length === len) cut = cut.replace(/\s+\S*$/, '')
  cut = cut.replace(/^#{1,5}\s+/gm, '')
  const needs =
    normal.length > len || normal.split('\n').length > 10 || (progress && cut.length < normal.length)
  const preview = progress && /[.!?。！？]$/.test(cut) ? cut : cut.replace(/(?:\.{1,3}|…)?$/, '') + '…'
  return (
    '<div class="message"><div class="chunkHeading">' +
    kind +
    '</div>' +
    (needs
      ? '<details class="excerpt" data-keep="' +
        key +
        '"><summary><span>' +
        esc(preview) +
        '</span><b>Show more</b></summary>' +
        prose(normal) +
        '</details>'
      : prose(normal)) +
    '</div>'
  )
}
function turnView(x, open) {
  const q = x.questions.join(' · '),
    answered = x.state === 'Answered',
    active = x.state === 'Open turn'
  const anchor = x.number
  const first = (q || x.answer || x.title).replace(/^#{1,5}\s+/gm, '').split(/\n\|/)[0]
  const latest = x.activity.filter((a) => a.text).at(-1)
  const children = (x.opened || [])
    .map((child) => btn('focus', child.id, 'Opened ' + child.name, 'forward', 'childLink'))
    .join('')
  const text =
    (x.questions.length
      ? x.questions
          .map((t, j) => collapsible(t, j ? 'Follow-up' : 'Request', 'q' + anchor + '-' + j))
          .join('')
      : '') +
    (x.answer
      ? collapsible(x.answer, answered ? 'Reply excerpt' : 'Reply', 'r' + anchor, 420)
      : x.portable
        ? '<p class="muted">' + (x.caption ? esc(x.caption) : 'Raw replies stay out of this map.') + '</p>'
        : !latest
          ? '<p class="muted">' +
            (active ? 'Waiting for the first update.' : 'No text reply recorded.') +
            '</p>'
          : '')
  const timeline = x.moments?.length && currentStep()?.eventStart == null
  const original = timeline
    ? '<details class="original" data-keep="o' +
      anchor +
      '"><summary>Request and reply</summary>' +
      text +
      '</details>'
    : text
  return (
    '<details class="turn" data-keep="t' +
    anchor +
    '" ' +
    (open ? 'open' : '') +
    '><summary><div class="turnText"><small>#' +
    anchor +
    (x.start ? ' · ' + esc(fullDate(x.start)) : '') +
    (x.state === 'Interrupted' ? ' · Interrupted' : '') +
    '</small><div>' +
    esc(first) +
    '</div></div>' +
    icon('chevron', 17) +
    '</summary>' +
    children +
    (timeline ? eventView(x) + original : original + eventView(x)) +
    btn('plan', focusId, 'Plan from turn ' + anchor, 'plus', 'flat', 'data-anchor="' + anchor + '"') +
    '</details>'
  )
}
function drawEvidence(keep = false) {
  const i = focusId,
    s = currentStage(),
    z = currentStep(),
    box = el('evidence')
  if (!z || !box) return
  const scroll = keep ? box.scrollTop : 0
  const states = new Map(keep ? $$('details[data-keep]', box).map((e) => [e.dataset.keep, e.open]) : [])
  const active = document.activeElement,
    held = keep && box.contains(active) ? active.closest('details')?.dataset.keep : null
  const r = rec(i)
  box.innerHTML =
    '<div class="eHead"><div class="between"><h2>' +
    esc(parts(s).length === 1 ? titleOf(i, s) : stepTitle(i, z)) +
    '</h2>' +
    tool('label', i, 'Edit labels', 'edit', 'data-stage="' + esc(s.id) + '"') +
    '</div>' +
    '<div class="row"><small>' +
    range(z) +
    '</small><small>·</small>' +
    status(stateFor(i, z), stateFor(i, z) === 'Answered' ? 'Replied' : stateFor(i, z)) +
    '</div>' +
    (z.eventStart != null ? '' : '<p class="caption">' + esc(s.summary) + '</p>') +
    '</div>' +
    momentView(z, focusTurns[0]) +
    (focusTurns.length > 5
      ? '<div class="filter"><input id="activitySearch" type="search" aria-label="Find in these turns" placeholder="Find in ' +
        count(focusTurns.length) +
        '"></div>'
      : '') +
    '<div id="turnList">' +
    focusTurns
      .slice()
      .reverse()
      .map((x, k) => turnView(x, selectedTurn ? selectedTurn === x.number : k === 0 && z.eventStart == null))
      .join('') +
    '</div>' +
    '<small class="foot"><button class="footLink" data-cmd="summary" data-id="' +
    i +
    '">' +
    esc(s.source) +
    '</button> · Local excerpts' +
    (r.partial ? ' · Some records unreadable' : '') +
    '</small>'
  for (let node of $$('details[data-keep]', box))
    if (states.has(node.dataset.keep)) node.open = states.get(node.dataset.keep)
  if (el('activitySearch')) {
    el('activitySearch').value = keep ? focusRange : ''
    el('activitySearch').oninput = filterActivity
    filterActivity()
  }
  if (held)
    $$('details[data-keep]', box)
      .find((n) => n.dataset.keep === held)
      ?.querySelector('summary')
      ?.focus({ preventScroll: true })
  box.scrollTop = scroll
  if (selectedTurn && !keep) {
    const target = $('[data-keep="t' + selectedTurn + '"]', box)
    if (target) {
      const orig = $('.original', target)
      if (orig) orig.open = true
      if (matchMedia('(max-width:760px)').matches)
        viewport.scrollTop += target.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 10
      else box.scrollTop += target.getBoundingClientRect().top - box.getBoundingClientRect().top - 10
    }
  }
}
function filterActivity() {
  focusRange = el('activitySearch').value
  const q = focusRange.toLowerCase().trim()
  let hits = 0
  for (const t of $$('#turnList .turn')) {
    t.hidden = !t.textContent.toLowerCase().includes(q)
    if (!t.hidden) hits++
  }
  $('#turnList .empty')?.remove()
  if (!hits)
    el('turnList').insertAdjacentHTML('beforeend', empty('No matches', 'Try another word in this group.'))
}
async function loadDetail(keep = false) {
  const i = focusId,
    z = currentStep()
  if (!i || !z) return
  const requested = detailVersion(),
    ticket = ++seq
  busyDetails = true
  try {
    const data = await api('turns?id=' + i + '&first=' + z.first + '&last=' + z.last)
    if (ticket !== seq || i !== focusId || currentStep()?.id !== z.id) return
    focusTurns = data.turns
    for (const turn of focusTurns) remember(turn.opened || [])
    detailKey = requested
    if (keep && (document.activeElement?.id === 'activitySearch' || window.getSelection()?.toString())) {
      detailKey = ''
      return
    }
    drawEvidence(keep)
  } catch (e) {
    if (ticket === seq && el('evidence'))
      el('evidence').innerHTML = empty(
        'Could not load turns',
        e.message,
        btn('retry', '', 'Retry', 'restore'),
      )
  } finally {
    if (ticket === seq) busyDetails = false
  }
}
const viewHash = () => (page === 'custom' ? '#projects' : '#' + page)
function openFocus(i, stage = '', step = -1) {
  if (!threads.has(i)) {
    notice('This thread is unavailable.')
    return
  }
  if (!focusId) scrolls[page] = [viewport.scrollLeft, viewport.scrollTop]
  seq++
  busyDetails = false
  focusId = i
  focusStage = stage
  focusStep = step
  selectedTurn = 0
  pendingTurn = 0
  pendingMoment = null
  focusRange = ''
  detailKey = ''
  focusTurns = []
  pickerOpen = false
  version++
  history.pushState({ fromMap: true }, '', viewHash() + '/' + i)
  if (!records.has(i)) {
    records.set(i, { id: i, stages: [], status: 'Loading', count: 0 })
  }
  render(true)
  saveRoute()
  refresh()
}
function saveRoute() {
  const z = currentStep(),
    s = currentStage()
  if (!focusId) return
  let path = viewHash() + '/' + focusId
  if (z && focusStage) {
    path += '/' + (selectedTurn || z.last)
    if (z.eventStart != null && !selectedTurn) path += '/' + z.eventStart
  }
  history.replaceState(history.state, '', path)
}
function showEvidence() {
  if (!matchMedia('(max-width:760px)').matches) return
  const box = el('evidence')
  if (!box) return
  const delta = box.getBoundingClientRect().top - viewport.getBoundingClientRect().top
  if (delta > viewport.clientHeight * 0.6 || delta < 0) viewport.scrollTop += delta - 6
}
function selectStage(n, step = -1) {
  const s = rec(focusId).stages[n]
  if (!s) return
  focusStage = s.id
  focusStep = step
  focusRange = ''
  selectedTurn = 0
  render(true)
  saveRoute()
  showEvidence()
}

// Projects: the stored coordinates are always in canvas units, independent of zoom.
const WIDTH = 272,
  HEIGHT = 174
let autoFit = true,
  dragMoved = false,
  camera = null,
  skipClick = false,
  explicitFit = false
const mobile = () => matchMedia('(max-width:680px)').matches
function mapSize() {
  const points = Object.values(cfg.layout)
  return [
    Math.max(1, ...points.map(([x]) => x + WIDTH + 25)),
    Math.max(1, ...points.map(([, y]) => y + HEIGHT + 22)),
  ]
}
function fitZoom() {
  const [w, h] = mapSize()
  const availableHeight = viewport.clientHeight + (explicitFit ? 0 : dock.offsetHeight)
  const fit = Math.min((viewport.clientWidth - 16) / w, (availableHeight - 3) / h)
  return Math.min(1, Math.max(explicitFit ? 0.01 : 0.82, Math.floor(fit * 100) / 100))
}
function freezeCamera() {
  const world = el('world')
  if (!world) return
  camera = { left: world.offsetLeft, top: world.offsetTop }
  autoFit = false
  explicitFit = false
}
function applyZoom() {
  const world = el('world')
  if (!world) return
  if (mobile()) {
    zoom = 1
    world.style.cssText = ''
    el('space').style.cssText = ''
    el('zoom').hidden = true
    return
  }
  if (autoFit) zoom = fitZoom()
  const [w, h] = mapSize(),
    width = viewport.clientWidth - 4,
    height = viewport.clientHeight - 4
  const left = camera?.left ?? Math.max(0, (width - w * zoom) * 0.5),
    top = camera?.top ?? Math.max(0, (height - h * zoom) * 0.32)
  const worldWidth = Math.max(w, (width - left) / zoom),
    worldHeight = Math.max(h, (height - top) / zoom)
  world.style.cssText =
    'width:' +
    worldWidth +
    'px;height:' +
    worldHeight +
    'px;left:' +
    left +
    'px;top:' +
    top +
    'px;transform:scale(' +
    zoom +
    ')'
  el('space').style.cssText =
    'width:' + Math.ceil(worldWidth * zoom + left) + 'px;height:' + Math.ceil(worldHeight * zoom + top) + 'px'
  el('zoom').hidden = !Object.keys(cfg.layout).length
  paint(
    el('zoom'),
    tool('out', '', 'Zoom out', 'minus') +
      btn('normal', '', Math.round(zoom * 100) + '%', '', 'flat', 'title="Reset zoom"') +
      tool('in', '', 'Zoom in', 'plus') +
      '<span class="sep"></span>' +
      tool('fit', '', 'Fit all cards', 'fit') +
      tool('arrange', '', 'Arrange cards in a grid', 'grid'),
  )
  scheduleLines()
}
function customLines(root, b) {
  if (mobile()) return ''
  let d = ''
  for (const { parent, child } of links) {
    const first = el('card' + parent),
      second = el('card' + child)
    if (!first || !second) continue
    let a = box(first, b, zoom),
      z = box(second, b, zoom)
    let path
    if (a.r <= z.x || z.r <= a.x) path = curve(a.cx < z.cx ? a.r : a.x, a.cy, a.cx < z.cx ? z.x : z.r, z.cy)
    else {
      const down = a.cy < z.cy,
        y = down ? a.b : a.y,
        v = down ? z.y : z.b,
        m = (y + v) / 2
      path = 'M' + a.cx + ' ' + y + ' C' + a.cx + ' ' + m + ' ' + z.cx + ' ' + m + ' ' + z.cx + ' ' + v
    }
    d += lineSVG(path, 'neutral')
  }
  return d
}
function customCard(i) {
  const [x, y] = cfg.layout[i],
    r = rec(i)
  const list = recentStages(i),
    more = r.stages.length - list.length
  const headInfo =
    r.status === 'Active' && r.current && r.current.length <= 23
      ? (parentOf(i) ? icon('branch', 13) : '') + count(r.count) + ' · ' + esc(r.current)
      : subTitle(i)
  return (
    '<article class="mapCard" id="card' +
    i +
    '" data-id="' +
    i +
    '" style="left:' +
    x +
    'px;top:' +
    y +
    'px">' +
    '<div class="cardHead"><button class="handle" aria-label="Move ' +
    esc(nameOf(i)) +
    '" title="Drag to move or focus and use the arrow keys">' +
    icon('grip', 17) +
    '</button>' +
    btn('focus', i, nameOf(i), '', 'cardTitle ellipsis', 'title="' + esc(nameOf(i)) + '"') +
    tool('menu', i, 'Options for ' + nameOf(i), 'more') +
    '</div>' +
    '<div class="cardInfo"><span class="ellipsis" title="' +
    esc(forkHint(i) || fullDate(r.updated)) +
    '">' +
    headInfo +
    '</span>' +
    moreStages(i, more, 'tiny') +
    '</div>' +
    '<div class="cardBody">' +
    list
      .map(
        (s) =>
          '<button data-cmd="select" data-id="' +
          i +
          '" data-stage="' +
          esc(s.id) +
          '" class="cardStage ' +
          tone(stateFor(i, s)) +
          '" aria-pressed="' +
          isSelected(i, s) +
          '" title="' +
          esc(titleOf(i, s) + ' · ' + range(s)) +
          '">' +
          icon(glyph(stateFor(i, s)), 15) +
          '<span class="ellipsis">' +
          esc(titleOf(i, s)) +
          '</span>' +
          (s.last === r.count
            ? '<small>' + esc(r.status === 'Answered' ? 'Replied' : r.status) + '</small>'
            : '') +
          '</button>',
      )
      .join('') +
    '</div></article>'
  )
}
function custom() {
  toolbar.innerHTML =
    '<div class="titles">' +
    btn('mindProject', mindId, 'Back to map', 'back', 'flat') +
    '<h1>Saved layout</h1><small>' +
    count(activeIds().length, 'thread') +
    '</small></div><div class="row actions">' +
    (cfg.pins.some((i) => !onMap(i))
      ? btn('allPins', '', 'Add pinned', '', 'flat', 'title="Add missing pinned threads"')
      : '') +
    btn('library', '', pickerOpen ? 'Hide list' : 'Add thread', pickerOpen ? 'close' : 'plus') +
    '</div>'
  library.hidden = !pickerOpen
  if (pickerOpen && !el('libSearch')) {
    library.innerHTML =
      '<div class="libHead"><h3>Threads</h3>' +
      tool('library', '', 'Hide list', 'close') +
      '</div><p>Drag to the map or select ＋.</p><input id="libSearch" type="search" autocomplete="off" placeholder="Find a thread" aria-label="Search available threads" value="' +
      esc(librarySearch) +
      '"><div id="available"></div>'
    el('libSearch').oninput = () => {
      librarySearch = el('libSearch').value
      limit = 60
      listThreads()
    }
  }
  if (
    pickerOpen &&
    (!el('available').children.length || el('available').dataset.layout !== Object.keys(cfg.layout).join(' '))
  )
    listThreads()
  const ids = activeIds()
  if (!ids.length) {
    viewport.innerHTML = empty(
      'A map of your own',
      'Add a conversation from any project. Your pins stay the same.',
      btn('library', '', 'Choose threads', 'plus'),
    )
    el('zoom').hidden = true
    return
  }
  if (!el('world') || el('world').dataset.ids !== ids.join(' ')) {
    viewport.innerHTML =
      '<div id="space"><div id="world"><svg class="wires" aria-hidden="true"></svg></div></div>'
    el('world').dataset.ids = ids.join(' ')
  }
  for (const i of ids) {
    const card = el('card' + i),
      html = customCard(i)
    if (
      card?._rendered === html &&
      (mobile() || (card.offsetLeft === cfg.layout[i][0] && card.offsetTop === cfg.layout[i][1]))
    )
      continue
    if (card) card.outerHTML = html
    else el('world').insertAdjacentHTML('beforeend', html)
    el('card' + i)._rendered = html
  }
  applyZoom()
}
function arrange() {
  const previous = structuredClone(cfg.layout)
  const ids = ordered(Object.keys(previous))
  const cols = Math.min(
    Math.ceil(Math.sqrt(ids.length * 1.35)),
    Math.max(1, Math.floor((viewport.clientWidth - 12) / (WIDTH + 24))),
  )
  const restore = () =>
    save((c) => {
      for (const i of ids) if (c.layout[i]) c.layout[i] = previous[i]
    }, 'Layout restored')
  autoFit = true
  camera = null
  explicitFit = false
  return save(
    (c) =>
      ids.forEach((id, k) => {
        c.layout[id] = [24 + (k % cols) * (WIDTH + 36), 20 + Math.floor(k / cols) * (HEIGHT + 26)]
      }),
    'Arranged in a grid',
    restore,
  )
}
function slot(c) {
  const cols = Math.max(1, Math.floor((viewport.clientWidth / zoom - 12) / (WIDTH + 26)))
  for (let k = 0; k < 3500; k++) {
    const p = [24 + (k % cols) * (WIDTH + 26), 22 + Math.floor(k / cols) * (HEIGHT + 22)]
    if (
      !Object.values(c.layout).some(
        ([x, y]) => Math.abs(x - p[0]) < WIDTH + 6 && Math.abs(y - p[1]) < HEIGHT + 4,
      )
    )
      return p
  }
  throw new Error('No empty space on this map.')
}
function freeSpot(c, point, ignore) {
  const cards = Object.entries(c.layout)
    .filter(([i]) => i !== ignore)
    .map(([, p]) => p)
  const free = ([x, y]) =>
    x >= 0 &&
    y >= 0 &&
    x < 49000 &&
    y < 49000 &&
    !cards.some(([a, b]) => Math.abs(x - a) < WIDTH + 9 && Math.abs(y - b) < HEIGHT + 9)
  const want = point.map((v) => Math.max(0, Math.min(48990, Math.round(v))))
  if (free(want)) return want
  const [u, v] = want
  const options = cards.flatMap(([x, y]) => [
    [x - WIDTH - 18, v],
    [x + WIDTH + 18, v],
    [u, y - HEIGHT - 18],
    [u, y + HEIGHT + 18],
  ])
  const distance = ([x, y]) => (u - x) ** 2 + (v - y) ** 2
  return options.filter(free).sort((a, b) => distance(a) - distance(b))[0] || slot(c)
}
function addCard(i, x, y) {
  if (!threads.has(i) || onMap(i)) return
  if (x != null) freezeCamera()
  const pos = x == null ? slot(cfg) : freeSpot(cfg, [x, y])
  save(
    (c) => {
      c.layout[i] = pos
    },
    'Added to saved layout',
    () =>
      save((c) => {
        delete c.layout[i]
      }),
  ).then((ok) => {
    if (ok) el('card' + i)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })
}
function removeCard(i) {
  const pos = cfg.layout[i]
  if (i === selection?.i) selection = null
  save(
    (c) => {
      delete c.layout[i]
    },
    'Removed from saved layout',
    () =>
      save((c) => {
        c.layout[i] = pos
      }),
  )
}
function moveCard(i, x, y) {
  const old = cfg.layout[i]
  const pos = freeSpot(cfg, [x, y], i)
  if (old[0] === pos[0] && old[1] === pos[1]) {
    render(true)
    return
  }
  freezeCamera()
  save(
    (c) => {
      c.layout[i] = pos
    },
    'Position saved',
    () =>
      save((c) => {
        c.layout[i] = old
      }),
  )
}
function point(event) {
  const r = el('world').getBoundingClientRect()
  return [(event.clientX - r.left) / zoom, (event.clientY - r.top) / zoom]
}
function endDrag(cancel = false) {
  if (drag) {
    const { card, old } = drag
    drag = null
    card.classList.remove('moving')
    if (!cancel && dragMoved) {
      skipClick = true
      setTimeout(() => {
        skipClick = false
      }, 0)
      moveCard(card.dataset.id, card.offsetLeft, card.offsetTop)
    } else {
      card.style.left = old[0] + 'px'
      card.style.top = old[1] + 'px'
      applyZoom()
    }
  }
  if (pan) {
    pan = null
    viewport.classList.remove('panning')
  }
  dragMoved = false
}
viewport.addEventListener('pointerdown', (e) => {
  if (page !== 'board' || focusId || mobile() || e.button !== 0 || !el('world')) return
  if (drag || pan) return
  const card = e.target.closest('.mapCard')
  if (card) {
    if (e.target.closest('.icon,.tiny')) return
    const [x, y] = point(e)
    drag = {
      card,
      old: cfg.layout[card.dataset.id],
      dx: x - card.offsetLeft,
      dy: y - card.offsetTop,
      id: e.pointerId,
    }
    dragMoved = false
  } else {
    pan = {
      x: e.clientX,
      y: e.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
      id: e.pointerId,
    }
    viewport.setPointerCapture(e.pointerId)
    viewport.classList.add('panning')
  }
})
viewport.addEventListener('pointermove', (e) => {
  if (pan && e.pointerId === pan.id) {
    viewport.scrollLeft = pan.left + pan.x - e.clientX
    viewport.scrollTop = pan.top + pan.y - e.clientY
  }
  if (!drag || e.pointerId !== drag.id) return
  const [x, y] = point(e)
  const { card, dx, dy, old } = drag
  if (!dragMoved && Math.hypot(x - dx - old[0], y - dy - old[1]) < 3) return
  if (!dragMoved) {
    card.setPointerCapture(e.pointerId)
    dragMoved = true
    card.classList.add('moving')
  }
  const world = el('world'),
    space = el('space')
  const neededWidth = (Math.max(0, x - dx) + WIDTH + 10) * zoom + world.offsetLeft
  const neededHeight = (Math.max(0, y - dy) + HEIGHT + 10) * zoom + world.offsetTop
  if (neededWidth > space.offsetWidth) space.style.width = neededWidth + 'px'
  if (neededHeight > space.offsetHeight) space.style.height = neededHeight + 'px'
  card.style.left = Math.max(0, Math.min(49000, x - dx)) + 'px'
  card.style.top = Math.max(0, Math.min(49000, y - dy)) + 'px'
  scheduleLines()
})
window.addEventListener('pointerup', (e) => {
  if (e.pointerId === drag?.id || e.pointerId === pan?.id) endDrag()
})
window.addEventListener('blur', () => endDrag(true))
viewport.addEventListener('pointercancel', () => endDrag(true))
viewport.addEventListener('lostpointercapture', (e) => {
  if (e.target === drag?.card || (e.target === viewport && pan)) endDrag(true)
})
viewport.addEventListener('keydown', (e) => {
  if (!e.target.matches('.handle') || mobile()) return
  const i = e.target.closest('article').dataset.id,
    [x, y] = cfg.layout[i],
    d = e.shiftKey ? 36 : 8
  const direction = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]
  if (direction) {
    e.preventDefault()
    moveCard(i, x + direction[0], y + direction[1])
  }
})
library.addEventListener('dragstart', (e) => {
  const item = e.target.closest('.item')
  if (!item) return
  dragSource = item.dataset.id
  e.dataTransfer.setData('text/plain', dragSource)
  e.dataTransfer.effectAllowed = 'copy'
})
document.addEventListener('dragend', () => {
  dragSource = ''
  viewport.classList.remove('drop')
})
viewport.addEventListener('dragover', (e) => {
  if (!dragSource || page !== 'board' || focusId) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
  viewport.classList.add('drop')
})
viewport.addEventListener('dragleave', (e) => {
  if (!viewport.contains(e.relatedTarget)) viewport.classList.remove('drop')
})
viewport.addEventListener('drop', (e) => {
  if (!dragSource || page !== 'board' || focusId) return
  e.preventDefault()
  viewport.classList.remove('drop')
  const r = (el('world') || viewport).getBoundingClientRect()
  addCard(dragSource, (e.clientX - r.left) / zoom - 90, (e.clientY - r.top) / zoom - 20)
  dragSource = ''
})
function matching(term, mode) {
  const words = term.trim().toLocaleLowerCase().split(/\s+/)
  const matches = [...threads.values()].filter((x) => {
    if (mode === 'board' && onMap(x.id)) return false
    if (mode === 'pinSearch' && (pinned(x.id) || (hasSidebar() && x.archived))) return false
    const text = [
      x.name,
      x.real,
      x.project,
      nameOf(x.id),
      ...(records.get(x.id)?.stages || []).map((s) => s.title),
    ]
      .join(' ')
      .toLocaleLowerCase()
    return words.every((w) => text.includes(w))
  })
  return matches.sort((a, b) => Number(pinned(b.id)) - Number(pinned(a.id)) || b.updated - a.updated)
}
function item(x, mode) {
  const i = x.id,
    title = nameOf(i),
    custom = mode === 'board'
  const pin = mode === 'pinSearch'
  const context = [
    mapOnly(i) ? 'Map only' : pinned(i) ? 'Pinned' : '',
    x.archived && (custom || !hasSidebar()) ? 'Archived' : '',
    x.project && x.project !== title ? x.project : '',
    recent(x.updated),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    '<div class="item" data-id="' +
    i +
    '" draggable="' +
    custom +
    '">' +
    '<button data-id="' +
    i +
    '" data-cmd="focus" class="itemName"><strong class="ellipsis">' +
    esc(title) +
    '</strong><small>' +
    esc(context) +
    '</small></button>' +
    (custom
      ? tool('add', i, 'Add ' + title, 'plus')
      : x.archived && hasSidebar() && !pinned(i)
        ? '<small class="archiveNote" title="Unarchive in Codex to pin this thread">Archived</small>'
        : pin
          ? btn(
              'pin',
              i,
              'Pin',
              'pin',
              'btn',
              'title="' + esc(hasSidebar() ? 'Pin in Codex and on this map' : 'Pin to map') + '"',
            )
          : tool(
              pinned(i) ? 'unpin' : 'pin',
              i,
              (pinned(i) ? 'Unpin ' : 'Pin ') + title + (hasSidebar() && !mapOnly(i) ? ' in Codex' : ''),
              pinned(i) ? 'unpin' : 'pin',
            )) +
    '</div>'
  )
}
function listThreads() {
  const choices = matching(librarySearch, 'board')
  const dest = el('available')
  if (!dest) return
  dest.dataset.layout = Object.keys(cfg.layout).join(' ')
  dest.innerHTML =
    choices
      .slice(0, limit)
      .map((x) => item(x, page))
      .join('') +
    (choices.length > limit ? btn('more', '', 'Show more', '', 'btn more') : '') +
    (!choices.length ? empty('No matches', 'Try a different name.') : '')
}
// Reversible map actions, search and optional plans. None is an instruction
// to pause a running task, and a plan never counts as a recorded stage.
async function pin(i, include = true) {
  const change = (d, wanted) => {
    d.pins = d.pins.filter((j) => j !== i)
    if (wanted) d.pins.push(i)
  }
  return save(
    (d) => change(d, include),
    include ? 'Pinned to Home' : 'Removed from Home',
    () => save((d) => change(d, !include)),
  )
}
function showMenu(anchor, i) {
  menu.className = ''
  menu.innerHTML =
    (page !== 'custom' || focusId || i !== mindId
      ? btn('mindProject', i, 'View in Projects', 'branch', 'menuItem')
      : '') +
    (focusId === i ? '' : btn('focus', i, 'Open thread', 'book', 'menuItem')) +
    (page === 'custom' && !focusId ? btn('board', '', 'Saved layout', 'grid', 'menuItem') : '') +
    (page === 'home' && !focusId && rec(i).stages.length
      ? btn(
          'foldProject',
          i,
          homeFold(i) ? 'Expand stages' : 'Collapse stages',
          homeFold(i) ? 'plus' : 'minus',
          'menuItem',
        )
      : '') +
    btn(
      pinned(i) ? 'unpin' : 'pin',
      i,
      pinned(i) ? 'Remove from Home' : 'Pin to Home',
      pinned(i) ? 'unpin' : 'pin',
      'menuItem',
    ) +
    btn(
      onMap(i) ? 'remove' : 'add',
      i,
      onMap(i) ? 'Remove from saved layout' : 'Add to saved layout',
      'grid',
      'menuItem',
    ) +
    '<hr>' +
    btn('rename', i, 'Rename on map', 'edit', 'menuItem') +
    (rec(i).count ? btn('summary', i, 'Thread summary', 'digest', 'menuItem') : '') +
    (rec(i).count >= 2 ? btn('group', i, 'Group turns…', 'list', 'menuItem') : '') +
    (groupsFor(i).length ? btn('manage', i, 'Manage groups', 'grid', 'menuItem') : '') +
    btn('plan', i, 'New phase or branch', 'plus', 'menuItem') +
    (plans(i).length ? btn('plans', i, 'Saved plans', 'list', 'menuItem') : '')
  popAt(anchor)
}
function stagesMenu(anchor, i) {
  menu.className = 'stagesMenu'
  menu.innerHTML =
    '<h3>' +
    esc(nameOf(i)) +
    '</h3>' +
    rec(i)
      .stages.map(
        (s) =>
          '<button data-id="' +
          i +
          '" class="menuItem" data-cmd="full" data-stage="' +
          esc(s.id) +
          '">' +
          status(stateFor(i, s), ' ') +
          '<span>' +
          esc(titleOf(i, s)) +
          '</span><small>' +
          range(s) +
          '</small></button>',
      )
      .join('')
  popAt(anchor)
}
function popAt(anchor) {
  const rect = anchor.getBoundingClientRect()
  menu.showPopover()
  menu.style.left =
    Math.max(8, Math.min(innerWidth - menu.offsetWidth - 12, rect.right - menu.offsetWidth)) + 'px'
  menu.style.top =
    (rect.bottom + menu.offsetHeight + 6 < innerHeight
      ? rect.bottom + 5
      : Math.max(8, rect.top - menu.offsetHeight - 5)) + 'px'
  menu.scrollTop = 0
  $('button', menu).focus({ preventScroll: true })
}
function form(title, fields, submit, label = 'Save') {
  el('formTitle').textContent = title
  el('fields').innerHTML = fields
  $('#editor button[type=submit]').textContent = label
  $('#editor form').onsubmit = async (e) => {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.target))
    if (Object.keys(values).some((k) => k !== 'prompt' && !values[k].trim())) {
      notice('Enter a title to continue.')
      return
    }
    const submitButton = $('button[type=submit]', editor)
    submitButton.disabled = true
    try {
      const ok = await submit(values)
      if (ok !== false && editor.open) editor.close()
    } finally {
      submitButton.disabled = false
    }
  }
  editor.showModal()
}
async function revealGroup(i, n) {
  // Reload the range overlay immediately. A failed refresh never undoes a successful save.
  try {
    const project = !focusId && page === 'custom' && i === mindId
    const data = await api('state?id=' + i + (project ? '&project=' + i : ''))
    if (!data.shown.length || cfg.version !== data.version) return
    const r = data.shown[0]
    const stage = r.stages.find((x) => x.first <= n && n <= x.last)
    if (!stage) return
    records.set(i, r)
    if (i === focusId) {
      focusStage = stage.id
      focusStep = -1
      selectedTurn = 0
      focusRange = ''
      render(true)
      saveRoute()
    } else if (project && page === 'custom' && mindId === i) {
      links = data.links
      pendingPick = { i, stage: stage.id }
      render(true)
    } else if (!focusId && activeIds().includes(i)) {
      if (page === 'home') revealHome(i, stage.id)
      selection = { i, id: stage.id, follow: false }
      render(true)
    }
  } catch {
    refresh()
  }
}
function groupTurns(i) {
  const r = rec(i),
    s =
      i === focusId
        ? currentStage()
        : (page === 'custom' && mindId === i && mindNodes.get(mindPick)?.s) ||
          stageOf(i, selection?.i === i ? selection.id : '')
  if (!s || r.count < 2) return notice('This thread needs at least two recorded turns.')
  const first = s.first === s.last ? Math.max(1, s.last - 1) : s.first,
    last = Math.max(2, s.last)
  form(
    'Group turns',
    '<p class="muted">' +
      esc(nameOf(i)) +
      ' · ' +
      count(r.count) +
      '</p>' +
      '<label>Group name<input name="name" maxlength="50" required placeholder="Name this stage" autofocus></label>' +
      '<div class="rangeInputs"><label>From turn<input type="number" min="1" max="' +
      (r.count - 1) +
      '" name="first" value="' +
      first +
      '" required></label>' +
      '<label>Through turn<input type="number" min="2" max="' +
      r.count +
      '" name="last" value="' +
      last +
      '" required></label></div>' +
      '<p class="muted">These turns will appear as one stage on both maps. You can open the steps or restore the original grouping anytime.</p>',
    async (d) => {
      const group = {
        name: d.name.trim(),
        thread: i,
        id: crypto.randomUUID(),
        first: Number(d.first),
        last: Number(d.last),
      }
      if (group.last <= group.first) {
        notice('Choose at least two turns in order.')
        return false
      }
      const ok = await save(
        (c) => {
          c.groups.push(group)
        },
        'Grouped ' + count(group.last - group.first + 1),
        () => ungroup(i, group.id),
      )
      if (ok) await revealGroup(i, group.first)
      return ok
    },
    'Group turns',
  )
}
function manageGroups(i) {
  const list = groupsFor(i),
    r = rec(i)
  drawer.innerHTML =
    '<div class="between"><h2 id="drawerTitle">Your groups</h2>' +
    tool('closeDrawer', '', 'Close', 'close') +
    '</div><p class="muted">' +
    esc(nameOf(i)) +
    '</p>' +
    list
      .map((g) => {
        const s = r.stages.find((z) => z.manual === g.id)
        return (
          '<article class="groupRow between"><div><h3>' +
          esc(s ? titleOf(i, s) : g.name) +
          '</h3><small>' +
          esc(s ? range(s) : 'Original range unavailable') +
          '</small></div>' +
          btn('ungroup', i, 'Ungroup', 'restore', 'btn', 'data-group="' + esc(g.id) + '"') +
          '</article>'
        )
      })
      .join('') +
    '<p class="muted">Ungrouping restores the automatic stages. Every turn stays in Codex.</p>'
  if (!drawer.open) drawer.showModal()
}
async function ungroup(i, id) {
  const group = groupsFor(i).find((g) => g.id === id)
  if (!group) return
  const ok = await save(
    (c) => {
      c.groups = c.groups.filter((g) => g.id !== id)
    },
    'Restored automatic stages',
    async () => {
      if (await save((c) => c.groups.push(group))) await revealGroup(i, group.first)
    },
  )
  if (!ok) return
  if (drawer.open) drawer.close()
  await revealGroup(i, group.first)
}
function plan(i, anchor, hint = '') {
  anchor = Number(anchor) || rec(i).count
  form(
    'New plan',
    '<p class="muted">' +
      esc(nameOf(i)) +
      (anchor ? ' · From turn ' + anchor : '') +
      '</p>' +
      '<label>Type<select name="kind"><option>Next phase</option><option>Branch</option></select></label>' +
      '<label>Title<input autofocus name="label" required maxlength="90" value="' +
      esc(hint?.length <= 90 ? hint : '') +
      '" placeholder="What comes next?"></label>' +
      '<label>Prompt (optional)<textarea name="prompt" rows="4" maxlength="4000">' +
      esc(hint?.length > 90 ? hint : '') +
      '</textarea></label>' +
      '<p class="muted">Plans stay in this tab. Copy your prompt into Codex to start the next step.</p>',
    async (d) => {
      const note = { ...d, id: crypto.randomUUID(), thread: i, anchor }
      const ok = await save((c) => c.notes.push(note))
      if (ok) {
        editor.close()
        if (!focusId && page === 'custom' && mindId === i) {
          if (drawer.open) drawer.close()
          revealMindPlan(note)
        } else showPlans(i)
      }
      return ok
    },
    'Save plan',
  )
}
function showPlans(i, chosen = '') {
  drawer.innerHTML =
    '<div class="between"><h2 id="drawerTitle">Plans</h2>' +
    tool('closeDrawer', '', 'Close', 'close') +
    '</div><p class="muted">' +
    esc(nameOf(i)) +
    '</p>' +
    plans(i)
      .map(
        (n) =>
          '<article class="plan' +
          (n.id === chosen ? ' pickedPlan' : '') +
          '"><div class="between"><small>' +
          esc(n.kind) +
          (Number(n.anchor) ? ' · Turn ' + Number(n.anchor) : '') +
          '</small>' +
          btn('dropPlan', n.id, 'Remove', '', 'flat') +
          '</div><h3>' +
          esc(n.label) +
          '</h3>' +
          (n.prompt ? '<p>' + esc(n.prompt) + '</p>' : '') +
          '<div class="row">' +
          (n.prompt ? btn('copy', n.id, 'Copy', 'clipboard') : '') +
          '</div></article>',
      )
      .join('') +
    btn('plan', i, 'New plan', 'plus', 'flat')
  if (!drawer.open) drawer.showModal()
  if (chosen) $('.pickedPlan', drawer)?.scrollIntoView({ block: 'nearest' })
}
function search(mode) {
  const projects = mode === 'project'
  const all = mode === 'search' || projects
  const caption = projects ? 'Find a project' : all ? 'Find a thread' : 'Find a thread to pin'
  finder.setAttribute('aria-label', caption)
  finder.innerHTML =
    '<div class="findRow">' +
    icon('search', 18) +
    '<input id="findInput" type="search" autocomplete="off" aria-label="' +
    caption +
    '" placeholder="' +
    caption +
    '"><kbd>Esc</kbd></div>' +
    (!all && hasSidebar() ? '<p class="pinGuide">Pinning adds the thread here and in Codex.</p>' : '') +
    '<div id="choices"></div>'
  let n = 0,
    list = []
  const mark = () => {
    const items = $$('.item', finder)
    items.forEach((e, k) => e.classList.toggle('highlight', k === n))
    items[n]?.scrollIntoView({ block: 'nearest' })
  }
  const update = () => {
    list = matching(el('findInput').value, all ? 'all' : 'pinSearch').slice(0, 120)
    el('choices').innerHTML =
      list.map((x) => (projects ? projectMatch(x) : item(x, all ? 'all' : 'pinSearch'))).join('') ||
      empty('No matching threads', 'Try another title.')
    n = 0
    mark()
  }
  finder.onkeydown = (e) => {
    if (e.target !== el('findInput')) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      n = Math.min(list.length - 1, Math.max(0, n + (e.key === 'ArrowDown' ? 1 : -1)))
      mark()
    } else if (e.key === 'Enter' && list[n]) {
      e.preventDefault()
      finder.close()
      if (projects) chooseProject(list[n].id)
      else if (all) openFocus(list[n].id)
      else pin(list[n].id)
    }
  }
  el('findInput').oninput = update
  finder.showModal()
  update()
}
function jumpTurn(n) {
  if (!n) return
  pendingTurn = n
  pendingMoment = null
  selectedTurn = 0
  focusRange = ''
  render(true)
  saveRoute()
  showEvidence()
}
function turnSearch() {
  finder.setAttribute('aria-label', 'Find a turn')
  const i = focusId
  if (!i) return
  finder.innerHTML =
    '<div class="findRow">' +
    icon('search', 18) +
    '<input id="findInput" type="search" autocomplete="off" aria-label="Find a turn" placeholder="Find words or a turn number"><kbd>Esc</kbd></div><div id="choices"></div>'
  let ticket = 0,
    timer,
    n = 0,
    rows = []
  const mark = () => {
    const items = $$('.item', finder)
    items.forEach((e, k) => e.classList.toggle('highlight', k === n))
    items[n]?.scrollIntoView({ block: 'nearest' })
  }
  const input = el('findInput'),
    area = el('choices')
  const update = async () => {
    const task = ++ticket
    rows = []
    try {
      const q = input.value.trim().slice(0, 160)
      const result = await api('find?id=' + i + '&q=' + encodeURIComponent(q))
      if (task !== ticket || area !== el('choices') || !finder.open) return
      rows = result.hits
      area.innerHTML =
        rows
          .map(
            (x) =>
              '<button class="item turnResult" data-cmd="jump" data-n="' +
              x.number +
              '"><span>#' +
              x.number +
              '</span><span><strong>' +
              esc(x.section) +
              '</strong><small>' +
              esc(x.text) +
              '</small></span></button>',
          )
          .join('') || empty('No matching turns', 'Try a shorter phrase or a turn number.')
      n = 0
      mark()
    } catch (e) {
      if (task === ticket) area.innerHTML = empty('Search unavailable', 'Try again in a moment.')
    }
  }
  finder.onkeydown = (e) => {
    if (e.target !== input) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      n = Math.min(rows.length - 1, Math.max(0, n + (e.key === 'ArrowDown' ? 1 : -1)))
      mark()
    } else if (e.key === 'Enter' && rows[n]) {
      e.preventDefault()
      finder.close()
      jumpTurn(rows[n].number)
    }
  }
  input.oninput = () => {
    clearTimeout(timer)
    rows = []
    ticket++
    timer = setTimeout(update, 110)
  }
  finder.showModal()
  update()
}

// One turn on demand, using only the ordinary progress notes visible to the user.
// Stay on the same turn if the user is reading when a new turn begins.
drawer.addEventListener('click', (event) => {
  if (event.target !== drawer || !el('progressBody')) return
  const box = drawer.getBoundingClientRect()
  if (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  )
    drawer.close()
})
function progressPanel(i, n = rec(i).count) {
  const r = rec(i),
    stage = r.stages.find((s) => s.first <= n && s.last >= n)
  if (!stage) {
    notice('This turn is unavailable.')
    return
  }
  const list = parts(stage)
  const chosen = list.find((z) => z.first <= n && z.last >= n)
  const heading = chosen ? stepTitle(i, chosen) : titleOf(i, stage)
  const jump = (j, label) => btn('inspectTurn', i, label, '', 'flat', 'data-n="' + j + '"')
  drawer.innerHTML =
    '<div class="between"><h2 id="drawerTitle" tabindex="-1" autofocus>' +
    esc(titleOf(i, stage)) +
    '</h2>' +
    tool('closeDrawer', '', 'Close', 'close') +
    '</div>' +
    '<p class="muted summaryName">' +
    esc(nameOf(i)) +
    ' · ' +
    esc(range(stage)) +
    '</p>' +
    (list.length > 1
      ? '<nav class="stageSteps" aria-label="Steps in this stage">' +
        list
          .map(
            (z) =>
              '<button data-cmd="inspectTurn" data-id="' +
              esc(i) +
              '" data-n="' +
              z.last +
              '" aria-current="' +
              (chosen === z) +
              '"><span>' +
              esc(stepTitle(i, z)) +
              '</span><small>' +
              esc(range(z)) +
              '</small></button>',
          )
          .join('') +
        '</nav>'
      : '') +
    '<div class="turnNav">' +
    (n > stage.first ? jump(n - 1, '← Previous') : '<span></span>') +
    '<strong>Turn ' +
    n +
    '</strong>' +
    (n < stage.last ? jump(n + 1, 'Next →') : '<span></span>') +
    '</div>' +
    (heading !== titleOf(i, stage) ? '<h3 class="turnHeading">' + esc(heading) + '</h3>' : '') +
    '<div id="progressBody" data-id="' +
    i +
    '" data-n="' +
    n +
    '"><p class="muted">Reading updates…</p></div>' +
    '<div class="between progressFoot"><div id="progressNext"></div>' +
    btn('showTurn', i, 'Open turn', 'book', 'btn', 'data-n="' + n + '"') +
    '</div>'
  if (!drawer.open) drawer.showModal()
  el('progressBody').summaryTime = r.summaryState?.time
  drawer.scrollTop = 0
  const current = drawer.querySelector('.stageSteps [aria-current=true]')
  if (current)
    current.parentNode.scrollTop =
      current.offsetTop - current.parentNode.clientHeight / 2 + current.clientHeight / 2
  el('drawerTitle').focus({ preventScroll: true })
  refreshProgress()
}
async function refreshProgress() {
  const root = el('progressBody')
  if (!root || !drawer.open || root.busy) return
  const i = root.dataset.id,
    r = rec(i),
    n = Number(root.dataset.n)
  if (
    root.summaryTime !== r.summaryState?.time &&
    r.stages?.some((s) => s.first <= n && s.last >= n) &&
    !window.getSelection()?.toString()
  ) {
    const position = drawer.scrollTop
    progressPanel(i, n)
    drawer.scrollTop = position
    return
  }
  const newer = r.count > n
  paint(
    el('progressNext'),
    newer ? btn('progress', i, 'Latest · Turn ' + r.count, 'forward', 'flat latestLink') : '',
  )
  const version = [
    r.count,
    r.recentUpdates,
    r.status,
    r.pulseTime,
    r.pulse,
    r.replyTime,
    r.reply,
    r.summaryState?.time,
  ].join('|')
  if (root.key === version || (root.hasNewer && newer) || (root.key && window.getSelection()?.toString()))
    return
  root.busy = true
  try {
    const data = await api('turns?id=' + i + '&first=' + n + '&last=' + n)
    if (root !== el('progressBody') || !drawer.open) return
    const turn = data.turns[0]
    if (!turn || (root.turnId && root.turnId !== turn.id)) {
      root.innerHTML = '<p class="muted">This turn is no longer available.</p>'
      return
    }
    const state = turn.state === 'Open turn' ? (newer ? 'Recorded' : r.status) : turn.state
    const rows = turn.activity.filter((a) => a.text)
    const reply = turn.answer && turn.state === 'Answered'
    const newest = reply ? { text: turn.answer, time: turn.end } : rows.at(-1)
    const earlier = reply ? rows : rows.slice(0, -1)
    const heading = reply
      ? newer
        ? 'Reply to turn ' + n
        : 'Latest reply'
      : state === 'Interrupted'
        ? 'Last update before interruption'
        : newer
          ? 'Last update in turn ' + n
          : 'Latest update'
    const latest = newest
      ? '<section class="lastNote ' +
        tone(state) +
        '"><div class="between"><h3>' +
        heading +
        '</h3><time title="' +
        esc(fullDate(newest.time)) +
        '">' +
        esc(dateStr(newest.time) + ' · ' + stamp(newest.time)) +
        '</time></div>' +
        '<div class="progressText">' +
        (reply
          ? collapsible(newest.text, 'Reply excerpt', 'progressReply', 210)
          : collapsible(newest.text, 'Progress', 'progressLatest', 270)) +
        '</div></section>'
      : turn.portable
        ? '<p class="muted">' +
          esc(turn.title) +
          (turn.updates ? ' · ' + count(turn.updates, 'update') : '') +
          '</p><p class="muted">No progress notes for this turn.</p>'
        : '<p class="muted">No progress messages recorded for this turn.</p>'
    let units = (turn.moments || []).filter((x) => x.source === 'updates' && x.eventStart < earlier.length)
    // If grouping is unavailable, retain every original message.
    if (!units.length && earlier.length)
      units = [
        {
          title: 'Earlier updates',
          eventStart: 0,
          eventEnd: earlier.length,
          start: earlier[0].time,
        },
      ]
    const entries = units.map((m) => {
      const items = earlier.slice(m.eventStart, m.eventEnd)
      const key = 'g' + m.eventStart
      return (
        '<details class="progressGroup" data-keep="' +
        key +
        '" ' +
        (units.length === 1 && earlier.length <= 3 ? 'open' : '') +
        '><summary>' +
        '<time>' +
        esc(timeStr(m.start)) +
        '</time><span>' +
        esc(m.id ? stepTitle(i, m) : m.title) +
        '</span><small>' +
        count(items.length, 'update') +
        '</small>' +
        icon('chevron', 14) +
        '</summary>' +
        '<ol class="noteList">' +
        items.map(updateRow).join('') +
        '</ol></details>'
      )
    })
    // Keep the opening and four recent steps in view. Collapsing changes
    // presentation only. The group holds the actual messages, in order.
    let chunks = entries.join('')
    let hiddenKeys = []
    if (entries.length > 6) {
      const end = entries.length - 4
      hiddenKeys = units.slice(1, end).map((m) => 'g' + m.eventStart)
      const hiddenCount = units[end].eventStart - units[1].eventStart
      const from = stepTitle(i, units[1]),
        to = stepTitle(i, units[end - 1])
      const endpoints = from === to ? from : from + ' → ' + to
      chunks =
        entries[0] +
        '<details class="progressFold" data-keep="earlierSteps"><summary><span class="foldText">' +
        count(end - 1, 'earlier step') +
        '<span class="foldNames">' +
        esc(endpoints) +
        '</span></span><small>' +
        count(hiddenCount, 'update') +
        '</small>' +
        icon('chevron', 14) +
        '</summary>' +
        entries.slice(1, end).join('') +
        '</details>' +
        entries.slice(end).join('')
    }
    const caption = (turn.portable || webMode === 'demo') && r.stages.find((s) => n >= s.first && n <= s.last)
    const body =
      (caption?.demoCaption
        ? '<section class="stageCaption"><strong>Stage summary</strong><p>' +
          esc(caption.demoCaption) + '</p></section>'
        : '') +
      (caption?.source === 'Terra Medium'
        ? '<section class="stageCaption"><strong>Terra Medium · ' +
          (caption.earlier ? 'Earlier summary' : 'Stage summary') +
          '</strong><p>' +
          esc(caption.summary) +
          '</p></section>'
        : '') +
      (turn.portable && caption?.source === 'Terra Medium' && !newest ? '' : latest) +
      (chunks
        ? '<section class="pastNotes">' +
          (units.length > 1 ? '<h3>Earlier in this turn</h3>' : '') +
          chunks +
          '</section>'
        : '')
    const scroll = drawer.scrollTop
    const expanded = new Map($$('details', root).map((d) => [d.dataset.keep, d.open]))
    const focus = document.activeElement.closest('details')?.dataset.keep
    const previousHidden = new Set($$('.progressFold .progressGroup', root).map((d) => d.dataset.keep))
    if (hiddenKeys.some((key) => !previousHidden.has(key) && (expanded.get(key) || key === focus)))
      expanded.set('earlierSteps', true)
    paint(root, body)
    for (const d of $$('details', root)) {
      if (expanded.has(d.dataset.keep)) d.open = expanded.get(d.dataset.keep)
      if (focus && focus === d.dataset.keep) $('summary', d)?.focus({ preventScroll: true })
    }
    drawer.scrollTop = scroll
    root.key = version
    root.turnId = turn.id
    root.hasNewer = newer
  } catch {
    if (!root.key) root.innerHTML = '<p class="muted">Could not read updates. Retrying when connected.</p>'
  } finally {
    root.busy = false
  }
}
function summaryPanel(i) {
  drawer.innerHTML =
    '<div class="between"><h2 id="drawerTitle">Thread summary</h2>' +
    tool('closeDrawer', '', 'Close', 'close') +
    '</div>' +
    '<p class="muted summaryName">' +
    esc(nameOf(i)) +
    ' · ' +
    count(rec(i).count) +
    '</p>' +
    '<div id="summaryOutline" data-id="' +
    i +
    '"></div><div id="summaryControls"></div>'
  updatePanel(true)
  if (!drawer.open) drawer.showModal()
  drawer.scrollTop = 0
}
function updatePanel(force = false) {
  const outline = el('summaryOutline')
  if (!outline || (!force && !drawer.open)) return
  const position = drawer.scrollTop
  const active = drawer.contains(document.activeElement) ? document.activeElement.dataset.cmd : null
  if (outline) {
    const i = outline.dataset.id,
      r = rec(i),
      st = r.summaryState || {}
    const groups = r.stages
      .map((s) => {
        const latest = s.last === r.count
        const local = s.source === 'Local preview'
        const txt = latest && r.pulse ? r.pulse : s.summary
        return (
          '<button class="outlineEntry ' +
          tone(stateFor(i, s)) +
          '" data-cmd="summaryStage" data-id="' +
          i +
          '" data-stage="' +
          esc(s.id) +
          '"><span class="outlineTick">' +
          icon(glyph(stateFor(i, s)), 14) +
          '</span>' +
          '<span><span class="between"><b>' +
          esc(titleOf(i, s)) +
          '</b><small>' +
          range(s) +
          '</small></span><span class="snippet">' +
          (latest && r.pulse
            ? '<time>' + esc(recent(r.pulseTime)) + ' · </time>'
            : local
              ? 'Local preview · '
              : '') +
          esc(txt) +
          '</span></span></button>'
        )
      })
      .join('')
    paint(outline, groups)
    paint(
      el('summaryControls'),
      '<p class="muted">' +
        esc(
          !r.portable
            ? 'Select a stage to inspect its turns.'
            : st.loading
              ? 'Terra Medium is summarizing this thread.'
              : st.source === 'terra'
                ? 'Terra Medium · ' +
                  st.covered +
                  ' of ' +
                  r.count +
                  ' turns covered' +
                  (st.sampled ? ' · Sampled history' : '') +
                  (st.dirty ? ' · New activity pending' : '')
                : 'Local labels · Open Live for Terra Medium status.',
        ) +
        '</p>',
    )
  }
  if (active && document.activeElement === document.body)
    $$('button', drawer)
      .find((b) => b.dataset.cmd === active)
      ?.focus({ preventScroll: true })
  drawer.scrollTop = position
}
function navigate(p, write = true, route = '', turn = 0, moment = null) {
  if (!focusId) scrolls[page] = [viewport.scrollLeft, viewport.scrollTop]
  if (!focusId && page !== 'custom') remembered[page] = selection
  if (page === 'home' && focusId && pinned(focusId) && currentStage()) {
    remembered.home = { i: focusId, id: currentStage().id, follow: !focusStage }
    dockDismissed = false
  }
  page = ['home', 'board', 'custom'].includes(p) ? p : 'home'
  if (page === 'custom') ensureProject(route)
  selection = remembered[page] || null
  if (page === 'home' && !selection && !dockDismissed) {
    try {
      const last = JSON.parse(sampleStore.getItem('task-map.pinned-selection'))
      if (last?.i && pinned(last.i) && typeof last.id === 'string')
        selection = { i: last.i, id: last.id, follow: !!last.follow }
    } catch {}
  }
  focusId = route && threads.has(route) ? route : ''
  if (focusId && !records.has(focusId))
    records.set(focusId, { id: focusId, stages: [], status: 'Loading', count: 0 })
  focusStage = ''
  focusStep = -1
  focusRange = ''
  detailKey = ''
  busyDetails = false
  selectedTurn = 0
  pendingTurn = turn
  pendingMoment = moment
  seq++
  version++
  pickerOpen = false
  limit = 60
  if (write) history.pushState(null, '', page === 'custom' ? projectRoute() : '#' + page)
  library.innerHTML = ''
  render(true)
  if (!focusId) viewport.scrollTo(...scrolls[page])
  refresh()
}
const progressHash = (i, n) => '#home/' + i + '/' + n + '/progress'
function closeProgressRoute() {
  if (!el('progressBody') || !location.hash.endsWith('/progress')) return
  if (focusId) saveRoute()
  else history.replaceState(history.state, '', '#home')
}
drawer.addEventListener('close', () => {
  if (!drawer.open && !progressRoute) closeProgressRoute()
})
function route() {
  const [p, i, turn, moment] = location.hash
    .slice(1)
    .replace(/^projects(?=\/|$)/, 'custom')
    .split('/')
  if (drawer.open) drawer.close()
  const n = Number(turn)
  if (p === 'custom' && i === 'project') {
    progressRoute = null
    mindId = threads.has(turn) ? turn : ''
    navigate('custom', false)
    if (turn !== mindId) {
      history.replaceState(null, '', projectRoute())
      if (turn) notice('That project is unavailable on this session list.')
    }
    return
  }
  if (p === 'history') {
    history.replaceState(null, '', location.hash.replace('#history', '#home'))
    return route()
  }
  if (p === 'home' && moment === 'progress' && threads.has(i) && Number.isSafeInteger(n) && n > 0) {
    progressRoute = { id: i, n }
    return navigate('home', false, pinned(i) ? '' : i, pinned(i) ? 0 : n)
  }
  progressRoute = null
  navigate(p || 'home', false, i, n || 0, moment == null ? null : Number(moment))
}
function render(structural = false) {
  if (!cfg || drag || pan || dragSource) return
  const old = document.activeElement
  const focus =
    old && viewport.contains(old)
      ? [old.dataset.cmd, old.dataset.id, old.dataset.stage, old.dataset.n, old.closest('.mapCard')?.id]
      : null
  const left = viewport.scrollLeft,
    top = viewport.scrollTop
  const previous = el('workspace').dataset.page,
    now = focusId ? 'focus' : page
  const same = previous === now
  el('workspace').dataset.page = now
  document.title = focusId
    ? 'Task map · Thread'
    : 'Task map · ' + { home: 'Home', custom: 'Projects', board: 'Saved layout' }[page]
  $$('nav button').forEach((b) => {
    if (b.dataset.page === (page === 'board' ? 'custom' : page)) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  })
  el('zoom').hidden = true
  library.hidden = true
  if (!focusId && page !== 'custom') {
    if (
      selection &&
      (!activeIds().includes(selection.i) ||
        (page === 'home' &&
          (homeFold(selection.i) || homeFold(selection.i, stageOf(selection.i, selection.id)))))
    )
      selection = null
    if (!selection && page === 'home' && !dockDismissed && lastSync) {
      const i =
        ordered(cfg.pins).find(
          (j) => rec(j).status === 'Active' && !homeFold(j) && !homeFold(j, rec(j).stages.at(-1)),
        ) || ordered(cfg.pins).find((j) => rec(j).count && !homeFold(j) && !homeFold(j, rec(j).stages.at(-1)))
      if (i) selection = { i, id: rec(i).stages.at(-1)?.id, follow: true }
    }
    if (selection?.follow) selection.id = rec(selection.i).stages.at(-1)?.id
    if (
      selection &&
      rec(selection.i).stages.length &&
      !rec(selection.i).stages.some((s) => s.id === selection.id)
    ) {
      selection.id = rec(selection.i).stages.at(-1).id
      selection.follow = true
    }
    remembered[page] = selection
    if (page === 'home') {
      try {
        if (selection?.id) sampleStore.setItem('task-map.pinned-selection', JSON.stringify(selection))
        else if (dockDismissed) sampleStore.removeItem('task-map.pinned-selection')
      } catch {}
    }
  }
  resizer.disconnect()
  if (page !== 'custom' || focusId) dockView()
  if (focusId) focusMap()
  else if (page === 'home') home()
  else if (page === 'custom') mindMap()
  else custom()
  for (const n of $$('#lanes,#world,#journey,.lane,.chain,#mindTree')) resizer.observe(n)
  viewport.scrollTo(same ? left : 0, same ? top : 0)
  scheduleLines()
  if (focus && page !== 'custom' && old !== document.activeElement && old !== document.body) {
    const found = $$('button', viewport).find(
      (b) =>
        b.dataset.cmd === focus[0] &&
        b.dataset.id === focus[1] &&
        b.dataset.stage === focus[2] &&
        b.dataset.n === focus[3] &&
        b.closest('.mapCard')?.id === focus[4],
    )
    found?.focus({ preventScroll: true })
  }
}
function select(i, id, always = false) {
  if (page === 'home') revealHome(i, id)
  selection =
    !always && selection?.i === i && selection.id === id
      ? null
      : { i, id, follow: page === 'home' && id === rec(i).stages.at(-1)?.id }
  dockDismissed = !selection
  render(true)
  const picked = $('[aria-pressed=true]', viewport)
  if (picked) {
    const v = viewport.getBoundingClientRect(),
      b = picked.getBoundingClientRect()
    if (b.top < v.top || b.bottom > v.bottom) picked.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}
async function handle(b) {
  if (!cfg) return
  const { cmd, id: i, stage, step, n, anchor } = b.dataset
  if (!cmd && !b.dataset.page) return
  if (menu.matches(':popover-open')) menu.hidePopover()
  if (finder.open) finder.close()
  if (b.dataset.page) return navigate(b.dataset.page)
  switch (cmd) {
    case 'home':
      return navigate('home')
    case 'foldProject':
      return foldHome(i)
    case 'homeExpand':
      return foldHome(i, stage, step)
    case 'childMenu':
      return homeChildMenu(b)
    case 'nodeDo':
      return runNodeCommand(b.dataset.action)
    case 'homeBranches':
      return branchIndex(b, i)
    case 'mindProject':
      return chooseProject(i)
    case 'board':
      return navigate('board')
    case 'mind':
      return mindAction(b)
    case 'back':
      return history.state?.fromMap ? history.back() : navigate(page)
    case 'sync':
      return showConnection()
    case 'summary':
      return summaryPanel(i)
    case 'progress': {
      if (n) return progressPanel(i, Number(n))
      if (drawer.open) {
        const stage = rec(i).stages.at(-1)
        if (!focusId && stage && pinned(i)) select(i, stage.id, true)
        if (location.hash.endsWith('/progress'))
          history.replaceState(history.state, '', progressHash(i, rec(i).count))
      }
      return progressPanel(i)
    }

    case 'showTurn': {
      closeProgressRoute()
      drawer.close()
      if (focusId !== i) openFocus(i)
      return jumpTurn(Number(n))
    }
    case 'latest':
      return select(i, rec(i).stages.at(-1)?.id, true)

    case 'summaryStage': {
      drawer.close()
      if (!focusId && page === 'custom' && mindId === i) return revealMindStage(stage)
      if (focusId === i) {
        const pos = rec(i).stages.findIndex((x) => x.id === stage)
        if (pos >= 0) selectStage(pos)
      } else if (!focusId && page === 'home' && pinned(i)) {
        select(i, stage, true)
        $('.lane [aria-pressed=true]', viewport)?.focus({ preventScroll: true })
      } else openFocus(i, stage)
      return
    }
    case 'retry':
      drawer.close()
      if (focusId) loadDetail()
      return refresh()
    case 'origin': {
      openFocus(i)
      if (Number(n)) {
        pendingTurn = Number(n)
        render(true)
        history.replaceState(history.state, '', viewHash() + '/' + i + '/' + n)
      }
      return
    }
    case 'focus':
      return openFocus(i)
    case 'all':
      return stagesMenu(b, i)
    case 'full':
    case 'step':
      if (cmd === 'step' && page === 'home')
        return progressPanel(i, parts(stageOf(i, stage))[Number(step)].last)
      return openFocus(i, stage, step == null ? -1 : Number(step))
    case 'stageFocus':
      return selectStage(rec(focusId).stages.findIndex((a) => a.id === stage))
    case 'stepFocus':
      return selectStage(
        rec(focusId).stages.indexOf(currentStage()),
        parts(currentStage()).findIndex((a) => a.id === step),
      )
    case 'select': {
      const s = stageOf(i, stage)
      if (!s) return
      select(i, stage, true)
      return progressPanel(i, s.last)
    }
    case 'inspectTurn':
      return progressPanel(i, Number(n))
    case 'dismiss':
      selection = null
      dockDismissed = true
      return render(true)
    case 'more':
      limit += 60
      return listThreads()
    case 'pin':
      return pin(i, true)
    case 'unpin':
      return pin(i, false)
    case 'library':
      pickerOpen = !pickerOpen
      camera = null
      limit = 60
      render(true)
      if (pickerOpen) el('libSearch').focus()
      return
    case 'add':
      return addCard(i)
    case 'remove':
      return removeCard(i)
    case 'allPins':
      if (cfg.pins.every(onMap)) return notice('All pinned threads are on the map.')
      autoFit = true
      camera = null
      explicitFit = false
      return save((c) => {
        for (const id of c.pins) if (!c.layout[id]) c.layout[id] = slot(c)
      }, 'Added pinned threads')
    case 'arrange':
      return arrange()
    case 'in':
    case 'out':
    case 'fit':
    case 'normal':
      camera = null
      autoFit = cmd === 'fit'
      explicitFit = autoFit
      zoom =
        cmd === 'normal'
          ? 1
          : Math.max(0.5, Math.min(1.65, Math.round((zoom + (cmd === 'in' ? 0.1 : -0.1)) * 100) / 100))
      applyZoom()
      if (autoFit) viewport.scrollTo(0, 0)
      return
    case 'menu':
      return showMenu(b, i)
    case 'pinSearch':
      return search(cmd)
    case 'search':
      return search(page === 'custom' && !focusId ? 'project' : 'search')
    case 'turnSearch':
      return turnSearch()
    case 'jump':
      return jumpTurn(Number(n))

    case 'cancel':
      return editor.close()
    case 'closeDrawer':
      return drawer.close()
    case 'rename':
      return form(
        'Rename on this map',
        '<label>Thread name<input name="label" required maxlength="80" value="' +
          esc(nameOf(i)) +
          '"></label><p class="muted">The original Codex name stays unchanged.</p>',
        (d) =>
          save((c) => {
            c.names[i] = d.label.trim()
          }),
      )
    case 'label': {
      const s = stageOf(i, stage),
        z = currentStep(),
        both = parts(s).length > 1
      const field = (kind, title, value) =>
        '<label>' +
        kind +
        '<input name="' +
        kind +
        '" required maxlength="50" value="' +
        esc(value) +
        '"></label><p class="muted">Original · ' +
        esc(title) +
        '</p>'
      return form(
        'Edit labels',
        field('Stage', s.title, titleOf(i, s)) + (both ? field('Step', z.title, stepTitle(i, z)) : ''),
        async (d) => {
          const ok = await save((c) => {
            const assign = (key, label, original) => {
              if (label.trim() === original) delete c.labels[key]
              else c.labels[key] = label.trim()
            }
            assign(stageKey(i, s), d.Stage, s.title)
            if (both) assign(stepKey(i, z), d.Step, z.title)
          })
          if (ok) drawEvidence(true)
          return ok
        },
      )
    }
    case 'group':
      return groupTurns(i)
    case 'manage':
      return manageGroups(i)
    case 'ungroup':
      return ungroup(i, b.dataset.group)
    case 'plan':
      return plan(i, anchor)
    case 'plans':
      return showPlans(i)
    case 'dropPlan': {
      const note = cfg.notes.find((n) => n.id === i)
      const ok = await save(
        (c) => {
          c.notes = c.notes.filter((n) => n.id !== i)
        },
        'Plan removed',
        async () => {
          await save((c) => c.notes.push(note))
          if (drawer.open) showPlans(note.thread)
        },
      )
      if (ok) showPlans(note.thread)
      return
    }
    case 'copy':
      await navigator.clipboard.writeText(cfg.notes.find((n) => n.id === i).prompt)
      b.textContent = 'Copied'
      return
  }
}
document.addEventListener('click', (event) => {
  if (skipClick) {
    event.preventDefault()
    skipClick = false
    return
  }
  const b = event.target.closest('button')
  if (b) handle(b).catch((e) => notice(e.message))
  if (event.target instanceof HTMLDialogElement) {
    const r = event.target.getBoundingClientRect()
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      event.target.close()
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drag) {
    e.preventDefault()
    endDrag(true)
    return
  }
  if (!cfg || $('dialog[open]')) return
  if (menu.matches(':popover-open')) {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      const list = $$('button', menu)
      list[
        (list.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length
      ].focus()
    }
    return
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    search(page === 'custom' && !focusId ? 'project' : 'search')
    return
  }
  if (e.target.matches('input,select,textarea')) return
  if (!focusId && nodeShortcut(e)) return
  if (
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.shiftKey &&
    page === 'home' &&
    !focusId &&
    ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key) &&
    e.target.closest('.lane')
  ) {
    const i = e.target.closest('.lane').dataset.lane
    const old = rec(i).stages.findIndex((s) => s.id === e.target.dataset.stage)
    let target = i,
      stageIndex = old
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const order = ordered(cfg.pins)
      target = order[order.indexOf(i) + (e.key === 'ArrowUp' ? -1 : 1)]
      if (!target) return
      stageIndex =
        old === rec(i).stages.length - 1 || old === -1
          ? rec(target).stages.length - 1
          : Math.min(old, rec(target).stages.length - 1)
    } else stageIndex += e.key === 'ArrowLeft' ? -1 : 1
    const stage = rec(target).stages[stageIndex]
    if (!stage) return
    e.preventDefault()
    select(target, stage.id, true)
    $('.lane [aria-pressed=true]', viewport)?.focus({ preventScroll: true })
    return
  }
  if (focusId && e.key === '/' && !e.metaKey && !e.ctrlKey) {
    e.preventDefault()
    turnSearch()
    return
  }
  if (e.key === 'Escape') {
    if (focusId) history.state?.fromMap ? history.back() : navigate(page)
    else if (page === 'custom') return clearMindSelection()
    else if (pickerOpen) {
      pickerOpen = false
      render(true)
    } else if (selection) {
      selection = null
      dockDismissed = true
      render(true)
    }
  }
})
window.addEventListener('hashchange', () => {
  if (cfg) route()
})
function fitSelection() {
  if (!el('journey')) return
  for (const col of $$('.chainWindow')) {
    const pick = $('[aria-pressed=true]', col)
    if (!pick) continue
    const a = pick.getBoundingClientRect(),
      b = col.getBoundingClientRect()
    if (a.top < b.top + 5 || a.bottom > b.bottom - 5)
      col.scrollTop += a.top - b.top - (b.height - a.height) / 2
  }
}
window.addEventListener('resize', () => {
  scheduleLines()
  if (el('world')) applyZoom()
  if (el('mindTree')) sizeMind()
  fitSelection()
})
for (const point of [wide, matchMedia('(max-width:680px)')])
  point.addEventListener('change', () => {
    if (cfg && ['home', 'custom'].includes(page) && !focusId) render(true)
  })
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh()
})
window.addEventListener('focus', () => refresh())
async function boot() {
  try {
    await load()
    route()
    if (webSource.info?.().watching)
      setInterval(() => {
        if (!document.hidden) refresh()
      }, 3000)
  } catch (e) {
    console.warn(e.message)
    sync('offline')
    viewport.innerHTML = empty('Cannot connect to Task map', 'Please reconnect your session source.')
    showConnection()
  }
}
