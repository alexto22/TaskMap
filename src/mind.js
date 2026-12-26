'use strict'
// A fold is an individual viewing preference. Labels are shared by both maps
// and refer to the same recorded turn IDs even after a new turn arrives.
const viewStore = {
  get(key, fallback = null) {
    try {
      return JSON.parse(sampleStore.getItem('task-map.' + key)) ?? fallback
    } catch {
      return fallback
    }
  },
  put(key, value) {
    try {
      sampleStore.setItem('task-map.' + key, JSON.stringify(value))
    } catch {
      notice('Your browser can only keep this view until the tab closes.')
    }
  },
}
let mindId = '',
  activeNode = null
const homeFolds = new Set(viewStore.get('home-folds', []))
const foldId = (i, s, z) => (z ? stepKey(i, z) : s ? stageKey(i, s) : i)
function homeFold(i, s, z) {
  return homeFolds.has(foldId(i, s, z))
}
function revealHome(i, id) {
  const projectRemoved = homeFolds.delete(i)
  if (homeFolds.delete(i + ':' + id) || projectRemoved) viewStore.put('home-folds', [...homeFolds])
}
function foldHome(i, id, part) {
  const s = id ? rec(i).stages.find((x) => x.id === id) : null
  const z = part && s ? parts(s).find((x) => x.id === part) : null
  if ((id && !s) || (part && !z)) return notice('The step changed. Choose it again.')
  const key = foldId(i, s, z),
    closing = !homeFolds.has(key)
  if (closing) homeFolds.add(key)
  else homeFolds.delete(key)
  viewStore.put('home-folds', [...homeFolds])
  if (closing && selection?.i === i && (!s || (!z && s.id === selection.id))) {
    selection = null
    dockDismissed = true
  }
  if (!closing && s && !z) return select(i, s.id, true)
  render(true)
  const target = $$('[data-cmd]', z ? dock : viewport).find(
    (n) =>
      n.dataset.id === i &&
      (s ? n.dataset.stage === id && (!z || n.dataset.step === part) : n.dataset.cmd === 'menu') &&
      n.dataset.cmd !== 'childMenu',
  )
  target?.focus({ preventScroll: true })
}
function foldedProject(i) {
  const r = rec(i),
    s = r.stages.at(-1)
  return (
    '<div class="slot foldedLane">' +
    btn(
      'foldProject',
      i,
      count(r.stages.length, 'stage') + ' · Expand',
      'chevron',
      'node compactNode ' + tone(r.status),
      'aria-expanded="false" title="' + esc('Expand stages for ' + nameOf(i)) + '"',
    ) +
    (s ? '<div class="laneLatest">' + esc(titleOf(i, s)) + summaryStatus(i, s) + '</div>' : '') +
    '</div>'
  )
}
function childData(s, z) {
  return 'data-stage="' + esc(s.id) + '"' + (z ? ' data-step="' + esc(z.id) + '"' : '')
}
function childTool(i, s, z, docked = false) {
  const label = z ? stepTitle(i, z) : titleOf(i, s)
  return (
    '<span class="' +
    (docked ? 'dockMenu' : 'childOpts') +
    '">' +
    tool('childMenu', i, 'Options for ' + label, 'more', childData(s, z) + ' aria-haspopup="true"') +
    '</span>'
  )
}
function homeCompact(i, s, tail, z) {
  const n = z || s,
    title = z ? stepTitle(i, z) : titleOf(i, s)
  const label = n.updates && z ? count(n.updates, 'update') : count(sizeOf(n))
  return (
    '<div class="' +
    (z ? 'childStep' : 'slot') +
    ' foldedSlot">' +
    btn(
      'homeExpand',
      i,
      label,
      'chevron',
      (z ? 'stepNode' : 'node') + ' ' + tone(stateFor(i, n)) + ' compactNode',
      childData(s, z) +
        ' aria-expanded="false" aria-label="Expand ' +
        esc(title) +
        '" title="Expand ' +
        esc(title) +
        ' · ' +
        range(n) +
        '"',
    ) +
    tail +
    '</div>'
  )
}
function homeChildMenu(anchor) {
  const { id: i, stage, step } = anchor.dataset
  const s = rec(i).stages.find((n) => n.id === stage)
  const z = step && s ? parts(s).find((n) => n.id === step) : null
  if (!s || (step && !z)) return notice('The step changed. Choose it again.')
  nodePopup(anchor, { i, s, z, home: true, kind: z ? 'step' : 'stage' })
}
function nodeLabel(node) {
  const { i, s, z, kind, link, plan: note } = node
  if (kind === 'goal') return [i + ':goal', defaultGoal(i)]
  if (kind === 'branch') return ['', threads.get(link.child)?.name || nameOf(link.child)]
  if (kind === 'plan') return ['', note.label]
  return z ? [stepKey(i, z), z.title] : [stageKey(i, s), s.title]
}
function userLabel(node) {
  const [key, original] = nodeLabel(node)
  if (node.kind === 'branch') return nameOf(node.link.child)
  return cfg.labels[key] || original
}
function nodePopup(anchor, node) {
  activeNode = node
  const { home, kind, i, s, z } = node
  const item = (cmd, label, pic) => btn('nodeDo', i, label, pic, 'menuItem', 'data-action="' + cmd + '"')
  const short =
    kind === 'goal' ? 'goal' : kind === 'branch' ? 'branch' : kind === 'plan' ? 'plan' : z ? 'step' : 'stage'
  const [key] = nodeLabel(node)
  const folded = !home && isMindFolded(node)
  menu.className = 'nodeMenu'
  menu.innerHTML =
    item('rename', 'Rename ' + short, 'edit') +
    item('collapse', (folded ? 'Expand ' : 'Collapse ') + short, folded ? 'plus' : 'minus') +
    ((key && cfg.labels[key]) || (node.link && cfg.names[node.link.child])
      ? item('reset', 'Restore original name', 'restore')
      : '') +
    '<hr>' +
    (home ? item('map', 'View in Projects', 'branch') : '') +
    (kind === 'plan'
      ? item('plans', 'View plan', 'list') + item('remove', 'Remove plan', 'close')
      : (kind === 'branch'
          ? item('follow', 'Open branch map', 'branch')
          : item('read', s ? 'Open turns' : 'Open thread', 'book')) +
        (s ? item('plan', 'Plan from here', 'plus') : ''))
  popAt(anchor)
}
function setNodeName(node, value) {
  const [key, original] = nodeLabel(node)
  const clean = value?.trim()
  const originalValue = userLabel(node)
  return save(
    (c) => {
      if (node.kind === 'plan') {
        const note = c.notes.find((n) => n.id === node.plan.id)
        if (!note || note.label !== originalValue) throw Error('This plan has changed.')
        note.label = clean
        return
      }
      const target = node.kind === 'branch' ? c.names : c.labels
      const labelKey = key || node.link.child
      if ((target[labelKey] || original) !== originalValue) throw Error('This label has changed.')
      if (!clean || clean === original) delete target[labelKey]
      else target[labelKey] = clean
    },
    clean ? 'Name saved' : 'Original name restored',
  )
}
function runNodeCommand(action) {
  const node = activeNode
  if (!node) return
  const { i, s, z, home, kind } = node
  const title = userLabel(node)
  const noun =
    kind === 'plan' ? 'plan' : kind === 'branch' ? 'branch' : kind === 'goal' ? 'goal' : z ? 'step' : 'stage'
  switch (action) {
    case 'rename': {
      form(
        'Rename ' + noun,
        '<label>' +
          noun[0].toUpperCase() +
          noun.slice(1) +
          ' name<input autofocus required maxlength="' +
          (kind === 'goal' ? 100 : kind === 'plan' ? 90 : 65) +
          '" name="label" value="' +
          esc(title) +
          '"></label><p class="muted">Saved in Task map. Your Codex conversation stays unchanged.</p>',
        (d) => setNodeName(node, d.label),
      )
      $('input', editor)?.select()
      return
    }
    case 'collapse':
      return home ? foldHome(i, s.id, z?.id) : toggleMindNode(node)
    case 'reset':
      return setNodeName(node, null)
    case 'map':
      return chooseProject(i, s.id, z?.id)
    case 'plans':
      return showPlans(i, node.plan.id)
    case 'remove':
      return removeMindPlan(node.plan)
    case 'follow':
      return chooseProject(node.link.child)
    case 'read':
      return openFocus(i, s?.id || '', z ? parts(s).findIndex((x) => x.id === z.id) : -1)
    case 'plan':
      return plan(i, (z || s).last)
  }
}

// Projects. Project selection and folding are local to this browser. Recorded
// turns, actual forks and saved plans always come from the selected session source.
let loadedProject = '',
  branchesReady = true,
  mindPrefs = {},
  viewingProject = null
let mindPick = '',
  pendingPick = null,
  mindNodes = new Map(),
  initialOpen = new Set(),
  mindGraph = null
const singleColumn = () => matchMedia('(max-width:780px)').matches
const projectRoute = () => (mindId ? '#projects/project/' + encodeURIComponent(mindId) : '#projects')
const defaultGoal = (i) => rec(i).goal || nameOf(i)
const stageId = (s) => 'stage:' + s.id
const childId = (z) => 'step:' + z.id
const foldStorage = () => 'folds.' + mindId
const saveFolds = () => viewStore.put(foldStorage(), mindPrefs)
const mindButton = (action, key = '') => 'data-action="' + action + '" data-key="' + esc(key) + '"'
function ensureProject(route) {
  const options = [
    route,
    mindId,
    viewStore.get('project'),
    remembered.home?.i,
    ...cfg.pins,
    ...Object.keys(cfg.layout),
  ]
  mindId = options.find((i) => threads.has(i)) || ''
  if (viewingProject !== mindId) {
    mindPick = ''
    if (pendingPick?.i !== mindId) pendingPick = null
    viewingProject = mindId
    scrolls.custom = [0, 0]
    mindPrefs = viewStore.get(foldStorage(), {})
    mindNodes.clear()
    mindGraph = null
    if (mindId) viewStore.put('project', mindId)
  }
}
function chooseProject(i, stage = '', step = '') {
  if (i && !threads.has(i)) return notice('This project is unavailable on this session list.')
  pendingPick = stage ? { i, stage, step } : null
  if (!focusId && page === 'custom' && i === mindId) {
    if (pendingPick) render(true)
    return
  }
  mindId = i
  navigate('custom')
}
function projectMatch(x) {
  const details = [pinned(x.id) ? 'Pinned' : '', x.archived ? 'Archived' : '', x.project, recent(x.updated)]
    .filter(Boolean)
    .join(' · ')
  return (
    '<div class="item"><button class="itemName" data-cmd="mindProject" data-id="' +
    esc(x.id) +
    '"><strong class="ellipsis">' +
    esc(nameOf(x.id)) +
    '</strong><small>' +
    esc(details) +
    '</small></button></div>'
  )
}
function projectOverflow() {
  const row = el('projectTabs')
  if (!row) return
  const track = row.parentElement
  const edges = () => {
    const max = row.scrollWidth - row.clientWidth
    track.classList.toggle('canLeft', row.scrollLeft > 1)
    track.classList.toggle('canRight', max - row.scrollLeft > 1)
  }
  edges()
  row.onscroll = edges
}
function mindHeader(r, relations) {
  const list = ordered(cfg.pins.filter((i) => threads.has(i)))
  if (mindId && !list.includes(mindId)) list.push(mindId)
  const prev = el('projectTabs')?.scrollLeft || 0
  const change = el('projectTabs')?.dataset.project !== mindId
  const tabs = list
    .map((i) =>
      btn(
        'mindProject',
        i,
        nameOf(i),
        '',
        'projectTab ellipsis ' + tone(rec(i).status),
        'aria-pressed="' + (mindId === i) + '" title="' + esc(nameOf(i)) + '"',
      ),
    )
    .join('')
  const projects =
    '<div class="mapHeading"><div class="mapProjects">' +
    btn(
      'mind',
      '',
      'All projects',
      'search',
      'projectSearch',
      mindButton('projects') + ' aria-haspopup="dialog"',
    ) +
    '<div class="projectTrack">' +
    tool('mind', '', 'Earlier projects', 'back', mindButton('earlierProjects')) +
    '<div id="projectTabs" data-project="' +
    esc(mindId) +
    '" role="group" aria-label="Projects">' +
    tabs +
    '</div>' +
    tool('mind', '', 'More projects', 'forward', mindButton('moreProjects')) +
    '</div></div></div>'
  const origin = parentOf(mindId)
  const n = relations.filter((l) => !l.created).length
  const detail = [count(r.count), count(r.stages.length, 'stage')].filter(Boolean).join(' · ')
  const from = origin
    ? btn(
        'mindProject',
        origin.parent,
        'From ' + nameOf(origin.parent) + (origin.after ? ' · Turn ' + origin.after : ''),
        'branch',
        'parentMap',
        'title="Go to ' + esc(nameOf(origin.parent)) + '"',
      )
    : ''
  const right =
    (r.count
      ? btn(
          'mind',
          mindId,
          r.status === 'Active' ? 'Current task' : 'Latest',
          r.status === 'Active' ? 'live' : 'clock',
          'flat jumpLatest',
          mindButton('latest'),
        ) +
        btn(
          'mind',
          mindId,
          'Map view',
          'down',
          'flat viewToggle',
          mindButton('view') +
            ' aria-haspopup="true" aria-label="Map view" title="Expand or collapse stages"',
        )
      : '') + tool('menu', mindId, 'Project options', 'more', 'aria-haspopup="true"')
  const content =
    '<div class="mindHeading"><div class="mindTitle"><h1 class="ellipsis" title="' +
    esc(nameOf(mindId)) +
    '">' +
    esc(nameOf(mindId)) +
    '</h1><small>' +
    esc(detail) +
    (n || webSource.info?.().more
      ? ' · ' +
        btn(
          'mind',
          mindId,
          n ? n + (n === 1 ? ' branch' : ' branches') : 'Find branches',
          'branch',
          'branchIndex linked',
          mindButton('branches') + ' aria-haspopup="true"',
        )
      : '') +
    '</small>' +
    from +
    '</div><div class="actions">' +
    right +
    '</div></div>'
  const html = projects + (mindId ? content : '')
  if (!el('projectTabs') || toolbar._mind !== html) {
    toolbar.innerHTML = html
    toolbar._mind = html
    const strip = el('projectTabs')
    strip.scrollLeft = prev
    if (change || prev === 0) {
      const tab = $('[aria-pressed=true]', strip)
      if (tab) {
        const end = tab.offsetLeft + tab.offsetWidth
        if (end > strip.scrollLeft + strip.clientWidth - 36) strip.scrollLeft = end - strip.clientWidth + 36
        if (tab.offsetLeft < strip.scrollLeft + 36) strip.scrollLeft = tab.offsetLeft - 36
      }
    }
    projectOverflow()
  }
}
function branchIndex(anchor, project = mindId) {
  menu.className = 'nodeMenu forkList'
  menu.innerHTML =
    links
      .filter((l) => l.parent === project)
      .map((l) => {
        const detail = [
          l.after ? 'Turn ' + l.after : 'Fork point unknown',
          l.count != null ? count(l.count) : '',
          l.status === 'Answered' ? 'Replied' : l.status,
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          '<button class="menuItem" data-cmd="mindProject" data-id="' +
          esc(l.child) +
          '"><span>' +
          esc(nameOf(l.child)) +
          '</span><small>' +
          esc(detail) +
          '</small></button>'
        )
      })
      .join('') +
    (webSource.info?.().more ? btn('sync', '', 'Find older sessions', 'search', 'menuItem') : '')
  popAt(anchor)
}
function mindView(anchor) {
  menu.className = 'nodeMenu'
  const item = (cmd, label, ic) => btn('mind', mindId, label, ic, 'menuItem', mindButton(cmd))
  menu.innerHTML =
    item('overview', 'Reset to overview', 'fit') +
    item('expand', 'Expand all', 'plus') +
    item('collapse', 'Collapse all stages', 'minus') +
    '<hr>' +
    btn('board', '', 'Saved layout', 'grid', 'menuItem')
  popAt(anchor)
}
function isMindFolded(node) {
  if (Object.hasOwn(mindPrefs, node.key)) return !!mindPrefs[node.key]
  if (node.kind === 'stage')
    return mindPrefs.mode === 'compact' || (mindPrefs.mode !== 'full' && !initialOpen.has(node.key))
  return false
}
function pointLabel(node) {
  if (node.kind === 'next') return node.hint || 'Plan next step'
  if (node.kind === 'gap')
    return (
      (node.expanded ? 'Hide ' : 'Show ') +
      count(node.children.length, node.parent.kind === 'goal' ? 'earlier stage' : 'earlier step')
    )
  return userLabel(node)
}
function projectRelations(i) {
  const fork = links.filter((l) => l.parent === i && l.child !== i)
  const taken = new Set(fork.map((l) => l.child))
  for (const entry of rec(i).createdThreads || []) {
    if (!taken.has(entry.child)) {
      taken.add(entry.child)
      fork.push({ ...entry, parent: i, created: true })
    }
  }
  return fork
}
function projectTree(r, relations) {
  const i = r.id
  const nodes = new Map()
  const add = (kind, key, parent, data = {}) => {
    const n = { kind, key, parent, i, children: [], ...data }
    nodes.set(key, n)
    if (parent) parent.children.push(n)
    return n
  }
  const root = add('goal', 'goal', null)
  const stages = r.stages.map((s) => {
    const branch = add('stage', stageId(s), root, { s })
    const steps = parts(s)
    // In a one-turn thread a generated step may simply repeat its parent.
    // Keep its evidence on the task card until a distinct substep appears.
    const redundant =
      r.count === 1 &&
      steps.length === 1 &&
      steps[0].eventStart == null &&
      steps[0].title === s.title &&
      !cfg.labels[stepKey(i, steps[0])]
    if (!redundant) steps.forEach((z) => add('step', childId(z), branch, { s, z }))
    return branch
  })
  const active = stages.at(-1)
  const latest = active?.children.at(-1) || active || root
  latest.latest = true
  const locate = (turn) => {
    const match = (x) => x && x.first <= turn && x.last >= turn
    const stage = stages.find((n) => match(n.s))
    return stage?.children.findLast((n) => match(n.z)) || stage || root
  }
  // Attach a fork to its precise turn. Unknown split points stay at the goal.
  for (const link of relations) {
    const parent = locate(link.after)
    add('branch', 'fork:' + link.child, parent, { link })
  }
  for (const note of plans(i)) add('plan', 'plan:' + note.id, locate(note.anchor), { plan: note })
  if (r.count && !latest.children.some((x) => x.plan?.kind === 'Next phase')) {
    add('next', 'next', latest, { hint: r.nextHint })
  }
  mindNodes = nodes
  initialOpen = new Set([active?.key])
  let room = Math.max(5, Math.min(13, Math.floor((window.innerHeight - 245) / 76)))
  room -= stages.length + Math.max(0, (active?.children.length || 1) - 1)
  for (const n of stages.slice(0, -1).reverse()) {
    const hasWork = n.children.some((x) => x.children.length || x.link || x.plan)
    if (hasWork || (n.children.length > 1 && room >= n.children.length - 1)) {
      initialOpen.add(n.key)
      room -= n.children.length - 1
    }
  }
  return { root, latest, active }
}

function metaLine(pic, text) {
  return '<span class="status">' + icon(pic, 14) + esc(text) + '</span>'
}
function pointInfo(node) {
  const { i, s, z, link, plan, kind } = node
  const r = rec(i)
  if (kind === 'goal')
    return ['neutral', metaLine('book', r.origin ? 'Original request' : 'Project overview')]
  if (kind === 'branch')
    return [
      'linked',
      metaLine(
        link.created ? 'forward' : 'branch',
        (link.created ? 'Created' : 'Fork') +
          (link.after ? ' at turn ' + link.after : '') +
          (link.count != null ? ' · ' + count(link.count) : ''),
      ),
    ]
  if (kind === 'plan')
    return [
      'planned',
      metaLine(
        plan.kind === 'Branch' ? 'branch' : 'forward',
        (plan.kind === 'Branch' ? 'Planned branch' : 'Next step') +
          (plan.anchor ? ' · Turn ' + plan.anchor : ''),
      ),
    ]
  if (kind === 'next')
    return ['planned', node.hint ? metaLine('forward', r.reply ? 'Next in reply' : 'Next in update') : '']
  if (kind === 'gap') return ['neutral', '']
  const state = stateFor(i, z || s)
  if (z) {
    if (node.latest && z.eventStart == null) {
      const label = state === 'Answered' ? 'Replied' : state
      const activity = z.updates ? count(z.updates, 'update') : recent(z.end || r.updated)
      return [tone(state), status(state, label + (activity ? ' · ' + activity : ''))]
    }
    return [tone(state), partStatus(i, z)]
  }
  if (state === 'Active' || state === 'Quiet' || state === 'Paused')
    return [tone(state), status(state, state + ' · ' + count(sizeOf(s)))]
  return [tone(state), summaryStatus(i, s)]
}
function visibleTwigs(node) {
  if (isMindFolded(node)) return []
  const items = node.children
  // Only collapse uninterrupted runs. A link or plan must keep its anchor.
  if (mindPrefs.mode === 'full') return items
  const isRoot = node.kind === 'goal'
  const cap = isRoot ? 8 : 6
  if ((!isRoot && node.kind !== 'stage') || items.length <= cap) return items
  let result = [],
    hidden = []
  function flush() {
    if (hidden.length <= 1) result.push(...hidden)
    else {
      const key = 'more:' + node.key + ':' + hidden[0].key
      const selected = hidden.some((x) => x.key === mindPick)
      const gap = {
        kind: 'gap',
        key,
        parent: node,
        children: hidden,
        i: mindId,
        expanded: !!mindPrefs[key] || selected,
      }
      mindNodes.set(key, gap)
      result.push(gap)
      if (gap.expanded) result.push(...hidden)
    }
    hidden = []
  }
  items.forEach((m, j) => {
    const important = isRoot ? m.kind !== 'stage' || !isMindFolded(m) : m.kind !== 'step' || m.children.length
    if (important || j === 0 || j >= items.length - (isRoot ? 4 : 3)) {
      flush()
      result.push(m)
    } else hidden.push(m)
  })
  flush()
  return result
}
function pointHtml(node) {
  const { i, key, kind, s, z } = node
  const gap = kind === 'gap'
  const kids = gap ? [] : visibleTwigs(node)
  const [color, meta] = pointInfo(node)
  const folded = !gap && isMindFolded(node)
  const compact = folded && kind !== 'stage' && kind !== 'goal'
  const add = kind === 'next' && !node.hint
  const name = pointLabel(node)
  const extra = gap ? 'extra' : folded ? 'unfold' : 'pick'
  const selected = (mindPick || mindGraph.latest.key) === key
  const actionLabel = compact ? 'Expand ' + name : name
  const title =
    actionLabel + (s ? ' · ' + range(z || s) : gap ? ' · ' + node.children.map(pointLabel).join(' · ') : '')
  const attributes =
    ' data-cmd="mind" data-id="' + esc(i) + '" ' + mindButton(extra, key) + ' title="' + esc(title) + '" '
  let content = ''
  if (compact || gap) {
    const what = z
      ? z.updates
        ? count(z.updates, 'update')
        : range(z)
      : kind === 'branch'
        ? node.link.created
          ? 'Thread'
          : 'Branch'
        : 'Plan'
    content =
      '<button class="compactPoint"' +
      attributes +
      'aria-label="' +
      esc(actionLabel) +
      '" aria-expanded="' +
      !!node.expanded +
      '">' +
      icon(node.expanded ? 'minus' : 'plus', 14) +
      esc(gap ? name : what) +
      '</button>'
  } else {
    const type =
      kind === 'branch' && node.link.status
        ? (node.link.status === 'Answered' ? 'Replied' : node.link.status) +
          ' · ' +
          recent(threads.get(node.link.child)?.updated)
        : kind === 'goal'
          ? 'Goal'
          : node.latest
            ? (rec(i).status === 'Active' ? 'Current task' : 'Latest task') + ' · ' + range(z || s)
            : ''
    content =
      '<button class="pointMain"' +
      attributes +
      (add ? '' : 'aria-pressed="' + selected + '"') +
      '>' +
      (type ? '<span class="pointType">' + esc(type) + '</span>' : '') +
      (add ? icon('plus') : '') +
      '<span class="pointName">' +
      esc(name) +
      '</span>' +
      meta +
      '</button>'
    if (kind !== 'next') {
      content +=
        '<span class="childOpts">' +
        tool('mind', i, 'Options for ' + name, 'more', mindButton('menu', key) + ' aria-haspopup="true"') +
        '</span>'
    }
    if (node.children.length) {
      const label = (folded ? 'Expand ' : 'Collapse ') + name
      const info =
        label + (folded ? ' · ' + count(node.children.length, kind === 'goal' ? 'item' : 'step') : '')
      content += btn(
        'mind',
        i,
        folded ? String(node.children.length) : '',
        folded ? '' : 'minus',
        'foldPoint',
        mindButton('fold', key) +
          ' title="' +
          esc(info) +
          '" aria-label="' +
          esc(label) +
          '" aria-expanded="' +
          !folded +
          '"',
      )
    }
  }
  return (
    '<div class="twig t-' +
    kind +
    '"><div class="mapPoint ' +
    color +
    (selected ? ' chosen' : '') +
    (compact || gap ? ' abbreviated' : '') +
    (add ? ' addNext' : '') +
    (node.latest ? ' lastPoint' : '') +
    '" data-point="' +
    esc(key) +
    '" data-tone="' +
    color +
    '">' +
    content +
    '</div>' +
    (kids.length ? '<div class="twigs">' + kids.map(pointHtml).join('') + '</div>' : '') +
    '</div>'
  )
}
function mindLines(root, b) {
  const small = singleColumn()
  let lines = ''
  for (const point of $$('.mapPoint', root)) {
    const parent = point.parentElement.parentElement.closest('.twig')
    if (!parent) continue
    const head = $(':scope > .mapPoint', parent)
    const a = box(head, b),
      d = box(point, b)
    const type = point.dataset.tone
    const edge = small
      ? 'M' + (a.x + 10) + ' ' + a.b + ' V' + (d.cy - 8) + ' q0 8 8 8 H' + d.x
      : curve(a.r, a.cy, d.x, d.cy)
    lines += lineSVG(edge, type, type === 'planned')
  }
  return lines
}
function sizeMind() {
  const tree = el('mindTree')
  if (!tree) return
  const h = viewport.clientHeight
  tree.classList.remove('dense')
  tree.classList.toggle('snug', h < 615)
  tree.style.setProperty('--room', Math.min(1420, viewport.clientWidth) + 'px')
  packStages(tree)
  if (!singleColumn() && mindPrefs.mode !== 'full' && $('.treeBody', tree).clientHeight + 36 > h) {
    tree.classList.add('dense')
    packStages(tree)
  }
  projectOverflow()
  scheduleLines()
}
// Let open steps occupy the blank column beside folded stages. Adjacent
// open groups share that space. The bounds come from the rendered labels.
function packStages(tree) {
  const stack = $('.t-goal > .twigs', tree)
  if (!stack) return
  const gap = parseFloat(getComputedStyle(stack).rowGap) || 0
  const mobileTree = singleColumn()
  const rows = [...stack.children].map((row) => {
    const kids = $(':scope > .twigs', row)
    const height = row.firstElementChild.getBoundingClientRect().height
    return {
      height,
      kids,
      excess: kids ? Math.max(0, kids.getBoundingClientRect().height - height) : 0,
      top: 0,
      bottom: 0,
    }
  })
  let open = null,
    available = 0
  for (const r of rows) {
    if (!r.kids) {
      available += r.height + gap
      continue
    }
    if (available && !mobileTree) {
      const left = open ? open.excess - open.top : 0
      r.top = Math.min(r.excess, Math.max(available / 2, available - left))
      if (open) open.bottom = Math.min(available - r.top, left)
    }
    available = 0
    open = r
  }
  if (open && !mobileTree) open.bottom = Math.min(open.excess - open.top, available)
  for (const r of rows)
    if (r.kids) {
      r.kids.style.marginTop = r.top ? -r.top + 'px' : ''
      r.kids.style.marginBottom = r.bottom ? -r.bottom + 'px' : ''
    }
}
function revealPoint(key, focus = false) {
  requestAnimationFrame(() => {
    const point = $$('[data-point]', viewport).find((n) => n.dataset.point === key)
    if (!point) return
    point.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (focus) $('button', point)?.focus({ preventScroll: true })
  })
}
function openPath(node, save = true) {
  if (!node) return
  for (let e = node; e; e = e.parent) {
    mindPrefs[e.key] = false
  }
  if (save) saveFolds()
}
function toggleMindNode(node) {
  const collapsed = !isMindFolded(node)
  mindPrefs[node.key] = collapsed
  saveFolds()
  if (collapsed || !mindPick) mindPick = node.key
  render(true)
  revealPoint(node.key, true)
}
function revealMindStage(id) {
  if (drawer.open) drawer.close()
  const s = rec(mindId).stages.find((t) => t.id === id)
  if (!s) return
  const node = mindNodes.get(stageId(s))
  if (!node) return
  mindPick = node.key
  openPath(node)
  render(true)
  revealPoint(node.key, true)
}
function revealMindPlan(note) {
  mindPick = 'plan:' + note.id
  openPath(mindNodes.get(mindPick))
  render(true)
  revealPoint(mindPick, true)
}
async function removeMindPlan(note) {
  const at = cfg.notes.findIndex((n) => n.id === note.id)
  if (at < 0) return notice('That plan was removed.')
  return save(
    (c) => c.notes.splice(at, 1),
    'Plan removed',
    () => save((c) => c.notes.splice(at, 0, note), 'Plan restored'),
  )
}

function clearMindSelection() {
  if (!mindGraph) return
  mindPick = ''
  render(true)
}
function mindDetails(node, r) {
  const { s, z, link, plan: note, kind, key } = node
  let title = pointLabel(node),
    meta = '',
    copy = '',
    primary = '',
    secondary = ''
  const i = r.id
  const action = (act, label, pic = '') => btn('mind', i, label, pic, 'flat', mindButton(act, key))
  const detail = action('turns', 'Open turns', 'book')
  const update = (n, label = 'View progress') =>
    btn('progress', i, label, 'list', 'flat', 'data-n="' + n + '" aria-haspopup="dialog"')
  if (kind === 'goal') {
    meta = r.origin ? 'Original request' : 'Project overview'
    copy = r.origin?.text || defaultGoal(i)
    primary = r.origin
      ? btn('showTurn', i, 'Open turn ' + r.origin.turn, 'book', 'flat', 'data-n="' + r.origin.turn + '"')
      : detail
    secondary = btn('summary', i, 'Summary', 'digest', 'flat')
  } else if (kind === 'branch') {
    meta = link.created ? 'New thread' : 'Branch'
    copy =
      (link.created ? 'Created' : 'Forked') +
      ' from ' +
      nameOf(i) +
      (link.after ? ' at turn ' + link.after : '') +
      '.'
    primary = action('follow', 'Open map', 'forward')
  } else if (kind === 'plan') {
    meta = 'Planned · ' + (note.anchor ? 'Turn ' + note.anchor : note.kind)
    copy = note.prompt || 'Saved in this tab. Copy the plan into Codex to start it.'
    primary = btn('plans', i, 'Open plan', 'list', 'flat')
  } else if (kind === 'next') {
    meta = 'Suggested next step'
    copy =
      (r.portable
        ? 'From the thread summary. '
        : r.reply
          ? 'From the latest reply. '
          : 'From the latest update. ') + 'Save a plan to keep it on this map.'
    primary = action('add', 'Make a plan', 'plus')
  } else if (node.latest) {
    copy = r.pulse || r.reply || z?.excerpt || s?.summary || ''
    meta =
      (r.portable && s?.source === 'Terra Medium' && !s.earlier
        ? 'Terra Medium · Stage summary'
        : r.reply
          ? 'Latest reply'
          : r.pulse
            ? 'Latest update'
            : r.status) +
      (r.pulseTime || r.replyTime || r.updated ? ' · ' + recent(r.pulseTime || r.replyTime || r.updated) : '')
    primary = update(r.count)
    secondary = detail
  } else {
    const item = z || s
    meta =
      range(item) +
      (z?.excerpt && z?.excerptType
        ? ' · ' + z.excerptType.toLowerCase() + (z.last > z.first ? ' at turn ' + z.last : '')
        : '')
    copy = z ? z.excerpt || z.summary || '' : s.summary || ''
    primary = item.first === item.last ? update(item.first) : detail
    secondary = item.first === item.last ? detail : action('add', 'Plan from here', 'plus')
  }
  dock.hidden = false
  paint(
    dock,
    '<div class="mindDetails"><div class="detailCopy"><div class="detailHeading"><span class="detailLabel ' +
      (node.latest ? tone(r.status) : 'neutral') +
      '">' +
      esc(meta) +
      '</span><strong class="ellipsis" title="' +
      esc(title) +
      '">' +
      esc(title) +
      '</strong></div>' +
      (copy ? '<p title="' + esc(copy) + '">' + esc(copy) + '</p>' : '') +
      '</div><div class="detailActions">' +
      primary +
      secondary +
      (kind === 'next'
        ? ''
        : tool(
            'mind',
            i,
            'Selected item options',
            'more',
            mindButton('menu', key) + ' aria-haspopup="true"',
          )) +
      '</div></div>',
  )
}
function mindMap() {
  const r = rec(mindId),
    relations = projectRelations(mindId)
  const focus = document.activeElement
  const restore =
    focus && el('workspace').contains(focus)
      ? [...['cmd', 'action', 'key', 'id', 'n'].map((k) => focus.dataset[k])]
      : null
  mindHeader(r, relations)
  const tree = el('mindTree')
  if (!mindId || !r.stages.length) {
    mindGraph = null
    dock.hidden = true
    paint(dock, '')
    const waiting = mindId && loadedProject !== mindId
    viewport.innerHTML = waiting
      ? '<div class="empty" role="status">Reading project…</div>'
      : empty(
          mindId ? 'No turns available' : 'Choose a project',
          mindId
            ? 'No recorded steps are available on this session list.'
            : 'Open any local Codex thread to see its path.',
          btn('mind', '', 'All projects', 'search', 'btn', mindButton('projects')),
        )
    return
  }
  const previous = mindNodes.get(mindPick)
  mindGraph = projectTree(r, relations)
  if (mindPick && !mindNodes.has(mindPick)) {
    const old = previous?.z || previous?.s
    const match = old && r.stages.find((s) => s.first <= old.first && old.first <= s.last)
    mindPick = match ? stageId(match) : ''
  }
  if (pendingPick?.i === mindId) {
    const chosen = mindNodes.get('step:' + pendingPick.step) || mindNodes.get('stage:' + pendingPick.stage)
    if (chosen) {
      mindPick = chosen.key
      openPath(chosen)
      revealPoint(mindPick)
    }
    pendingPick = null
  }
  const chosen = mindNodes.get(mindPick) || mindGraph.latest
  mindDetails(chosen, r)
  if (!tree || tree.dataset.id !== mindId) {
    viewport.innerHTML =
      '<div id="mindTree" role="group" aria-label="Project mind map" data-id="' +
      esc(mindId) +
      '"><svg class="wires" aria-hidden="true"></svg><div class="treeBody"></div></div>'
    requestAnimationFrame(() => {
      if (el('mindTree') && !mindPick && !singleColumn()) revealPoint(mindGraph.latest.key)
    })
  }
  paint($('.treeBody', viewport), pointHtml(mindGraph.root))
  sizeMind()
  if (restore && !focus.isConnected) {
    const target = $$('button', el('workspace')).find((b) =>
      ['cmd', 'action', 'key', 'id', 'n'].every((k, j) => b.dataset[k] === restore[j]),
    )
    target?.focus({ preventScroll: true })
  }
}
function mindAction(b) {
  const { action, key } = b.dataset
  const node = mindNodes.get(key),
    i = mindId
  switch (action) {
    case 'projects':
      return search('project')
    case 'earlierProjects':
    case 'moreProjects': {
      const strip = el('projectTabs')
      strip.scrollLeft += (action === 'moreProjects' ? 1 : -1) * Math.max(130, strip.clientWidth - 80)
      projectOverflow()
      return
    }
    case 'branches':
      return branchIndex(b)
    case 'view':
      return mindView(b)
    case 'expand':
    case 'collapse':
    case 'overview':
      mindPrefs = { mode: action === 'expand' ? 'full' : action === 'collapse' ? 'compact' : 'overview' }
      saveFolds()
      mindPick = ''
      render(true)
      if (action === 'overview' && !singleColumn()) revealPoint(mindGraph.latest.key)
      else viewport.scrollTo(0, 0)
      return
    case 'latest':
      mindPick = ''
      openPath(mindGraph.latest)
      render(true)
      return revealPoint(mindGraph.latest.key, true)
  }
  if (!node) return notice('The map changed. Choose the step again.')
  const { s, z, kind, link } = node
  switch (action) {
    case 'extra':
      if (node.expanded && node.children.some((x) => x.key === mindPick)) mindPick = node.parent.key
      mindPrefs[key] = !node.expanded
      saveFolds()
      render(true)
      return revealPoint(key, true)
    case 'fold':
    case 'unfold':
      return toggleMindNode(node)
    case 'menu':
      return nodePopup(b, node)
    case 'follow':
      return chooseProject(link.child)
    case 'add':
      return plan(i, (z || s)?.last, node.hint)
    case 'turns':
      return openFocus(i, s?.id, z ? parts(s).indexOf(z) : -1)
    case 'pick':
      if (kind === 'next' && !node.hint) return plan(i, rec(i).count)
      if (kind === 'branch') return chooseProject(link.child)
      if (kind === 'plan') return showPlans(i, node.plan.id)
      mindPick = node.latest ? '' : key
      if (isMindFolded(node) && node.children.length) openPath(node)
      render(true)
      revealPoint(node.key)
      if (kind === 'stage' || kind === 'step') return progressPanel(i, (z || s).last)
      return
  }
}

function editedNode(element) {
  const point = element.closest('[data-point]')
  if (point) {
    const node = mindNodes.get(point.dataset.point)
    return node && !['next', 'gap'].includes(node.kind) ? node : null
  }
  const menu = element.closest('.slot,.childStep')?.querySelector('[data-cmd=childMenu]')
  if (!menu || page !== 'home') return null
  const { id: i, stage, step } = menu.dataset
  const s = rec(i).stages.find((e) => e.id === stage)
  const z = step && s ? parts(s).find((e) => e.id === step) : null
  return s ? { i, s, z, home: true, kind: z ? 'step' : 'stage' } : null
}
document.addEventListener('contextmenu', (event) => {
  if (focusId || editor.open || finder.open || drawer.open) return
  const n = editedNode(event.target)
  if (!n) return
  event.preventDefault()
  if (menu.matches(':popover-open')) menu.hidePopover()
  const slot = event.target.closest('.mapPoint,.slot,.childStep')
  nodePopup(slot.querySelector('.childOpts button') || slot, n)
})
function nodeShortcut(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false
  const target = event.target
  const key = event.key
  if (key === 'F2') {
    const node = editedNode(target)
    if (!node) return false
    event.preventDefault()
    activeNode = node
    runNodeCommand('rename')
    return true
  }
  if (page !== 'custom' || !key.startsWith('Arrow')) return false
  const tab = target.closest('.projectTab')
  if (tab) {
    const sibling =
      key === 'ArrowRight' ? tab.nextElementSibling : key === 'ArrowLeft' ? tab.previousElementSibling : null
    if (!sibling) return false
    event.preventDefault()
    sibling.focus()
    return true
  }
  const point = target.closest('[data-point]')
  if (!point) return false
  const node = mindNodes.get(point.dataset.point)
  if (!node) return false
  const twig = point.parentElement
  event.preventDefault()
  if (key === 'ArrowLeft') {
    if (node.kind !== 'gap' && node.children.length && !isMindFolded(node)) toggleMindNode(node)
    else if (node.parent) revealPoint(node.parent.key, true)
    return true
  }
  if (key === 'ArrowRight') {
    if (node.kind === 'gap') {
      if (!node.expanded) mindAction($('button', point))
      else revealPoint(node.children[0].key, true)
    } else if (isMindFolded(node)) toggleMindNode(node)
    else if (node.children.length) revealPoint(node.children[0].key, true)
    return true
  }
  const sibling = key === 'ArrowUp' ? twig.previousElementSibling : twig.nextElementSibling
  if (sibling) revealPoint(sibling.firstElementChild.dataset.point, true)
  return true
}
