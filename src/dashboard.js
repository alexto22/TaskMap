// Only the private dashboard includes this reader. A sandboxed, local document
// can send data without granting scripts access to the host page or filesystem.
function readPulse() {
  return new Promise((resolve, reject) => {
    const nonce = crypto.getRandomValues(new Uint32Array(4)).join('-')
    const frame = document.createElement('iframe')
    frame.hidden = true
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.referrerPolicy = 'no-referrer'
    frame.src = './pulse.html?' + nonce + '#' + nonce
    const timer = setTimeout(() => finish(), 2400)
    function finish(raw) {
      clearTimeout(timer)
      window.removeEventListener('message', receive)
      frame.remove()
      if (typeof raw === 'string' && raw.length <= mapFileLimit) resolve(raw)
      else reject(mapProblem('Waiting for the local helper.'))
    }
    function receive(e) {
      if (
        e.source !== frame.contentWindow ||
        e.origin !== 'null' ||
        !Array.isArray(e.data) ||
        e.data[0] !== nonce
      )
        return
      finish(e.data[1])
    }
    window.addEventListener('message', receive)
    document.body.append(frame)
  })
}
const webSource = portableSource({ reader: readPulse }),
  webMode = 'map'
const summaryMessages = {
  current: 'Summaries are up to date. Unchanged threads reuse saved results.',
  working: 'Summarizing a conversation. Live tracking continues.',
  waiting: 'New work is waiting for the next summary. Local labels appear immediately.',
  insufficient: 'Waiting for enough visible text to summarize.',
  paused: 'Automatic summaries are paused. Saved summaries remain available.',
  budget: 'Daily summary limit reached. New requests resume automatically at local midnight.',
  unknown:
    'Codex did not report usage for a request. New summaries will resume automatically at local midnight.',
  login: 'Sign in to Codex with ChatGPT to use Terra Medium. The helper will retry.',
  install: 'A compatible local Codex installation is required. Ask Codex to check the installation.',
  isolation: 'Codex could not isolate this request. No excerpts were sent.',
  model: 'Terra Medium is unavailable. No substitute model was requested.',
  connection: 'Codex could not complete a request. Check the connection or allowance.',
  interrupted: 'The request was interrupted. Saved summaries are still available.',
  invalid: 'A summary could not be validated. Existing labels were kept.',
  storage: 'Summary storage needs attention. Ask Codex to check the Task Map cache.',
}
function showConnection() {
  const info = webSource.info()
  const stats = info.summaries
  el('summaryDetails').hidden = !stats
  if (stats) {
    el('terraCoverage').textContent = stats.covered + ' of ' + stats.total + ' summarized'
    el('terraStatus').textContent = info.live
      ? summaryMessages[stats.state] || 'Checking summary status…'
      : 'Tracking paused. Showing the last reported usage.'
    el('terraUsage').textContent =
      'Today · ' +
      count(stats.calls, 'request') +
      ' · ' +
      stats.input.toLocaleString() +
      ' input + ' +
      stats.output.toLocaleString() +
      ' output tokens reported' +
      (stats.state === 'unknown' ? ' · Partial total' : '')
  }
  el('sourceTitle').textContent = info.live ? 'Live with Codex' : 'Updates paused'
  el('sourceStats').textContent = [
    count(info.count, 'conversation'),
    info.captured ? 'Last update ' + fullDate(info.captured) : '',
    info.skipped ? count(info.skipped, 'conversation') + ' skipped' : '',
    info.partial ? count(info.partial, 'conversation') + ' with unreadable records' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  el('sourceDesc').textContent = info.live
    ? 'This tab checks for changes every three seconds while visible. Pins and new branches can take a little longer to appear.'
    : 'Reconnecting automatically. If tracking has stopped, ask Codex to resume Task Map.'
  if (!el('connection').open) el('connection').showModal()
}
el('leave').onclick = showConnection
el('disconnect').onclick = $('#connection .exit').onclick = () => el('connection').close()
if (!/Mac/.test(navigator.platform)) $('.searchKey kbd').textContent = 'Ctrl K'
async function startDashboard() {
  try {
    await webSource.open()
  } catch {
    el('retryStatus').textContent =
      'Waiting for live updates. If tracking has stopped, ask Codex to resume Task Map. This page will reconnect automatically.'
    setTimeout(startDashboard, 3000)
    return
  }
  document.body.classList.add('inMap')
  if (!location.hash) history.replaceState(null, '', '#home')
  await boot()
}
startDashboard()
