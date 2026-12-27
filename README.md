![Task map — Pick up where you left off in Codex](docs/images/task-map.svg)

**Task Map** shows where each Codex conversation left off, which threads branched, and what’s running now. Follow your work in Chrome while Codex runs on your computer.

**[Open Task Map](https://alexto22.github.io/TaskMap/)** · [Home demo](https://alexto22.github.io/TaskMap/#demo) · [Projects demo](https://alexto22.github.io/TaskMap/#projects-demo) · [115-turn demo](https://alexto22.github.io/TaskMap/#long-demo) · [Download v0.2.0](https://github.com/alexto22/TaskMap/releases/latest/download/TaskMap.html)

[Set up live tracking](#set-up-live-tracking) · [Automatic summaries](#automatic-summaries) · [Privacy](#privacy)

## Home

See your pinned Codex threads together. Read each row from left to right, then click a stage to open its steps and progress in the sidebar.

![Home shows four fictional projects, two active tasks and the three steps in Navigate without signal.](docs/images/home.png)

## Projects

Follow a single task from its goal to the current turn. In **Trail guide**, the team forked **Night mode** at turn 5 and kept working on offline search in the original thread. The purple card opens the branch. The blue card shows the current task.

![Trail guide splits into three stages. Night mode branches from Design trail markers. Turn 8 checks offline search.](docs/images/projects.png)

Select a collapsed group to see its steps. Right-click a card to rename or collapse it. Changes stay in the current tab.

### Inspect a step

Click a stage or step once in either view. The sidebar shows where it fits, the selected turn and earlier updates. Move between turns with **Previous** and **Next**. Press **Esc** to return to the map.

![The sidebar highlights Design trail markers inside Make trails easy to follow, with turn navigation and a progress panel.](docs/images/sidebar.png)

## 115 turns in five stages

[Explore the Cycling atlas](https://alexto22.github.io/TaskMap/#long-demo). The team mapped 23 routes, then split off a **Print edition** at turn 69. The print branch has ten turns of its own. The original conversation continues through turn 115, where the team tests how to guide a rider back after a missed turn.

![Cycling atlas groups 115 turns into five stages. The print branch leaves the third stage, and the original thread continues to offline directions and detours.](docs/images/atlas.png)

Select **Choose safe cycling routes** to expand the first 23 turns. Open the purple **Print edition** card to follow the other conversation.

All demos use fictional projects, written summaries and sample replies. They work without access to your Codex data. Live tracking shows summaries, activity labels and counts. Raw replies stay out of the dashboard.

The [offline download](https://github.com/alexto22/TaskMap/releases/latest/download/TaskMap.html) includes all three demos. Open **TaskMap.html** in Chrome. You can skip the separate Python file, which is for setup recovery.

## Set up live tracking

**Mac beta** · Use desktop Chrome on the Mac where you run Codex. You need local Codex sessions, Python 3.7 or later, and a compatible Codex installation with ChatGPT access to Terra Medium for automatic summaries.

[Open Task Map](https://alexto22.github.io/TaskMap/#connect) in Chrome.

1. Choose **Ask Codex → Copy setup prompt**. Chrome requests a Python helper download. Leave it unopened.
2. Paste the prompt into Codex and send it. Codex checks the helper, starts tracking and opens your private map in Chrome after two updates.

You can inspect the prompt and helper before copying. Your Mac may ask you to approve setup. If Chrome blocks the download, Codex can retrieve the matching helper from this GitHub release and verify its SHA-256 checksum.

**If setup stalls**, open **Ask Codex → Setup stuck? Ask Codex to repair it → Copy repair prompt**. Send it to Codex on the same Mac. It checks local Python, Chrome, Codex compatibility and the live feed. It may need your approval to install a missing dependency. An incompatible Codex version may still require an update.

**Live** checks for changes every three seconds while the map is visible. Pins and new branches can take longer. If updates pause, the tab keeps your last view and reconnects when the helper resumes.

Closing the tab leaves tracking running until logout or shutdown. Ask Codex to **stop Task Map** or **resume Task Map** whenever you like.

## Automatic summaries

**Terra Medium starts with live tracking.** You do not need a second prompt or an API key. Click **Live** to see how many threads have summaries, what is waiting and the input and output tokens Codex has reported today.

The helper sends short excerpts of visible requests, progress updates and replies from tracked conversations to GPT-6.1 Terra at medium effort through your ChatGPT sign-in to Codex. This uses your Codex allowance, including while Chrome is closed. It requires a compatible local Codex installation and access to that model. If Codex cannot confirm the sign-in, model, effort or tool isolation, the map continues with saved summaries and local labels. It won't select another model.

- A new thread can show local labels while Terra prepares its first summary. Unchanged threads reuse saved results. Long histories are sampled. You can still open each recorded turn.
- A visible update appears before the next summary. Requests run one at a time, starting at least five seconds apart. Changes to the same conversation wait at least ten minutes. An open turn needs six more updates before another summary.
- Task Map has no daily request or token cap. Summaries use your Codex allowance, including while Chrome is closed. If Codex omits usage, new summaries pause until local midnight.
- Ask Codex to **pause Task Map summaries** or **resume Task Map summaries**. Pausing prevents new requests and keeps the live map running.

Upgrading an older copy? Send the setup prompt from this version once, then use the dashboard it opens. The goal-based version rebuilds tracked summaries once. Reviewed labels retain priority.

## Pause, stop or uninstall

Click **Live** on your private dashboard, copy the instruction you want and send it in Codex. Copying alone leaves tracking unchanged.

- **Pause** prevents new summary requests. A request in progress can finish. **Resume** restarts automatic summaries.
- **Stop** ends the background helper and keeps your map. Run setup again to restart it.
- **Uninstall** removes this dashboard and its installed helpers. Select **Also erase this map’s cached summaries** before copying to remove those too. Codex sessions, other maps, manually reviewed labels, usage records and files in your download folder stay in place.

## Privacy

The helper reads local session records and writes the dashboard under `~/.task-map`. The dashboard contains titles, summaries, activity labels, counts, timestamps and branch links. Keep that directory private. Stopping tracking leaves its files in place.

- The dashboard runs locally without a web server or analytics. The background helper uses Codex for summaries. It filters common sensitive patterns, but excerpts may contain private information.
- Pins flow from Codex to Home. Edits in the map leave your Codex conversations unchanged.
- The screenshots show fictional data. The demo makes no model requests. Live summaries and turn fingerprints are cached on this computer.

<details>
<summary>Coverage and limitations</summary>

Local labels use task verbs and a topic vocabulary while a summary is pending. The helper tracks up to 12 threads, starting with pins and their related branches. With no pins it starts with up to four recent conversations. The local index covers up to 200 threads, or 320 recent log filenames when the index is unavailable. A branch needs a recorded relationship and both threads. Missing records can affect counts and fork positions.

The reader accepts up to 8 MiB and 12,000 turns. Titles and summaries can be inaccurate. The reader keeps up to 24 recent progress labels per turn. A next step appears when available.

</details>

[Build and test Task Map](docs/development.md)
