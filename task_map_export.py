#!/usr/bin/env python3
"""Run a private live Task Map in Chrome. Python 3.7+.

Setup automatically summarizes short excerpts through the signed-in Codex
account with Terra Medium. The map and cache can contain private titles and
summaries. Ask Codex to --pause-summaries or --resume-summaries at any time.
Use --anonymous to replace titles too. Ask Codex to use --stop to end live tracking.
"""
import argparse
import base64
import html
import shutil
import zlib
from contextlib import closing
from datetime import datetime
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import sqlite3
import sys
import tempfile
import time

# BEGIN SUMMARY IMPORT
# A standalone unbundled legacy writer has no model dependency.
if __name__ != "__main__":
    from task_map_terra import SummaryService, terra_excerpt
# END SUMMARY IMPORT

VERSION = "task-map-local-v1"
LIMIT = 12
SAFE_ID = re.compile(r"[a-zA-Z0-9-]{1,80}")
MAX_LINE = 2 * 1024 * 1024
# Interim labels keep the live map useful while summaries are pending.
RULES = [
    ("Design", "Plan next steps", r"plan|goals?|prioriti[sz]e|roadmap|next steps?"),
    ("Design", "Design the layout", r"design|layout|prototype|interface|mockup|style"),
    ("Verify", "Compare results", r"compare|comparison|benchmark|versus|vs"),
    ("Verify", "Review changes", r"review|audit|inspect|independent|mistakes?"),
    ("Verify", "Run checks", r"test|testing|checks?|check|verify|validate|validation|confirm"),
    ("Build", "Fix an issue", r"fix|debug|broken|error|bugs?|missing|repair|resolve"),
    ("Build", "Update content", r"edit|change|update|revise|rename|improve|adjust|remove"),
    ("Build", "Build a feature", r"build|add|develop|enable|make|implement|code|set up|create"),
    ("Build", "Draft content", r"write|draft|outline|prepare|document"),
    ("Explore", "Find information", r"search|find|locate|identify|look up|collect"),
    ("Explore", "Investigate results", r"analy[sz]e|analysis|investigate|explore|research|read|study"),
    ("Explore", "Clarify the goal", r"how|what|why|explain|which|show|idea"),
    ("Release", "Save progress", r"checkpoint|save|handoff"),
    ("Release", "Prepare delivery", r"release|share|export|package|deploy|publish|deliver"),
]
RULES = [(s, l, re.compile(r"\b(?:" + pattern + r")\b", re.I)) for s, l, pattern in RULES]


# Use task objects instead of exposing the classifier's internal phase as a title.
# Only curated vocabulary can reach a new label. Never copy free-form message text.
TOPICS = [
    (r"sidebar|side bar|side panel|detail drawer", "step sidebar"),
    (r"stage (?:title|name|label)s?|child (?:name|label)s?|step (?:name|label)s?", "stage labels"),
    (r"pin(?:ned|s)? (?:threads?|projects?|sync)|sync.{0,20}pin", "pinned threads"),
    (r"forks?|bran(?:ch|ches|ching)", "branch history"),
    (r"live (?:tracking|map|updates?|setup)|setup prompt", "live tracking"),
    (r"offline search", "offline search"),
    (r"offline (?:mode|support)", "offline mode"),
    (r"offline (?:map|guide)", "the offline map"),
    (r"trail markers?", "trail markers"),
    (r"route data", "route data"),
    (r"map tiles?", "map tiles"),
    (r"elevation profiles?", "elevation profiles"),
    (r"signal loss", "signal loss"),
    (r"trail (?:paths?|routes?)", "trail routes"),
    (r"data import", "data import"),
    (r"project (?:tabs?|selector)", "project navigation"),
    (r"web ?site", "the website"),
    (r"branch (?:labels?|names?)", "branch names"),
    (r"live (?:data|feed)", "the live feed"),
    (r"dark (?:mode|theme)|night mode", "dark mode"),
    (r"(?:sign[ -]?in|log[ -]?in|authenticat\w*)", "sign-in"),
    (r"release notes?|changelogs?", "release notes"),
    (r"pull requests?", "pull requests"),
    (r"unit tests?", "unit tests"),
    (r"mobile (?:layout|view|page)", "mobile layout"),
    (r"search (?:bar|results?|filters?)", "search results"),
    (r"data (?:quality|integrity)", "data quality"),
    (r"test (?:suite|coverage|cases?)", "test coverage"),
    (r"false (?:alarms?|positives?)", "false positives"),
    (r"readme", "the README"),
    (r"github", "the repository"),
    (r"api", "the API"),
    (r"css|styling", "page styles"),
    (r"pdf", "the PDF"),
    (r"ui|interface", "the interface"),
    (r"csv", "CSV data"),
    (r"privacy|redact\w*", "privacy controls"),
    (r"performance|latency", "performance"),
    (r"error handling", "error handling"),
    (r"deploy\w*", "deployment"),
    (r"checkpoint", "a checkpoint"),
]
OBJECTS = """account alert analysis annotation application article audit backup banner benchmark browser bug button candidate caption chart citation code color column component configuration connection content contrast dashboard data database dataset date demo design diagram directory document download draft email evidence example experiment export feature figure file filter folder font format form function graph guide header history hypothesis image index installation label layout link list logo map manuscript marker menu message method metric model navigation notification outline package page palette panel paper paragraph parser permission pipeline plan plot presentation preview project prompt query ranking record reference report repository request response result review route sample schema script search section session setting setup slide source spreadsheet statistics style summary table template test text theme thread timeline title tool tracking update upload validation version video website workflow""".split()
OBJECT_RE = re.compile(r"\b(" + "|".join(OBJECTS) + r")(s?)\b", re.I)
TOPICS = [(re.compile(r"\b(?:" + p + r")\b", re.I), v) for p, v in TOPICS]
VERB = re.compile(
    r"\b(add|analyze|audit|build|change|check|compare|create|design|edit|enable|expand|explain|explore|export|find|fix|improve|inspect|map|plan|prepare|publish|reduce|remove|rename|review|revise|run|search|set up|simplify|test|trace|update|validate|verify|write)(?:s|ed|ing)?\b",
    re.I,
)


PURPOSE = re.compile(
    r"\b(?:so (?:that )?(?:i|we|users) can|so that|in order to|(?:my|the) goal is(?: to)?|"
    r"i mean|what i want is|it should be|i want (?:you )?to|the point is to)\b", re.I
)


def request_goal(text):
    """Only emit curated phrases. A tool update must never set the user's goal."""
    text = text.lower()
    if not text:
        return None
    def has(pattern):
        return re.search(r"\b(?:" + pattern + r")\b", text)

    # Prefer an explicit purpose over an incidental action in the introduction.
    purpose = PURPOSE.split(text)[-1]
    if purpose != text and VERB.search(purpose):
        label = task_label(purpose)
        if label and not label.startswith(("Check ", "Review ")):
            return label
    if has(r"summar\w+|stage names?|labels?") and has(r"intent\w*|context|goals?|too generic"):
        return "Make summaries reflect user goals"
    if has(r"automatic\w*") and has(r"summari[sz]\w*|summaries"):
        return "Automate thread summaries"
    if has(r"how often|every minute|how frequently|when does") and has(r"run\w*|refresh\w*|sync\w*|updat\w*"):
        return "Explain when updates run"
    if has(r"similar tools|alternatives|other tools") and has(r"mind ?maps?|visuali[sz]\w*"):
        return "Compare mapping tools"
    if has(r"backtest\w*|blind|historical\w*") and has(r"outperform\w*|beat\w*|returns?") and has(r"market|index|benchmark"):
        return "Test returns against the market"
    if has(r"blind|validation|sample") and has(r"bias\w*|leakage"):
        return "Assess validation bias"
    if has(r"buy|sell|hold|trim") and has(r"reason\w*|explain|why"):
        return "Explain investment decisions"
    if has(r"holdings|portfolio") and has(r"review|each|every|analy[sz]e"):
        return "Review portfolio holdings"
    if has(r"live tracking|live updates?|live sync") and has(r"close|closed|background|offline"):
        return "Verify background updates"
    if has(r"duplicate\w*") and has(r"data|records?|rows?"):
        return "Identify duplicate records"
    if re.fullmatch(r"(?:please )?(?:continue|resume|go ahead|do it|yes|sure|sure go ahead)[. !]*", text):
        return "Continue work"
    return None


def task_label(text):
    if not isinstance(text, str):
        return None
    text = re.split(r"(?im)^#+\s*My request(?: for Codex)?:?\s*", text)[-1].strip()
    if text.startswith(("#", "<", "::", "\x60")):
        return None
    text = re.sub(r"https?://\S+|\S*[/@\\]\S*|\x60[^\x60]*\x60", " ", text[:340])
    verb = VERB.search(text)
    tail = text[verb.end() :] if verb else text
    topic = next((name for pattern, name in TOPICS if pattern.search(tail)), None)
    if not topic:
        m = OBJECT_RE.search(tail)
        if not m:
            return None
        noun = m[1].lower()
        topic = (
            noun + "s"
            if m[2]
            else noun
            if noun in ("data", "evidence", "code", "content", "tracking", "statistics")
            else "the " + noun
        )
    action = verb[1].capitalize() if verb else "Review"
    if action.lower() == topic.replace("the ", ""):
        return None
    return action + " " + topic


def label_cache(root):
    path = root / "labels.json"
    try:
        if not private_file(path, root) or path.stat().st_size > 2000000:
            return {}
        data = json.loads(path.read_bytes())
        if isinstance(data, dict):
            return data
    except (OSError, ValueError, RecursionError):
        pass
    return {}


def anchored_label(cache, thread, turn):
    if not isinstance(turn, str):
        return None
    pair = cache.get(sha256(encoded([thread, turn])).hexdigest())
    if isinstance(pair, list) and len(pair) == 2 and all(safe_name(x) for x in pair):
        return pair
    return None


def category(text):
    if not isinstance(text, str):
        return None
    text = text[:12000]
    parts = re.split(r"(?im)^#+\s*My request(?: for Codex)?:?\s*", text)
    if len(parts) == 1 and re.match(r"\s*(# AGENTS|<|# Files mentioned|# Applications mentioned)", text):
        return None
    first = parts[-1][:360]
    best = None
    for stage, label, pattern in RULES:
        hit = pattern.search(first)
        if hit and (not best or hit.start() < best[0]):
            best = (hit.start(), stage, label)
    return best[1:] if best else None


def safe_name(value):
    if not isinstance(value, str) or len(value) > 85:
        return ""
    if re.search(r"[/\\<>@\n\r]|\b(?:sk-|token|password|secret|bearer|api.key)|[\w-]{28}", value, re.I):
        return ""
    return " ".join(value.split())[:64]


def pseudonym(key):
    return "m" + sha256(key.encode()).hexdigest()[:16]


def stamp(raw):
    try:
        # Python 3.7 only accepts three or six fractional digits. Map time
        # is displayed in whole seconds, so normalize before parsing.
        raw = re.sub(r"(?<=\d)\.\d+(?=Z|[+\-]\d\d:\d\d|$)", "", raw)
        return int(datetime.fromisoformat(raw.replace("Z", "+00:00")).timestamp())
    except (ValueError, TypeError, AttributeError, OverflowError, OSError):
        return 0


def private_file(file, base):
    try:
        return file.is_file() and not file.is_symlink() and base in file.resolve().parents
    except (OSError, RuntimeError):
        return False


def catalog(home, selected=()):
    """Read only the local thread index. Never use a full prompt as a title."""
    dbs = sorted(
        (p for p in home.glob("state_*.sqlite") if p.stem[6:].isdigit() and private_file(p, home)),
        key=lambda p: int(p.stem[6:]),
        reverse=True,
    )
    for path in dbs[:1]:
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=0.6)) as db:
            db.execute("pragma query_only=on")
            cols = {c[1] for c in db.execute("pragma table_info(threads)")}
            if not {"id", "rollout_path"} <= cols:
                continue
            optional = lambda field: "t." + field if field in cols else "NULL"
            pin = "coalesce(t.is_pinned,0)" if "is_pinned" in cols else "0"
            if (
                "thread_section_id" in cols
                and db.execute(
                    "select 1 from sqlite_master where type='table' and name='thread_sections'"
                ).fetchone()
            ):
                pin = "coalesce(t.thread_section_id in (select id from thread_sections where name='Pinned'),0)"
            where = ["t.rollout_path is not null"]
            if "archived" in cols:
                where.append("t.archived=0")
            if "agent_path" in cols:
                where.append("t.agent_path is null")
            if "source" in cols:
                where.append("coalesce(t.source,'') not like '%subagent%'")
            if selected:
                where.append("t.id in (" + ",".join("?" for _ in selected) + ")")
            sql = (
                "select t.id, "
                + optional("name")
                + ",t.rollout_path,"
                + pin
                + " as pinned from threads t where "
                + " and ".join(where)
                + " order by pinned desc,case when "
                + pin
                + " then "
                + optional("section_position")
                + " end asc,"
                + optional("updated_at")
                + " desc,t.id limit 200"
            )
            rows = list(db.execute(sql, tuple(selected)))
            return [
                (key, name, Path(path), bool(p))
                for key, name, path, p in rows
                if isinstance(key, str) and SAFE_ID.fullmatch(key) and path
            ]
    # CLI installations without the app's SQLite index.
    root = home / "sessions"
    rows = {}
    for file in sorted(root.glob("????/??/??/rollout-*.jsonl"), reverse=True)[:320]:
        if not private_file(file, root):
            continue
        info = header(file)
        key = info.get("id")
        if not isinstance(key, str) or not SAFE_ID.fullmatch(key) or (selected and key not in selected):
            continue
        if not is_agent(info):
            rows.setdefault(key, (key, None, file, False))
    return list(rows.values())


def header(file):
    try:
        with file.open("rb") as stream:
            x = json.loads(stream.readline(MAX_LINE))
            return x["payload"] if x["type"] == "session_meta" and isinstance(x["payload"], dict) else {}
    except (OSError, TypeError, ValueError, KeyError):
        return {}


def is_agent(info):
    s = info.get("source")
    return bool(
        info.get("agent_path")
        or s == "subagent"
        or (isinstance(s, dict) and "subagent" in s)
        or (s == "exec" and info.get("agent_role"))
    )


class Log:
    """Read incrementally. Only the setup dashboard needs short in-memory excerpts."""

    def __init__(self, file, key, collect=False):
        self.collect = collect
        self.path, self.key = file, key
        self.pos, self.file_id, self.changed = 0, None, 0
        self.turns, self.active = {}, None
        self.partial, self.large = False, False

    def read(self):
        stat = self.path.stat()
        identity = (stat.st_dev, stat.st_ino)
        if (
            identity != self.file_id
            or stat.st_size < self.pos
            or (stat.st_size == self.pos and self.changed != stat.st_mtime_ns)
        ):
            self.__init__(self.path, self.key, self.collect)
            self.file_id = identity
        if self.pos == stat.st_size:
            return
        with self.path.open("rb") as stream:
            stream.seek(self.pos)
            while stream.tell() < stat.st_size:
                line = stream.readline(MAX_LINE)
                if not line:
                    break
                if self.large or len(line) == MAX_LINE:
                    if (
                        not self.large
                        and b'"event_msg"' in line[:320]
                        and any(
                            marker in line[:320]
                            for marker in (
                                b'"task_started"',
                                b'"task_complete"',
                                b'"turn_aborted"',
                                b'"user_message"',
                                b'"agent_message"',
                            )
                        )
                    ):
                        self.partial = True
                    self.large = not line.endswith(b"\n")
                    self.pos = stream.tell()
                    continue
                if not line.endswith(b"\n"):
                    break  # Next update may complete this event.
                self.pos = stream.tell()
                head = line[:320]
                if b'"event_msg"' not in head or not any(
                    k in head
                    for k in (
                        b'"task_started"',
                        b'"task_complete"',
                        b'"turn_aborted"',
                        b'"user_message"',
                        b'"agent_message"',
                        b'"UserMessage"',
                        b'"AgentMessage"',
                    )
                ):
                    continue
                try:
                    record = json.loads(line)
                    if record["type"] == "event_msg":
                        self.event(record)
                except (AttributeError, KeyError, ValueError, TypeError):
                    self.partial = True
        self.changed = stat.st_mtime_ns

    def event(self, record):
        p = record["payload"]
        kind = p.get("type")
        date = stamp(record.get("timestamp"))
        index = record.get("ordinal")
        ordinal = index if type(index) is int else None
        key = p.get("turn_id") or (p.get("internal_chat_message_metadata_passthrough") or {}).get("turn_id")
        if key is not None and not isinstance(key, str):
            self.partial = True
            return
        if kind == "task_started":
            key = key or (self.path.name, self.pos)
            self.active = key
            self.turns.setdefault(
                key,
                dict(
                    start=date,
                    time=date,
                    ordinal=ordinal,
                    endOrdinal=None,
                    state="open",
                    action=None,
                    progress=[],
                    updates=0,
                ),
            )
            return
        t = self.turns.get(key or self.active)
        if not t:
            return
        item = p.get("item") if kind == "item_completed" else p
        if not isinstance(item, dict):
            return
        if any(
            o.get("role") not in (None, "assistant", "user")
            or o.get("channel") not in (None, "commentary", "final")
            or o.get("phase") not in (None, "commentary", "final_answer", "final")
            or o.get("recipient") not in (None, "all", "user")
            for o in (record, p, item)
        ):
            return
        if kind in ("task_complete", "turn_aborted"):
            t.update(
                state="done" if kind == "task_complete" else "stopped",
                endOrdinal=ordinal,
                time=date or t["time"],
            )
            if self.collect and kind == "task_complete":
                final = terra_excerpt(p.get("last_agent_message"), 94)
                if final:
                    t["result"] = final
            return
        text = item.get("message") or item.get("text")
        if not text and isinstance(item.get("content"), list):
            text = " ".join(
                x["text"][:64000]
                for x in item["content"][:4]
                if isinstance(x, dict)
                and x.get("type") in (None, "text", "Text", "input_text", "output_text")
                and isinstance(x.get("text"), str)
            )
        if not isinstance(text, str) or text.startswith("::browser-complete"):
            return
        if item.get("type") in ("user_message", "UserMessage") and self.collect:
            brief = terra_excerpt(text, request=True)
            if brief and not t.get("request"):
                # Preserve the original request fingerprint for existing cached maps.
                extended = terra_excerpt(text, 560, request=True)
                t["intent"] = request_goal(extended)
                focus = PURPOSE.split(extended)
                if len(focus) > 1 and len(focus[-1].split()) >= 3:
                    t["focus"] = terra_excerpt(focus[-1], 84)
                t["request"] = brief
        if item.get("type") in ("user_message", "UserMessage") and not t["action"]:
            t["action"] = category(text)
            t["subject"] = t.get("subject") or task_label(text)
        if item.get("type") in ("agent_message", "AgentMessage") and text:
            if self.collect and any(
                o.get("phase") in ("final", "final_answer") or o.get("channel") == "final"
                for o in (record, p, item)
            ):
                final = terra_excerpt(text, 94)
                if final:
                    t["result"] = final
                return
            if not any(
                o.get("phase") == "commentary" or o.get("channel") == "commentary"
                for o in (record, p, item)
            ):
                return
            action = category(text)
            topic = task_label(text)
            if topic and not t.get("subject"):
                t["subject"] = topic
            label = topic or (action[1] if action else "Progress update")
            if t["progress"] and t["progress"][-1] == dict(time=date, label=label):
                return
            t["updates"] += 1
            if self.collect:
                note = terra_excerpt(text, 94)
                if note:
                    t["result"] = note
                    t.setdefault("notes", []).append([t["updates"], note])
                    del t["notes"][:-24]
            t["progress"].append(dict(time=date, label=label))
            del t["progress"][:-24]
            if not t["action"] and action:
                t["action"] = action
            t["time"] = date or t["time"]


class PendingSessions(ValueError):
    """The index or files changed while a live reader was active."""


class Export:
    def __init__(self, home, selected=(), anonymous=False):
        self.home = home.expanduser().resolve()
        self.root = self.home / "sessions"
        self.selected, self.anonymous = tuple(selected), anonymous
        self.cache, self.meta, self.keys = {}, {}, []
        self.labels = {}
        self.summaries = None
        self.last_scan = -1000

    def files_for(self, key, path):
        if not path.is_absolute() or self.root not in path.resolve().parents:
            return []
        files = set(path.parent.glob("rollout-*-" + key + "*.jsonl"))
        files.add(path)
        accepted = []
        for f in sorted(files):
            if not private_file(f, self.root):
                continue
            sig = (f.stat().st_ino, f.stat().st_dev)
            if f not in self.meta or self.meta[f][0] != sig:
                meta = header(f)
                if not meta:
                    continue
                self.meta[f] = (
                    sig,
                    meta.get("id"),
                    is_agent(meta),
                    meta.get("forked_from_id"),
                    meta.get("forked_from_ordinal_exclusive"),
                )
            if self.meta[f][1:3] == (key, False):
                accepted.append(f)
        return accepted

    def scan(self):
        rows = catalog(self.home, self.selected)
        available = {}
        for key, name, path, pin in rows:
            files = self.files_for(key, path)
            if not files:
                continue
            parent, split = next((self.meta[f][3:] for f in files if self.meta[f][3]), (None, None))
            if not isinstance(parent, str) or not SAFE_ID.fullmatch(parent):
                parent = None
            available[key] = (name, pin, files, parent, split)
        if self.selected:
            if not set(self.selected) <= available.keys():
                raise PendingSessions("A selected conversation is unavailable.")
            keys = list(self.selected)
        else:
            keys = [k for k, v in available.items() if v[1]][:LIMIT] or list(available)[:4]
            # Preserve quiet branches while newer conversations arrive.
            for k in keys:
                if len(keys) >= LIMIT:
                    break
                parent = available[k][3]
                if parent in available and parent not in keys:
                    keys.append(parent)
                for child, v in available.items():
                    if len(keys) < LIMIT and v[3] == k and child not in keys:
                        keys.append(child)
        self.keys = keys
        self.rows = {k: available[k] for k in keys}
        current = {f for k in keys for f in self.rows[k][2]}
        self.cache = {f: x for f, x in self.cache.items() if f in current}
        self.last_scan = time.monotonic()

    def build(self, live=True):
        if not live or time.monotonic() - self.last_scan > 12:
            self.scan()
        raw, shared, partial = {}, {}, {}
        for key, (_, _, files, _, _) in self.rows.items():
            turns = {}
            partial[key] = False
            for f in files:
                if not private_file(f, self.root):
                    raise PendingSessions("A session moved. Try again.")
                log = self.cache.setdefault(f, Log(f, key, self.summaries is not None))
                log.read()
                partial[key] |= log.partial
                for k, t in log.turns.items():
                    if k not in turns or t["time"] >= turns[k]["time"]:
                        turns[k] = t
            # Stable order preserves distinct turns with the same second.
            raw[key] = sorted(turns.items(), key=lambda x: x[1]["start"])
        # Drop only an exact replayed prefix from a declared parent.
        for key, items in raw.items():
            parent, split = self.rows[key][3:]
            n = 0
            for (ka, a), (kb, b) in zip(items, raw.get(parent, [])):
                if (
                    ka != kb
                    or a["start"] != b["start"]
                    or (type(split) is int and (b["ordinal"] or 0) >= split)
                ):
                    break
                n += 1
            shared[key] = n
        own = {k: v[shared[k] :] for k, v in raw.items()}
        threads = []
        sources = {}
        for key, (name, pin, files, parent, split) in self.rows.items():
            if not own[key]:
                continue
            steps = []
            phase = "Explore"
            subject = safe_name(name) if not self.anonymous else ""
            for tid, t in own[key]:
                phase, label = t["action"] or (phase, "Continue work" if steps else "Start project")
                stage = phase
                if not self.anonymous:
                    saved = anchored_label(self.labels, key, tid)
                    if saved:
                        stage, label = saved
                        t["reviewed"] = saved
                    elif t.get("intent") == "Continue work" and steps:
                        stage = steps[-1]["stage"]
                        label = "Continue work"
                    elif t.get("intent") and t["intent"] != "Continue work":
                        stage = label = t["intent"]
                    elif t.get("subject"):
                        stage = label = t["subject"]
                    elif steps and not t["action"]:
                        stage = steps[-1]["stage"]
                    else:
                        verb = {
                            "Explore": "Explore",
                            "Design": "Plan",
                            "Build": "Develop",
                            "Verify": "Check",
                            "Release": "Prepare",
                        }.get(phase, "Review")
                        stage = (verb + " · " + subject) if subject else label
                step = {k: t[k] for k in ("start", "time", "state", "updates") if t[k]}
                if t["progress"]:
                    step["progress"] = t["progress"][:]
                    if self.anonymous:
                        step["progress"] = [dict(event, label="Progress update") for event in t["progress"]]
                steps.append(dict(step, stage=stage, label=label))
            title = (not self.anonymous and safe_name(name)) or "Conversation " + str(len(threads) + 1)
            row = dict(id=pseudonym(key), name=title, turns=steps, pinned=pin, partial=partial[key])
            if parent != key and own.get(parent):
                row["parent"] = pseudonym(parent)
                completed = [
                    i
                    for i, (_, t) in enumerate(own[parent], 1)
                    if type(split) is int and t["endOrdinal"] is not None and t["endOrdinal"] < split
                ]
                overlap = shared[key] - shared[parent]
                if completed:
                    row["after"] = completed[-1]
                elif overlap > 0:
                    row["after"] = overlap
            threads.append(row)
            sources[row["id"]] = own[key]
        if not threads:
            raise PendingSessions(
                "No local conversations found. Start a conversation in Codex and try again."
            )
        if sum(len(t["turns"]) for t in threads) > 12000:
            raise ValueError("This selection is too large. Export fewer conversations.")
        doc = dict(
            taskMap=1,
            generatedBy=VERSION,
            captured=int(time.time()),
            live=live,
            threads=threads,
            skipped=len(own) - len(threads),
        )
        if self.summaries:
            doc["summaries"] = self.summaries.update(threads, sources, doc["captured"])
            # Follow the final cached stage on a bare "continue", even at the daily cap.
            for row in threads:
                covered = row.get("terra", {}).get("covered", 0)
                for i, (_, turn) in enumerate(sources[row["id"]]):
                    if i and i >= covered and turn.get("intent") == "Continue work" and not turn.get("reviewed"):
                        row["turns"][i]["stage"] = row["turns"][i - 1]["stage"]
        return doc


def encoded(doc):
    return json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def file_stat(stat):
    return stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns


def resume_key(path, export, doc):
    """Detect accidental edits and keep distinct selections in separate files."""
    selection = [str(path.resolve()), str(export.home), list(export.selected), export.anonymous]
    return sha256(encoded(selection) + b"\n" + encoded(doc)).hexdigest()


def stopped_map(path, export):
    """Reopen only this export's unmodified, cleanly stopped live file.

    Any changes to this file, including whitespace
    edits or moving a file to a different name, produce a fresh export instead.
    """
    try:
        if not path.is_file() or path.is_symlink():
            return None
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
        with os.fdopen(os.open(str(path), flags), "rb") as f:
            st = os.fstat(f.fileno())
            if st.st_nlink != 1 or st.st_size > 8 * 1024 * 1024:
                return None
            if os.name == "posix" and (st.st_uid != os.getuid() or st.st_mode & 0o077):
                return None
            prefix = encoded(dict(taskMap=1, generatedBy=VERSION))[:-1] + b","
            if f.read(len(prefix)) != prefix:
                return None
            raw = prefix + f.read(st.st_size - len(prefix))
        old = json.loads(raw)
        if old.get("live") is not False or raw != encoded(old):
            return None
        check = old.pop("resume", None)
        if check and check == resume_key(path, export, old):
            return file_stat(st)
    except (OSError, ValueError, AttributeError, RecursionError):
        pass
    return None


def start_export(folder, export, doc):
    if not doc.get("live"):
        raise ValueError("Start live tracking first.")
    stem = "Task Map Live"
    for i in range(1, 1000):
        path = folder / (stem + (" " + str(i) if i > 1 else "") + ".json")
        try:
            previous = stopped_map(path, export)
            return path, write_map(path, doc, previous)
        except FileExistsError:
            continue
    raise ValueError("Could not find a free live filename in the selected folder.")


def write_map(path, doc, previous=None):
    """Replace only the matching export. Never follow an existing link."""
    body = encoded(doc)
    if len(body) > 8 * 1024 * 1024:
        raise ValueError("This map exceeds 8 MB. Export fewer conversations.")
    if previous is None:
        # Exclusive creation protects unrelated files.
        fd = os.open(str(path), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(body)
    else:
        stat = path.lstat()
        if path.is_symlink() or file_stat(stat) != previous:
            raise ValueError("The output file changed outside Task Map. Stopped without overwriting it.")
        fd, tmp = tempfile.mkstemp(prefix=".task-map-", dir=str(path.parent))
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(body)
            os.replace(tmp, str(path))
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)
    return file_stat(path.lstat())


def control_folder(export):
    """Keep the cooperative controls separate from Codex. No PID-based signals."""
    key = sha256(encoded([str(export.home), list(export.selected), export.anonymous])).hexdigest()[:20]
    root = Path.home().resolve() / ".task-map"
    for directory in (root, root / key):
        directory.mkdir(mode=0o700, exist_ok=True)
        st = directory.lstat()
        if (
            not directory.is_dir()
            or directory.is_symlink()
            or (os.name == "posix" and (st.st_uid != os.getuid() or st.st_mode & 0o077))
        ):
            raise ValueError("Task Map needs a private control folder.")
    return root / key


def try_lock(root):
    f = open(root / "live.lock", "a+b")
    try:
        if os.name == "nt":
            import msvcrt

            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        return f
    except OSError:
        f.close()
        return None


def read_status(root):
    try:
        with (root / "status.json").open("rb") as f:
            obj = json.loads(f.read(16384))
            return obj if isinstance(obj, dict) else {}
    except (OSError, ValueError):
        return {}


def running(root):
    handle = try_lock(root)
    if handle is None:
        return True
    handle.close()
    return False


# The build inserts the dashboard as inert, compressed HTML. The feed script
# is constant. Session-derived content is escaped and parsed only as JSON.
BUNDLED_UI = "__BUNDLED_UI__"
POST = "if(parent!==window&&location.hash)parent.postMessage([location.hash.slice(1),document.querySelector('pre').textContent],'*')"
POST_HASH = base64.b64encode(sha256(POST.encode()).digest()).decode()
PULSE_HEADER = (
    '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" '
    f"content=\"default-src 'none'; script-src 'sha256-{POST_HASH}'; connect-src 'none'; base-uri 'none'; form-action 'none'\">"
    "<title>Task Map updates</title><pre hidden>"
).encode()


def atomic(path, body):
    fd, tmp = tempfile.mkstemp(prefix=".task-map-", dir=str(path.parent))
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(body)
        os.replace(tmp, str(path))
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def pulse_bytes(doc):
    body = encoded(doc)
    if len(body) > 8 * 1024 * 1024:
        raise ValueError("The map exceeds the update size limit.")
    return (
        PULSE_HEADER
        + html.escape(body.decode(), quote=False).encode()
        + ("</pre><script>" + POST + "<\x2fscript>").encode()
    )


def publish(root, doc, token):
    output = root / "pulse.html"
    body = pulse_bytes(doc)
    atomic(output, body)
    heartbeat(root, root / "Task Map.html", doc, token, sha256(body).hexdigest())


def verified(root, info):
    try:
        return (
            info.get("live")
            and abs(time.time() - info["updated"]) < 35
            and info.get("output") == str(root / "Task Map.html")
            and info.get("digest") == sha256((root / "pulse.html").read_bytes()).hexdigest()
        )
    except (OSError, ValueError, TypeError, KeyError):
        return False


def open_dashboard(path):
    if sys.platform == "darwin":
        cmd = ["/usr/bin/open", "-g", "-a", "Google Chrome", str(path)]
        result = subprocess.run(cmd, timeout=12, check=False)
        if result.returncode == 0:
            return
    else:
        options = [
            shutil.which(name)
            for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")
        ]
        if os.name == "nt":
            options += [
                str(Path(os.environ[k]) / "Google/Chrome/Application/chrome.exe")
                for k in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA")
                if os.environ.get(k)
            ]
        for browser in options:
            if browser and Path(browser).is_file():
                subprocess.Popen(
                    [browser, path.as_uri()], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
                )
                return
    raise ValueError("Live updates verified. Could not open Chrome automatically.")


def setup(root, args):
    if BUNDLED_UI.startswith("_"):
        raise ValueError("Use the bundled Task Map setup helper.")
    code = Path(__file__).read_bytes()
    stable = root / ("helper-" + sha256(code).hexdigest() + ".py")
    dashboard = root / "Task Map.html"
    ui = zlib.decompress(base64.b64decode(BUNDLED_UI, validate=True))
    if running(root):
        info = read_status(root)
        if info.get("helper") != str(stable) or not verified(root, info):
            # A previous version or an interrupted feed in this exact scope.
            stop(root)
    if not stable.exists() or stable.is_symlink() or stable.read_bytes() != code:
        atomic(stable, code)
    atomic(dashboard, ui)
    for attempt in range(2):
        if not running(root):
            background(root, root, args, stable)
        first = read_status(root)
        for _ in range(90):
            time.sleep(0.2)
            info = read_status(root)
            if not running(root):
                break
            if (
                info.get("helper") == str(stable)
                and info.get("updated", 0) > first.get("updated", 0)
                and verified(root, info)
            ):
                print("Verified live updates. Dashboard " + str(dashboard), flush=True)
                if not args.no_open:
                    open_dashboard(dashboard)
                return
        if running(root) and read_status(root).get("helper") == str(stable):
            stop(root)
    raise ValueError("Could not verify two live updates. Check the local Codex data source.")


def heartbeat(root, output, doc, token, digest=None):
    atomic(
        root / "status.json",
        encoded(
            dict(
                instance=token,
                updated=doc["captured"],
                live=doc["live"],
                output=str(output),
                helper=str(Path(__file__).resolve()),
                digest=digest,
                summaries=doc.get("summaries"),
            )
        ),
    )


def report(root):
    info = read_status(root)
    if not running(root):
        print("Task Map is stopped.")
        return False
    if (
        not info.get("live")
        or abs(time.time() - info["updated"]) > 35
        or (info.get("digest") and not verified(root, info))
    ):
        print("Waiting for an update from the live helper.")
        return False
    print("Live. Last refresh " + str(info["updated"]) + ". Open " + info["output"], flush=True)
    state = info.get("summaries")
    if state:
        print(
            "Terra Medium · {} · {}/{} summarized · {} calls today · {} input, {} output tokens reported.".format(
                state["state"],
                state["covered"],
                state["total"],
                state["calls"],
                state["input"],
                state["output"],
            ),
            flush=True,
        )
        if state["state"] == "unknown":
            print("Automatic summaries resume at local midnight. Live tracking continues.", flush=True)
    return True


def background(root, folder, args, installed=None):
    if running(root):
        report(root)
        return
    opts = {
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
        "close_fds": True,
        "cwd": str(folder),
    }
    if os.name == "nt":
        opts["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP | 0x00000008
    else:
        opts["start_new_session"] = True
    cmd = [
        sys.executable,
        "-I",
        "-B",
        str(installed or Path(__file__).resolve()),
        "--live",
        "--output-dir",
        str(folder),
    ]
    if installed:
        cmd.append("--dashboard")
    if args.anonymous:
        cmd.append("--anonymous")
    for key in args.thread:
        cmd.extend(["--thread", key])
    old = read_status(root).get("instance")
    child = subprocess.Popen(cmd, **opts)
    for _ in range(300):
        info = read_status(root)
        if info.get("instance") != old and info.get("live") and report(root):
            return
        if child.poll() is not None:
            if running(root) and report(root):
                return
            raise ValueError(
                "The live helper could not start. Check local sessions and write access to the chosen folder."
            )
        time.sleep(0.1)
    print("Still starting. Verify with --status before connecting.")


def stop(root):
    if not running(root):
        print("Task Map is already stopped.")
        return
    token = read_status(root).get("instance", "")
    if not re.fullmatch("[a-f0-9]{32}", token):
        raise ValueError("The helper is starting. Check its status and try again.")
    (root / ("stop-" + token)).touch(mode=0o600)
    for _ in range(120):
        if not running(root):
            print("Live updates stopped.")
            return
        time.sleep(0.1)
    raise ValueError("Stop requested. Verify with --status.")


def stream(root, folder, export, dashboard=False):
    lock = try_lock(root)
    if lock is None:
        report(root)
        return
    with lock:
        token = os.urandom(16).hex()
        request = root / ("stop-" + token)
        if dashboard and not export.anonymous:
            export.labels = label_cache(root)
            export.summaries = SummaryService(root, atomic, try_lock)
        doc = export.build(True)
        if dashboard:
            publish(root, doc, token)
        else:
            output, previous = start_export(folder, export, doc)
            heartbeat(root, output, doc, token)
        print("Live. Keep the map private.", flush=True)
        last = time.monotonic() - (10 if dashboard else 0)
        try:
            while not request.exists():
                time.sleep(3)
                if request.exists():
                    break
                try:
                    new = export.build(True)
                except (sqlite3.OperationalError, FileNotFoundError, PendingSessions):
                    # Leave the last good view intact, but never signal a fresh
                    # heartbeat while the underlying index is unavailable.
                    export.last_scan = -1000
                    continue
                if (
                    new["threads"] != doc["threads"]
                    or new["skipped"] != doc["skipped"]
                    or new.get("summaries") != doc.get("summaries")
                    or time.monotonic() - last > 11
                ):
                    if dashboard:
                        publish(root, new, token)
                    else:
                        previous = write_map(output, new, previous)
                        heartbeat(root, output, new, token)
                    last = time.monotonic()
                    doc = new
        except KeyboardInterrupt:
            pass
        finally:
            if export.summaries:
                export.summaries.close()
            if request.exists():
                request.unlink()
            doc.update(live=False, captured=int(time.time()))
            if dashboard:
                publish(root, doc, token)
            else:
                doc["resume"] = resume_key(output, export, doc)
                write_map(output, doc, previous)
                heartbeat(root, output, doc, token)
            print("Live updates stopped.")


def uninstall(root, erase_cache=False):
    """Only remove recognized Task Map files in this one private scope."""
    current = Path(__file__).absolute()
    if current.name.startswith("helper-") and current.parent != root:
        raise ValueError("This helper belongs to a different Task Map. Check CODEX_HOME.")
    stop(root)
    lock = try_lock(root)
    if lock is None:
        raise ValueError("Tracking restarted. Stop it before uninstalling.")
    with lock:
        files = []
        names = ["pulse.html", "Task Map.html", "status.json", "pause-terra"]
        if erase_cache:
            names += ["terra-cache.json", "terra-goals-v2.json"]
        for path in root.iterdir():
            helper = re.fullmatch(r"helper-([0-9a-f]{64})[.]py", path.name)
            if not helper and path.name not in names:
                continue
            if not private_file(path, root) or path.stat().st_nlink != 1:
                raise ValueError("Unexpected file in the installation. No files removed.")
            if helper and sha256(path.read_bytes()).hexdigest() != helper[1]:
                raise ValueError("A helper was modified. No files removed.")
            files.append(path)
        for path in sorted(files, key=lambda p: p == current):
            path.unlink()
    print("Task Map uninstalled. " + ("Cached summaries erased." if erase_cache else "Cached summaries preserved."))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--anonymous", action="store_true", help="Omit thread titles")
    parser.add_argument("--thread", action="append", default=[], help="Limit to a local thread ID")
    parser.add_argument(
        "--output-dir", type=Path, help="An existing private local folder for the live file"
    )
    parser.add_argument("--no-open", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--dashboard", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--erase-cache", action="store_true", help="Also erase cached summaries with --uninstall")
    mode = parser.add_mutually_exclusive_group(required=True)
    for flag, help_text in (
        ("setup", "Prepare and verify a live dashboard in Chrome with automatic Terra Medium summaries"),
        ("uninstall", "Stop and remove this dashboard and its installed helpers"),
        ("pause-summaries", "Pause new Terra requests without stopping live tracking"),
        ("resume-summaries", "Resume automatic Terra Medium summaries"),
        ("start", "Start live tracking"),
        ("stop", "Stop live tracking"),
        ("status", "Check the last update"),
        ("live", "Run a foreground session"),
    ):
        mode.add_argument("--" + flag, action="store_true", help=help_text)
    args = parser.parse_args()
    if args.erase_cache and not args.uninstall:
        parser.error("--erase-cache requires --uninstall")
    if len(args.thread) > LIMIT or len(set(args.thread)) != len(args.thread):
        raise ValueError("Choose up to 12 distinct threads.")
    home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
    export = Export(home, args.thread, args.anonymous)
    root = control_folder(export)
    if args.uninstall:
        return uninstall(root, args.erase_cache)
    flag = root / "pause-terra"
    if args.pause_summaries:
        atomic(flag, b"")
        print("New Terra Medium requests paused. Live tracking is unchanged.")
        return
    if args.resume_summaries:
        if flag.exists():
            flag.unlink()
        print("Terra Medium resumes on the next live refresh, subject to usage limits.")
        return
    if args.stop:
        return stop(root)
    if args.status:
        return report(root)
    os.environ["CODEX_HOME"] = str(export.home)
    if args.setup:
        if export.home in root.parents or export.home == root:
            raise ValueError("The private dashboard must be outside Codex data.")
        return setup(root, args)
    folder = (args.output_dir or Path(__file__).parent).expanduser().resolve()
    if not folder.is_dir() or folder == export.home or export.home in folder.parents:
        raise ValueError("Choose a local folder outside Codex data for Task Map Live.json.")
    if args.start:
        return background(root, folder, args)
    return stream(root, folder, export, args.dashboard)


if __name__ == "__main__":
    try:
        main()
    except (OSError, sqlite3.Error):
        sys.exit(
            "Cannot open the local Codex index or export file. Check read access to Codex and write access to the chosen location."
        )
    except ValueError as e:
        sys.exit(str(e))
