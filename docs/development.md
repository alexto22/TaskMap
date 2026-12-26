## Development

Build with `python3 -B build.py`. The static site embeds [the helper](../task_map_export.py) as inert text and includes its SHA-256 digest in the copied prompt. The helper contains a compressed, standalone dashboard. Each download has a random name so Codex can find the exact file without assuming a download directory. The digest checks file identity, not publisher authenticity.

The verified helper’s `--setup` command writes to a private directory under `~/.task-map`, scoped to the resolved Codex home and selection. It starts a single background reader and verifies the timestamp and content digest before handing the dashboard to Chrome. The reader atomically replaces a local HTML document containing escaped data. A sandboxed frame returns the JSON to the dashboard, which checks its sender, request nonce, age and schema. Both documents restrict scripts by hash and block network connections. There is no server or scheduled task.

Control the installed copy with `--status`, `--stop` and `--setup`, using the same Codex home and scope. The CLI keeps compatibility with the previous file-based live reader.

The lightweight checks use temporary sessions and isolated Chrome profiles. Playwright and a local Chrome executable are needed for the browser checks. Set CHROME_PATH if Chrome is outside the standard Mac location.

- `python3 -B tests/exporter.py` checks live updates, redaction, pin scope, continued sessions, branch counts, restart protection, background processes and custom paths.
- `node tests/browser.cjs` checks the setup copy, downloaded helper, checksum, mobile layout and fictional forks.
- `node tests/live-file.cjs` uses a temporary Codex home, intercepts the macOS open command and opens the exact resulting file in isolated Chrome. It checks live branch changes, stale and malformed updates, pin changes, repeat setup, stop and reconnection.
