// Lightweight UI smoke test. Uses synthetic files in an isolated browser context.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('path')
const root = path.resolve(__dirname, '..')
const ts = () => new Date().toISOString()
const event = (type, body = {}, ordinal = 0, kind = 'event_msg') =>
  JSON.stringify({ timestamp: ts(), ordinal, type: kind, payload: type ? { type, ...body } : body }) + '\n'
const meta = (id, extra = {}) => event('', { id, ...extra }, 0, 'session_meta')
const turn = (i, text, reply) =>
  event('task_started', { turn_id: 'a' + i }, i * 100) +
  event('user_message', { message: text }) +
  (reply ? event('task_complete', { last_agent_message: reply, turn_id: 'a' + i }, i * 100 + 50) : '')
const progress = (message) => event('agent_message', { phase: 'commentary', message })
const main =
  meta('sample-parent') +
  turn(1, 'Explore train routes', 'I found three routes.') +
  turn(2, 'Build the clock', 'The clock displays times.') +
  turn(3, 'Check the delay alert') +
  event(
    'message',
    { role: 'assistant', channel: 'analysis', content: [{ type: 'output_text', text: 'internal-only' }] },
    0,
    'response_item',
  ) +
  event('function_call_output', { output: 'tool-only' }, 0, 'response_item') +
  event(
    'message',
    { role: 'developer', content: [{ type: 'text', text: 'developer-only' }] },
    0,
    'response_item',
  ) +
  progress('The first alert appeared on schedule.') +
  progress('Checking the last train. Next I’ll test cancellations.')
const fork =
  meta('sample-child', { forked_from_id: 'sample-parent', forked_from_ordinal_exclusive: 300 }) +
  turn(4, 'Make a night clock', 'Ready.')
const fixture = (name, text) => ({ name, mimeType: 'application/json', buffer: Buffer.from(text) })
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  })
  try {
    const page = await b.newPage({ viewport: { width: 1280, height: 810 } })
    const issues = []
    const webURL = 'https://task-map.test/'
    await page.route(webURL, (route) =>
      route.fulfill({ path: path.resolve(root, 'dist/index.html'), contentType: 'text/html' }),
    )
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text().slice(0, 120))
    })
    page.on('request', (r) => {
      if (r.url() !== webURL && !/^(file:|data:|blob:)/.test(r.url())) issues.push('Network request')
    })
    page.setDefaultTimeout(4200)
    const click = (s) => page.locator(s).first().click(),
      view = (s) =>
        page.getByText(s, { exact: false }).filter({ visible: true }).first().waitFor({ state: 'visible' })
    const shot = async (n) => {
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, n + '.png') })
    }
    await page.goto(webURL)
    await shot('start')
    // Never touch the system clipboard in tests.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text) => {
            window.copied = text
          },
        },
      })
    })
    await click('#connect')
    await shot('ask-live')
    assert.equal(await page.locator('#mapFile, #logFiles, #logFolder, [data-setup]').count(), 0)
    const shown = await page.locator('#copyContent').textContent()
    const download = page.waitForEvent('download')
    await click('#copySetup')
    await view('Prompt copied')
    await shot('live-copied')
    assert.equal(await page.evaluate(() => window.copied), shown)
    const d = await download
    const fn = d.suggestedFilename()
    assert.match(fn, /^TaskMap-[a-f0-9]{12}\.py$/)
    const read = require('fs').readFileSync
    const code = read(await d.path())
    const plain = read(path.join(root, 'task_map_export.py'), 'utf8').replace(
      /# BEGIN SUMMARY IMPORT[\s\S]*?# END SUMMARY IMPORT/,
      () => read(path.join(root, 'task_map_terra.py'), 'utf8').trimEnd(),
    )
    assert.match(shown, /Terra with medium effort/)
    assert.match(shown, /allowance/)
    assert.match(code.toString(), /gpt-6.1-terra/)
    assert.equal(
      code.toString().replace(/BUNDLED_UI = "[A-Za-z0-9+/=]+"/, 'BUNDLED_UI = "__BUNDLED_UI__"'),
      plain,
    )
    assert.equal(await page.locator('#choose, #rememberMap, input[type=file]').count(), 0)
    assert(shown.includes(require('crypto').createHash('sha256').update(code).digest('hex')))
    assert(
      shown.includes(fn) &&
        shown.includes('--setup') &&
        shown.includes('--status') &&
        shown.includes('--stop'),
    )
    assert(shown.includes('/releases/download/v0.2.0/TaskMap.py'))
    assert(shown.includes('no daily request or token cap'))
    await click('#repair > summary')
    await click('#copyRepair')
    const repair = await page.evaluate(() => window.copied)
    assert(repair.includes(shown) && repair.includes('--forced-login-method'))
    await click('#repair > summary')
    const retry = page.waitForEvent('download')
    await click('#copySetup')
    assert.deepEqual(read(await (await retry).path()), code)
    assert.doesNotMatch(shown, /Downloads|snapshot|connect live map|drag the/i)
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('Clipboard denied'))
    })
    await click('#copySetup')
    await view('to copy')
    assert.equal(
      await page.evaluate(() => getSelection().toString()),
      await page.locator('#copyContent').textContent(),
    )
    await page.keyboard.press('Escape')
    console.log('Single live setup prompt, downloaded helper identity and copy fallback passed.')
    await click('#atlasDemo')
    await view('115 turns')
    await view('Fork at turn 69 · 10 turns')
    await page.locator('.pointMain').filter({ hasText: 'Print edition' }).click()
    await view('Check the folded proof')
    await page.goto(webURL)
    await click('#how')
    await click('#forkDemo')
    await view('69 turns')
    await view('Fork at turn 69 · 10 turns')
    await view('Quiet')
    await shot('fork')
    await page.locator('.pointMain').filter({ hasText: 'Design a print edition' }).click()
    await view('Turn 69')
    await view('Check the folded proof')
    await shot('branch')
    await click('[data-page=home]')
    await view('Fork at #69')
    await shot('branch-home')
    await click('[data-page=custom]')
    await click('#projectTabs [data-id=p1]')
    await click('.viewToggle')
    await click('#menu [data-action=collapse]')
    await click('.branchIndex')
    await view('Turn 69 · 10 turns · Quiet')
    await click('.forkList [data-id=p2]')
    await view('Check the folded proof')
    await page.goto(webURL)
    // The parent continues after the split. A replayed prefix is counted only once.
    const segments = Array.from({ length: 69 }, (_, i) => turn(i + 1, 'Explore segment ' + (i + 1), 'Ready.'))
    const history = segments.join('')
    const early = meta('long') + segments.slice(0, 8).join('')
    const parent = meta('long') + segments.slice(8).join('') + turn(70, 'Add a new segment', 'Added.')
    const own = Array.from({ length: 10 }, (_, i) =>
      turn(i + 101, 'Design print panel ' + (i + 1), i === 9 ? '' : 'Ready.'),
    ).join('')
    const copy = meta('copy', { forked_from_id: 'long', forked_from_ordinal_exclusive: 7000 }) + history + own
    const alt = meta('alt', { forked_from_id: 'long' }) + turn(1, 'Build an unrelated view', 'Ready.')
    const independent = meta('no-fork') + history
    const check = await page.evaluate(
      async (list) => {
        const files = list.map((content, i) => new File([content], i + '.jsonl'))
        const source = browserSource({ files, progress: () => {} })
        await source.open()
        await source.api('settings', { groups: [], pins: ['p1'] })
        const a = await source.api('state?id=p1&project=p1')
        const b = await source.api('state?id=p2&project=p2')
        const c = await source.api('turns?id=p2&first=1&last=10')
        source.close()
        return [
          a.shown[0].count,
          a.links.map((x) => [x.after, x.count]),
          b.shown[0].name,
          c.turns.at(-1).number,
        ]
      },
      [parent, copy, alt, independent, early],
    )
    assert.deepEqual(check, [
      70,
      [
        [69, 10],
        [null, 1],
      ],
      'Design print panel 1',
      10,
    ])
    console.log('69 + 10, shared prefix, unpinned child, parent continuation and independent control passed.')
    const safe = await page.evaluate(
      async ({ main, fork }) => {
        const source = browserSource({
          files: [new File([main], 'm.jsonl'), new File([fork], 'f.jsonl')],
          progress: () => {},
        })
        await source.open()
        const data = await source.api('turns?id=p1&first=1&last=3')
        source.close()
        return JSON.stringify(data)
      },
      { main, fork },
    )
    assert(!/internal-only|tool-only|developer-only/.test(safe))
    await page.goto(webURL)
    await page.goto(webURL + '#demo')
    await view('Demo')
    await page.locator('[data-cmd=select]').filter({ hasText: 'Navigate without signal' }).click()
    await page.locator('#drawer[open] #progressBody').waitFor()
    await page.locator('#drawer .stageSteps button').filter({ hasText: 'Cache map tiles' }).click()
    await page.locator('#drawer .turnNav strong').getByText('Turn 6').waitFor()
    await page.keyboard.press('Escape')
    await click('[data-page=custom]')
    await page.locator('.pointMain').filter({ hasText: 'Design trail markers' }).click()
    await page.locator('#drawer[open] #progressBody[data-n="5"]').waitFor()
    await shot('sidebar')
    await page.keyboard.press('Escape')
    await click('#leave')
    await click('#disconnect')
    await page.waitForSelector('#connect')
    await page.goto(webURL + '#connect')
    await page.waitForSelector('#picker[open]')
    await page.setViewportSize({ width: 375, height: 680 })
    await shot('ask-mobile')
    assert(await page.locator('#picker').evaluate((e) => e.scrollWidth <= e.clientWidth))
    assert.deepEqual(issues, [])
    console.log('Demo isolation, setup link and mobile sizing passed.')
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
