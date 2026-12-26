![Task map — Pick up where you left off in Codex](docs/images/task-map.svg)

**Task Map** shows where each Codex conversation left off, which threads branched, and what’s running now. Follow your work in Chrome while Codex runs on your computer.

[Try the demo](#try-the-demo) · [Home](#home) · [Projects](#projects) · [Set up live tracking](#set-up-live-tracking) · [Privacy](#privacy)

## Home

See your pinned Codex threads together. Read each row from left to right, then click a stage to open its steps and progress in the sidebar.

![Home shows four fictional projects, two active tasks and the three steps in Test offline mode.](docs/images/home.png)

## Projects

Follow a single task from its goal to the current turn. In **Trail guide**, the team forked **Night mode** at turn 5 and kept working on offline search in the original thread. The purple card opens the branch. The blue card shows the current task.

![Trail guide splits into three stages. Night mode branches from Design trail markers. Turn 8 checks offline search.](docs/images/projects.png)

Select a collapsed group to see its steps. Right-click a card to rename or collapse it. Changes stay in the current tab.

### Inspect a step

Click a stage or step once in either view. The sidebar shows where it fits, the selected turn and earlier updates. Move between turns with **Previous** and **Next**. Press **Esc** to return to the map.

![The sidebar highlights Design trail markers inside Build the map, with turn navigation and a progress panel.](docs/images/sidebar.png)

## Try the demo

[Download Task Map](https://github.com/alexto22/TaskMap/archive/refs/heads/main.zip), unzip it and open **dist/index.html** in desktop Chrome. Choose **Try demo** to explore the four fictional projects above. The demo works offline without access to your Codex data. Its written examples include fictional reply text. Live tracking shows activity labels and counts, keeping chat text out of the dashboard.

For a longer conversation, choose **Try a 69-turn fork** on the start screen. Follow the print edition branch to see its 10 turns counted separately from the shared history.

## Set up live tracking

On the computer running Codex, open **dist/index.html** from the [download](https://github.com/alexto22/TaskMap/archive/refs/heads/main.zip).

1. Choose **Ask Codex → Copy setup prompt**. Chrome also saves a small helper for Codex.
2. Paste the prompt into Codex and send it. Codex checks the helper, starts tracking and opens your private map in Chrome after two updates.

Live tracking requires local Codex sessions and Python 3.7 or later. Your computer may ask you to approve the download or setup. You can inspect the prompt and helper before copying.

**Live** checks for changes every three seconds while the map is visible. Pins and new branches can take longer. If updates pause, the tab keeps your last view and reconnects when the helper resumes.

Closing the tab leaves tracking running until logout or shutdown. Ask Codex to **stop Task Map** or **resume Task Map** whenever you like.

## Privacy

The helper reads local session records and writes the dashboard under `~/.task-map`. The dashboard contains titles, activity labels, counts, timestamps and branch links. Keep that directory private. Stopping tracking leaves its files in place.

- The map runs locally without a web server, telemetry or recurring model calls.
- Pins flow from Codex to Home. Edits in the map leave your Codex conversations unchanged.
- The screenshots show fictional data. Live maps use short labels derived from local rules and omit raw messages and tool output.

<details>
<summary>Coverage and limitations</summary>

The helper uses task verbs and a built-in topic vocabulary. When a topic is unknown it can fall back to the project name. Existing reviewed labels take priority when their thread and turn match. The helper tracks up to 12 threads, starting with pins and their related branches. With no pins it starts with up to four recent conversations. The local index covers up to 200 threads, or 320 recent log filenames when the index is unavailable. A branch needs a recorded relationship and both threads. Missing records can affect counts and fork positions.

The reader accepts up to 8 MiB and 12,000 turns. Activity labels are approximate. A next step appears when available.

</details>

[Build and test Task Map](docs/development.md)
