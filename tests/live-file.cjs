// Exercise the exact downloaded code on synthetic data in an isolated profile.
const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict'),
  { pathToFileURL } = require('node:url'),
  { execFileSync } = require('node:child_process')
;(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'Task Map test '))
  const env = {
    ...process.env,
    TASK_MAP_DISABLE_AUTO: '1',
    HOME: base,
    CODEX_HOME: path.join(base, 'settings'),
  }
  const py = (...args) =>
    execFileSync(process.env.PYTHON || 'python3', ['-I', '-B', ...args], {
      env,
      encoding: 'utf8',
      timeout: 50000,
    })
  const helper = path.join(base, 'custom location.py')
  const site = fs.readFileSync(path.join(__dirname, '../dist/index.html'), 'utf8')
  const code = site.split('id="mapExporter">')[1].split('</script>')[0]
  fs.writeFileSync(helper, code)
  const fixture =
    'import sys;sys.path.insert(0,sys.argv[1]);import exporter as f;from pathlib import Path;root=Path.home();'
  const branch = py('-c', fixture + 'print(f.setup(root)[1])', __dirname).trim()
  const b = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  })
  let driver = helper
  const run = (op) => py(driver, op, '--no-open')
  try {
    // Capture the macOS handoff without taking focus or modifying a user's Chrome session.
    const launch = py(
      '-c',
      `import runpy,sys,subprocess
from unittest.mock import patch
ns=runpy.run_path(sys.argv[1])
sys.argv=[sys.argv[1],'--setup']
with patch.object(sys,'platform','darwin'), patch.object(subprocess,'run') as open_chrome:
    open_chrome.return_value.returncode=0
    ns['main']()
    cmd=open_chrome.call_args[0][0]
    assert cmd[:-1]==['/usr/bin/open','-g','-a','Google Chrome']
    print(cmd[-1])`,
      helper,
    )
    assert.match(launch, /Verified live updates/)
    const root = path.join(
      base,
      '.task-map',
      fs.readdirSync(path.join(base, '.task-map')).find((s) => /^[a-f0-9]{20}$/.test(s)),
    )
    const status = () => JSON.parse(fs.readFileSync(path.join(root, 'status.json')))
    const first = status()
    assert.equal(launch.trim().split('\n').at(-1), first.output)
    driver = first.helper
    fs.unlinkSync(helper)
    assert.equal(fs.readFileSync(driver, 'utf8'), code)
    assert.equal(fs.statSync(root).mode & 0o077, 0)
    assert(!fs.readFileSync(path.join(root, 'pulse.html'), 'utf8').includes('sentinel'))
    const p = await b.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('request', (r) => {
      if (!r.url().startsWith('file:')) errors.push('Unexpected request')
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 140))
    })
    p.setDefaultTimeout(8500)
    const view = (t) => p.getByText(t, { exact: false }).first().waitFor()
    await p.goto(pathToFileURL(first.output).href)
    await view('Travel guide')
    assert.equal(await p.innerText('#syncText'), 'Live')
    await p.locator('[data-cmd=select]').first().click()
    await p.locator('#drawer[open] #progressBody').waitFor()
    const box = await p.locator('#drawer').boundingBox()
    assert(Math.abs(box.x + box.width - p.viewportSize().width) < 2)
    await p.keyboard.press('Escape')
    await p.click('[data-page=custom]')
    await view('Fork at turn 69')
    await view('10 turns')
    const size = await p.evaluate(() => history.length)
    const checks = await p.evaluate(async () => {
      const doc = {
        taskMap: 1,
        generatedBy: 'task-map-local-v1',
        live: true,
        captured: Date.now() / 1000,
        threads: ['a', 'b'].map((id, i) => ({ id, pinned: i === 0, turns: [{ state: 'done' }] })),
      }
      let raw
      const source = portableSource({ reader: async () => raw })
      const invalid = async (data) => {
        raw = JSON.stringify(data)
        try {
          await source.open()
          return false
        } catch {
          return true
        }
      }
      const stopped = await invalid({ ...doc, live: false }),
        stale = await invalid({ ...doc, captured: doc.captured - 100 })
      raw = JSON.stringify(doc)
      await source.open()
      const pins = async () => (await source.api('state')).filePins
      const old = await pins()
      doc.threads.forEach((t) => (t.pinned = !t.pinned))
      raw = JSON.stringify(doc)
      const changed = await pins()
      raw = 'broken'
      const preserved = await pins(),
        unavailable = source.info().paused
      raw = JSON.stringify(doc)
      await pins()
      return [stopped, stale, old, changed, preserved, unavailable, source.info().live]
    })
    assert.deepEqual(checks, [true, true, ['map-a'], ['map-b'], ['map-b'], true, true])
    fs.appendFileSync(
      branch,
      py('-c', fixture + "print(f.end('x10',9090)+f.start('x11',9100),end='')", __dirname),
    )
    await view('11 turns')
    assert.equal(await p.evaluate(() => history.length), size)
    console.log('Chrome followed a new turn on the fork without navigation.')
    assert.match(run('--setup'), /Verified live updates/)
    assert.equal(status().instance, first.instance)
    assert.equal(status().output, first.output)
    assert.match(run('--stop'), /stopped/)
    await p.waitForFunction(() => document.querySelector('#syncText').textContent === 'Paused')
    await view('11 turns')
    assert.match(run('--setup'), /Verified live updates/)
    await p.waitForFunction(() => document.querySelector('#syncText').textContent === 'Live')
    await view('11 turns')
    assert.equal(await p.evaluate(() => history.length), size)
    assert.deepEqual(errors, [])
    console.log('Setup reuse, stop, automatic reconnection and network isolation passed.')
    // Render a controlled sequence of local feeds on a separate synthetic dashboard.
    // Neither the tested live reader nor the real Codex account is modified here.
    const demo = path.join(base, 'feed-test')
    fs.mkdirSync(demo)
    const simulated = path.join(demo, 'Task Map.html')
    fs.copyFileSync(first.output, simulated)
    const emit = (phase) =>
      py(
        '-c',
        `import runpy,sys,time,pathlib
ns=runpy.run_path(sys.argv[1])
now=int(time.time())
phase=int(sys.argv[3])
turns=[dict(start=now-80+i,time=now-78+i,state='done',stage='Review hiking routes',label='Review trail data') for i in range(3)]
turns[-1].update(state='open',updates=1,progress=[dict(time=now-1,label='Count junctions')])
thread=dict(id='test',name='Trail guide',pinned=True,turns=turns)
stats=dict(state='working',covered=0,total=1,calls=1,input=0,output=0,pending=1,running='test')
if phase:
    thread.update(terra=dict(covered=3,time=now-10,current=phase==1),goal='Plan a hiking guide')
    for i,v in enumerate(turns):
        v.update(stage='Choose local trails' if i==0 else 'Mark trail junctions',label=['Find loop trails','Count the turns','Draw arrows'][i])
    turns[-1].update(caption='Marked the three junctions on the map.')
    stats.update(state='current',covered=1,pending=0,running=None,input=432,output=155)
if phase>1:
    stats.update(state='unknown',calls=2,pending=1)
    turns[-1].update(earlier=True,updates=2)
    turns[-1]['progress'].append(dict(time=now,label='Check at low zoom'))
doc=dict(taskMap=1,generatedBy=ns['VERSION'],captured=now,live=True,threads=[thread],summaries=stats)
ns['atomic'](pathlib.Path(sys.argv[2])/'pulse.html',ns['pulse_bytes'](doc))`,
        driver,
        demo,
        String(phase),
      )
    emit(0)
    await p.goto(pathToFileURL(simulated).href)
    await p.locator('[data-cmd=select]').first().click()
    await p.locator('#drawer[open] #progressBody[data-n="3"]').waitFor()
    emit(1)
    await p.locator('#drawer[open] .stageCaption').waitFor()
    assert.equal(await p.innerText('#drawerTitle'), 'Mark trail junctions')
    assert.match(await p.innerText('.stageCaption'), /Marked the three junctions/)
    assert.equal(await p.locator('.stageSteps button').count(), 2)
    emit(2)
    await p.locator('#drawer .lastNote').filter({ hasText: 'Check at low zoom' }).waitFor()
    assert.match(await p.innerText('.stageCaption'), /Earlier summary/)
    assert.equal(await p.getAttribute('#progressBody', 'data-n'), '3')
    await p.keyboard.press('Escape')
    await p.locator('.sync').click()
    await p.locator('#summaryDetails').waitFor()
    assert.match(await p.innerText('#terraUsage'), /432 input .* 155 output/)
    assert.match(await p.innerText('#terraStatus'), /midnight/)
    assert.match(await p.innerText('#terraCoverage'), /1 of 1 summarized/)
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (s) => { window.promptText = s } },
    }))
    await p.click('#toggleSummary')
    assert.match(await p.evaluate(() => window.promptText), /--pause-summaries/)
    await p.getByText('Stop tracking or uninstall').click()
    await p.click('#copyRemove')
    assert.doesNotMatch(await p.evaluate(() => window.promptText), /--erase-cache/)
    await p.check('#eraseCache')
    await p.click('#copyRemove')
    assert.match(await p.evaluate(() => window.promptText), /--uninstall --erase-cache/)
    await p.click('#disconnect')
    await p.click('[data-page=custom]')
    await p.locator('.pointMain').filter({ hasText: 'Draw arrows' }).first().click()
    await p.locator('#drawer[open] .stageCaption').waitFor()
    assert.match(await p.innerText('.stageCaption'), /Earlier summary/)
    assert.deepEqual(errors, [])
    console.log('Terra summaries, sidebar, usage and Projects passed.')
    assert.match(run('--pause-summaries'), /paused/)
    assert(fs.existsSync(path.join(root, 'pause-terra')))
    assert.match(run('--resume-summaries'), /resumes/)
    assert(!fs.existsSync(path.join(root, 'pause-terra')))
    const cache = path.join(root, 'terra-goals-v2.json')
    const other = path.join(root, 'keep.txt')
    fs.writeFileSync(cache, 'test')
    fs.writeFileSync(other, 'keep')
    const altered = path.join(root, 'helper-' + '0'.repeat(64) + '.py')
    fs.writeFileSync(altered, 'modified')
    assert.throws(() => run('--uninstall'), /modified/)
    assert(fs.existsSync(first.output))
    fs.unlinkSync(altered)
    assert.match(run('--uninstall'), /preserved/)
    assert(!fs.existsSync(first.output) && !fs.existsSync(first.helper))
    assert(fs.existsSync(cache) && fs.existsSync(branch))
    fs.writeFileSync(helper, code)
    driver = helper
    assert.match(py(driver, '--uninstall', '--erase-cache'), /erased/)
    assert(!fs.existsSync(cache) && fs.existsSync(other) && fs.existsSync(branch))
    console.log('Pause, resume, modified-file guard and both uninstall modes passed.')
  } finally {
    try {
      if (fs.existsSync(driver)) run('--stop')
    } finally {
      await b.close()
      fs.rmSync(base, { recursive: true, force: true })
    }
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
