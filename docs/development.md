## Development

Build with `python3 -B build.py`. The builder combines [the live reader](../task_map_export.py), [the summary service](../task_map_terra.py) and a compressed, standalone dashboard in one Python file. The site embeds the file as inert text. A random download name lets Codex identify the requested copy without assuming a download location. Each click requests a fresh download. The setup and repair prompts also point to the same version of TaskMap.py in the GitHub release. The SHA-256 digest in the prompt checks that the downloaded bytes match the page. It cannot establish who published the page.

The verified helper’s `--setup` command writes to a private directory under `~/.task-map`, scoped to the resolved Codex home and selection. It starts one background reader and verifies two updates before opening the dashboard in Chrome. The reader replaces a local HTML document containing escaped data. A sandboxed frame returns the JSON to the dashboard, which checks its sender, request nonce, age and schema. Both documents restrict scripts by hash and block network connections. There is no server or scheduled task.

Use the verified helper with the same Codex home and selection for controls. The dashboard copies instructions and has no direct filesystem write access. Use `--pause-summaries`, `--resume-summaries`, `--stop` or `--uninstall`. Only `--uninstall --erase-cache` also deletes both generations of summary caches for this selection. The control locks and shared usage ledger remain.

## Automatic Terra Medium summaries

The setup helper launches a local Codex app server over standard input and output only for a summary. Before sending the excerpts it checks the ChatGPT login, OpenAI provider, `gpt-6.1-terra`, medium effort, an ephemeral thread and isolated tools. It disables model fallback. The model can supply text and step boundaries. The reader owns turn order, states, timestamps and fork relationships. Unsupported installations keep working with local labels.

A request samples up to 16 turns and six recent progress notes, with a 9,200-byte limit on the prompt. Visible request and reply excerpts are capped at 130 and 94 characters respectively. The reader ignores tool output and hidden content. It filters common credential, link, email and path patterns. Filtering is best effort and excerpts can include private information. Existing reviewed labels can replace earlier excerpts. For a fully reviewed map with up to 16 stages that fit the prompt limit, the helper requests one caption per stage using only the existing labels and stage states. Responses must match a schema and pass local length, content, order and coverage checks before reaching the map.

The private scope contains `terra-goals-v2.json` with summary text and fingerprints, and `status.json` with helper status. The parent directory holds `terra-usage.json` for rate limiting across scopes. A lock prevents overlapping requests. Reservations survive restarts. Incomplete usage accounting suspends new calls for the rest of the local day. The helper retains no raw summary requests or raw model responses in those files.

Ask Codex to use the installed helper with the same Codex home and scope. `--status` reports live updates and summary status separately. `--pause-summaries` and `--resume-summaries` control new requests. `--stop` ends tracking and `--setup` resumes it. Earlier file-based readers and anonymous mode do not use a model.

## Checks

Build first. The tests use temporary sessions and isolated profiles. They do not require a model account or any real conversations. The browser tests need Playwright and local Chrome. Set CHROME_PATH if Chrome is outside the standard Mac location.

- `python3 -B tests/terra.py` checks the bundled reader with a simulated Codex connection, account and model validation, incremental updates, cache recovery, progress retention, usage reporting and failure handling.
- `python3 -B tests/exporter.py` checks live updates, redaction, pin scope, continued sessions, branch counts, restart protection, background processes and custom paths.
- `node tests/browser.cjs` checks the setup prompt, downloaded helper, checksum, mobile layout and fictional forks.
- `node tests/live-file.cjs` runs the installed helper in a temporary Codex home with model calls disabled. It intercepts the macOS open command and opens the resulting dashboard in isolated Chrome. It checks live branch changes, stale and malformed updates, pin changes, repeat setup, stop and reconnection.
