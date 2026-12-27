![Task map — Pick up where you left off in Codex](docs/images/task-map.svg)

**Task Map** shows where each Codex conversation left off, which threads branched, and what’s running now. Follow your work in Chrome while Codex runs on your computer.

**[Open Task Map](https://alexto22.github.io/TaskMap/)** · [Home demo](https://alexto22.github.io/TaskMap/#demo) · [Projects demo](https://alexto22.github.io/TaskMap/#projects-demo) · [115-turn demo](https://alexto22.github.io/TaskMap/#long-demo) · [Download v0.1.0](https://github.com/alexto22/TaskMap/releases/latest/download/TaskMap.html)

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

The [v0.1.0 offline download](https://github.com/alexto22/TaskMap/releases/download/v0.1.0/TaskMap.html) includes the original demos. The updated examples are on the website.

## Set up live tracking

On the computer running Codex, [open Task Map](https://alexto22.github.io/TaskMap/) in desktop Chrome.

1. Choose **Ask Codex → Copy setup prompt**. Chrome also saves a small helper for Codex.
2. Paste the prompt into Codex and send it. Codex checks the helper, starts tracking and opens your private map in Chrome after two updates.

Live tracking requires local Codex sessions and Python 3.7 or later. Your computer may ask you to approve the download or setup. You can inspect the prompt and helper before copying.

**Live** checks for changes every three seconds while the map is visible. Pins and new branches can take longer. If updates pause, the tab keeps your last view and reconnects when the helper resumes.

Closing the tab leaves tracking running until logout or shutdown. Ask Codex to **stop Task Map** or **resume Task Map** whenever you like.

## Automatic summaries

**Terra Medium starts with live tracking.** You do not need a second prompt or an API key. Click **Live** to see how many threads have summaries, what is waiting and the input and output tokens Codex has reported today.

The helper sends short excerpts of visible requests, progress updates and replies from tracked conversations to GPT-6.1 Terra at medium effort through your ChatGPT sign-in to Codex. This uses your Codex allowance, including while Chrome is closed. It requires a compatible local Codex installation and access to that model. If Codex cannot confirm the sign-in, model, effort or tool isolation, the map continues with saved summaries and local labels. It won't select another model.

- A new thread can show local labels while Terra prepares its first summary. Unchanged threads reuse saved results. Long histories are sampled. You can still open each recorded turn.
- A visible update appears before the next summary. New requests are at least a minute apart. Changes to the same conversation wait at least ten minutes. An open turn needs six more updates before another summary.
- The helper starts at most eight requests per local day across maps on this computer for the same user. It pauses new requests after 8,000 reported tokens or if usage is missing. The last request can take the total above 8,000.
- Ask Codex to **pause Task Map summaries** or **resume Task Map summaries**. Pausing prevents new requests and keeps the live map running.

Upgrading an older copy? Send the setup prompt from this version once, then use the dashboard it opens. Your existing reviewed labels take priority.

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
