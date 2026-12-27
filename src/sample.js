// Fictional conversations, independent of any Codex account.
const sampleStore = {
  data: new Map(),
  getItem(k) {
    return this.data.get(k) ?? null
  },
  setItem(k, v) {
    this.data.set(k, v)
  },
  removeItem(k) {
    this.data.delete(k)
  },
}
const demoAPI = (long = false) => {
  const projects = [],
    logs = {}
  const build = (id, name, goal, active, hour, minute, nextHint, groups) => {
    const turns = (logs[id] = [])
    const count = groups.reduce((n, [, steps]) => n + steps.length, 0)
    const updated = new Date().setHours(hour, minute, 0, 0) / 1000
    const stages = groups.map(([title, items, caption]) => {
      const singles = items.map(([label, text, ...notes]) => {
        const n = turns.length + 1,
          key = id + '-' + n
        const end = updated - (count - n) * 480,
          start = end - 180
        const live = active && n === count
        const state = live ? 'Open turn' : 'Answered'
        if (live) notes.push(text)
        const activity = notes.map((text, i) => ({ text, time: end - 30 * (notes.length - i - 1) }))
        const updates = notes.length
        turns.push({
          id: key,
          number: n,
          title: label,
          questions: [n === 1 ? goal + '. ' + label + '.' : label + '.'],
          answer: live ? '' : text,
          start,
          end,
          state,
          updates,
          actions: 0,
          opened: [],
          activity,
          moments: [],
        })
        return {
          id: key,
          title: label,
          first: n,
          last: n,
          excerpt: text,
          excerptType: live ? 'Update' : 'Reply',
          start,
          end,
          state,
          updates,
          interruptions: 0,
        }
      })
      const steps = []
      for (const step of singles) {
        const prev = steps.at(-1)
        if (prev?.title !== step.title) steps.push(step)
        else Object.assign(prev, {
          last: step.last, end: step.end, state: step.state, excerpt: step.excerpt,
          excerptType: step.excerptType, updates: prev.updates + step.updates,
        })
      }
      const final = steps.at(-1)
      return {
        id: steps[0].id,
        title,
        summary: caption || final.excerpt,
        demoCaption: caption,
        steps,
        first: steps[0].first,
        last: final.last,
        updates: steps.reduce((n, s) => n + s.updates, 0),
        interruptions: 0,
        state: final.state,
        start: steps[0].start,
        end: final.end,
      }
    })
    const latest = turns.at(-1)
    projects.push({
      id,
      name,
      real: name,
      project: '',
      archived: false,
      goal,
      count,
      updated,
      stages,
      status: active ? 'Active' : 'Answered',
      origin: { turn: 1, text: turns[0].questions[0] },
      createdThreads: [],
      current: latest.title,
      nextHint,
      pulse: latest.activity.at(-1)?.text || '',
      pulseTime: updated,
      reply: latest.answer,
      replyTime: latest.answer ? updated : null,
      recentUpdates: latest.updates,
      lastActivity: latest.updates + ' updates',
      revision: [count, 1],
      summaryState: { covered: count, dirty: false, source: 'local' },
    })
  }
  if (long) buildAtlas(build)
  else {
    build('trail', 'Trail guide', 'Build an offline trail guide', true, 14, 32, 'Repeat on a second phone', [
      [
        'Choose trails for every skill level',
        [
          ['Choose three trails', 'Pine Ridge, Fern Loop and Lake Pass each have a different trail length.'],
          ['Verify trailheads and climbs', 'Each route has a trailhead, a path and an elevation profile.'],
        ],
        'The three routes cover an easy lakeside walk, a wooded loop and a steep ridge climb.',
      ],
      [
        'Make trails easy to follow',
        [
          [
            'Draw trail paths',
            'The map shows paths and start points for all three trails.',
            'I found a gap in the last segment of Fern Loop.',
          ],
          ['Add elevation profiles', 'Each trail now has a matching elevation chart.'],
          [
            'Design trail markers',
            'I made distinct markers for each trail. The night palette has its own branch.',
          ],
        ],
        'Each trail now has a route line, an elevation chart and a distinct marker. Night colors are being tested separately.',
      ],
      [
        'Navigate without signal',
        [
          [
            'Cache map tiles',
            'All three routes fit into a single 8 MB download.',
            'I counted the tiles needed at each zoom level.',
          ],
          [
            'Simulate signal loss',
            'The last selected trail stays open in airplane mode.',
            'I disabled network access during a route change.',
          ],
          [
            'Find trails in airplane mode',
            'All three trails appear in offline search. Next I’ll test on a second device.',
            'I switched off the network and restarted the guide.',
            'The index loaded from disk.',
            'A partial search for “Fern” found Fern Loop.',
          ],
        ],
        'All three trails fit in an 8 MB download and can be found without a signal. A second phone still needs testing.',
      ],
    ])
    build(
      'night',
      'Night mode',
      'Make trail markers readable at night',
      false,
      14,
      18,
      'Try the palette outdoors',
      [
        [
          'Keep labels readable at night',
          [
            ['Pick two themes', 'Selected ink and charcoal backgrounds.'],
            ['Check contrast', 'Both themes keep the route names readable.'],
          ],
        ],
        [
          'Distinguish stops in the dark',
          [
            ['Add outlines', 'Every marker has a light outline on dark tiles.'],
            ['Vary shapes', 'Trailheads use triangles and rest stops use circles.'],
          ],
        ],
        [
          'Confirm both themes pass',
          [['Preview the map', 'Both themes passed the contrast check. Next, try the palette outdoors.']],
        ],
      ],
    )
    build(
      'train',
      'Transit clock',
      'Show the next train at a glance',
      true,
      14,
      29,
      'Test midnight departures',
      [
        [
          'Match stations across lines',
          [
            ['Import routes', 'Imported local timetables for two lines.'],
            ['Match stations', 'Both routes now use the same station names.'],
          ],
        ],
        [
          'Design the clock',
          [
            ['Sketch the board', 'The display fits the next two trains.'],
            ['Add a countdown', 'The next departure shows minutes remaining.'],
          ],
        ],
        ['Show revised arrival times', [['Mark late arrivals', 'Delayed trains have a new arrival time.']]],
        [
          'Avoid showing missed trains',
          [
            ['Test cancellations', 'Canceled trains drop out of the countdown.'],
            [
              'Test the last train',
              'The last train stays on screen until departure. Next I’ll test midnight departures.',
              'I loaded the final timetable for Friday.',
              'I moved the clock forward one minute.',
            ],
          ],
        ],
      ],
    )
    build('recipe', 'Recipe box', 'Make a searchable recipe box', false, 13, 45, 'Print a recipe card', [
      [
        'Standardize serving sizes',
        [
          ['Choose recipes', 'I selected six sample recipes.'],
          ['Set portion sizes', 'Each recipe starts at two servings.'],
        ],
      ],
      ['Tag ingredients', [['Add ingredient tags', 'Recipes have searchable ingredient tags.']]],
      [
        'Combine ingredient filters',
        [
          ['Combine tags', 'The filter now matches multiple ingredients.'],
          ['Add a reset button', 'Reset restores all six cards.'],
        ],
      ],
      [
        'Find recipes by ingredient',
        [
          [
            'Try two ingredients',
            'Searching for lemon and mint returns the correct two recipes. Next, print a recipe card.',
          ],
        ],
      ],
    ])
  }
  const [parent, child, after] = long ? ['atlas', 'print', 69] : ['trail', 'night', 5]
  const branch = projects.find(p => p.id === child)
  const pinSync = { state: 'local', mapOnly: [], message: 'Sample pins only. Reload to reset the demo.' }
  let prefs = {
    version: 1,
    pins: projects.map((x) => x.id),
    names: {},
    layout: {},
    labels: {},
    groups: [],
    notes: [],
  }
  const grouped = (p) => {
    const groups = prefs.groups.filter((g) => g.thread === p.id)
    if (!groups.length) return p
    const stages = []
    for (const s of p.stages) {
      for (const step of s.steps) {
        const g = groups.find((g) => g.first <= step.first && g.last >= step.last)
        const source = g?.id || s.id
        let last = stages.at(-1)
        if (last?.sourceId !== source) {
          last = {
            ...s,
            id: g ? 'g' + g.id : step.id,
            sourceId: source,
            first: step.first,
            title: g?.name || s.title,
            start: step.start,
            steps: [],
            updates: 0,
          }
          stages.push(last)
        }
        last.steps.push(step)
        Object.assign(last, {
          last: step.last,
          end: step.end,
          state: step.state,
          summary: step.excerpt,
          updates: last.updates + step.updates,
        })
      }
    }
    return { ...p, stages }
  }
  return async (route, payload) => {
    const [key, query] = route.split('?'),
      args = new URLSearchParams(query)
    const id = args.get('id'),
      row = projects.find((x) => x.id === id)
    switch (key) {
      case 'catalog':
        return structuredClone({ threads: projects, prefs, pinSync })
      case 'state':
        return structuredClone({
          build: 2,
          version: prefs.version,
          shown: projects.filter((p) => args.getAll('id').includes(p.id)).map(grouped),
          recent: projects,
          pinSync,
          links: [{ parent, child, after, count: branch.count, status: branch.status }],
          branchesReady: true,
          summaries: { enabled: false },
        })
      case 'settings':
        validateGroups(payload.groups)
        prefs = structuredClone({ ...payload, version: prefs.version + 1 })
        return structuredClone(prefs)
      case 'turns':
        return structuredClone({ turns: logs[id].slice(+args.get('first') - 1, +args.get('last')), row })
      case 'find': {
        const q = args.get('q').toLowerCase()
        return {
          hits: logs[id].flatMap((t) => {
            const text = [t.title, t.answer, ...t.activity.map((x) => x.text)].find((x) =>
              x.toLowerCase().includes(q),
            )
            return text || t.number === Number(q.replace('#', ''))
              ? [{ number: t.number, section: t.title, text: text || t.title }]
              : []
          }),
        }
      }
      default:
        throw Error('This action is unavailable in the offline demo.')
    }
  }
}

function cyclingRoutes() {
  return [
    'Harbor loop',
    'West cliffs',
    'Maple path',
    'Lakeside',
    'Stone ridge',
    'Old mill',
    'Market lane',
    'Silver lake',
    'Fern valley',
    'Greenway',
    'North quay',
    'Sunrise hill',
    'Pine pass',
    'Lake trail',
    'River bend',
    'Hilltop',
    'Upper dam',
    'Birch wood',
    'South beach',
    'Quarry road',
    'East pier',
    'Canal towpath',
    'Cedar bridge',
  ]
}

function printSteps() {
  return [
    ['Design a print edition', 'The print edition will fold into three panels.'],
    ['Sketch the front cover', 'The cover shows the route number and elevation.'],
    ['Plan the route index', 'The index groups routes by distance.'],
    ['Add the route key', 'The key distinguishes paved and gravel paths.'],
    ['Add page numbers', 'Page numbers sit in the outside corners.'],
    ['Build a distance scale', 'The scale now prints in kilometres.'],
    ['Add elevation labels', 'Each high point has a label.'],
    ['Check line weights', 'All paths remain distinct in grayscale.'],
    ['Test page margins', 'The narrowest margin is 8 mm.'],
    ['Check the folded proof'],
  ]
}

// Each pass covers the same 23 routes. A branch starts after the third pass.
function buildAtlas(build) {
  const routes = cyclingRoutes()
  function pass(title, steps, detail, summary) {
    return [title, routes.map((route, i) => {
      const label = steps[Math.floor(i * steps.length / routes.length)]
      const text = route + ' ' + detail
      return [label, text, 'Opened the route card for ' + route + '.']
    }), summary]
  }
  const stages = [
    pass('Choose safe cycling routes',
      ['Find quiet roads', 'Check crossings', 'Avoid steep descents'],
      'has a signed bike path and a protected crossing.',
      'Selected 23 routes with quiet roads, protected crossings and manageable slopes.'),
    pass('Help riders compare routes',
      ['Measure distance', 'Calculate climbs', 'Grade difficulty'],
      'now shows distance, total climb and a difficulty rating.',
      'Riders can compare distance, climbing and difficulty before choosing a route.'),
    pass('Make junctions easy to spot',
      ['Mark turns', 'Label landmarks', 'Clarify forks'],
      'now has a direction arrow at each junction.',
      'Arrows and landmark labels guide riders through junctions. The print edition branched here.'),
    pass('Keep directions available offline',
      ['Save route tiles', 'Cache directions', 'Test without signal'],
      'opens with its turn list after a restart in airplane mode.',
      'All 23 routes and their directions now open without a connection.'),
    pass('Guide riders back on route',
      ['Detect missed turns', 'Find a safe rejoin point', 'Test detours'],
      'returns riders to the nearest signed junction.',
      'Recovery directions passed on 22 routes. Cedar Bridge is the last crossing to test.'),
  ]
  stages[4][1][22] = [
    'Test detours', 'Checking the return path on Cedar Bridge with the network off.',
    'Simulated a missed turn at the bridge.', 'Found a crossing with a protected bike lane.',
  ]
  build('atlas', 'Cycling atlas', 'Navigate 23 bike routes offline', true, 15, 12,
    'Repeat the ride on a second phone', stages)
  const proof = printSteps()
  proof[9] = ['Check the folded proof', 'The route key stays visible when folded.']
  build('print', 'Print edition', 'Fit the atlas on a folding map', false, 12, 30,
    'Print a full-size proof', [
      ['Plan a pocket guide', proof.slice(0, 3), 'The guide folds into three panels with an index by distance.'],
      ['Keep the scale readable', proof.slice(3, 7), 'Each panel has a route key, a scale and elevation labels.'],
      ['Protect labels at the folds', proof.slice(7), 'A test fold left all labels and route numbers visible.'],
    ])
}
