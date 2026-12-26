"""Small synthetic checks for the portable map writer. Never open real sessions."""
from pathlib import Path
import json
import os
import signal
import sqlite3
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import task_map_export as app


def record(kind, payload, ordinal=0):
    entry = dict(type=kind, timestamp="2026-06-01T00:00:00.147Z", ordinal=ordinal, payload=payload)
    return json.dumps(entry, separators=(",", ":")) + "\n"


def start(key, ordinal):
    return (
        record("event_msg", dict(type="task_started", turn_id=key), ordinal)
        + record("event_msg", dict(type="user_message", message="Build private sentinel"), ordinal + 1)
        + record(
            "event_msg",
            dict(type="agent_message", phase="commentary", message="Testing private sentinel"),
            ordinal + 2,
        )
    )


def end(key, ordinal):
    return record(
        "event_msg", dict(type="task_complete", turn_id=key, last_agent_message="private sentinel"), ordinal
    )


def setup(base):
    home = base / "settings"
    root = home / "sessions" / "2026" / "06" / "01"
    root.mkdir(parents=True)
    (base / "Downloads").mkdir()
    db = sqlite3.connect(str(home / "state_1.sqlite"))
    db.executescript(
        """
    CREATE TABLE threads(id text,rollout_path text, name text, updated_at int,
                         archived int, agent_path text, thread_section_id text);
    CREATE TABLE thread_sections(id text,name text);
    INSERT INTO thread_sections VALUES ('pin','Pinned');
    """
    )

    def add(name, key, session):
        path = root / ("rollout-2026-06-01T" + name + "-" + key + ".jsonl")
        path.write_text(session)
        return path

    key = "main-secret-id"
    base_meta = record("session_meta", dict(id=key))
    turns = [start(str(n), n * 100) + end(str(n), n * 100 + 90) for n in range(1, 71)]
    add("01", key, base_meta + "".join(turns[:8]))
    main = add("02", key, base_meta + "".join(turns[8:]))
    child = "branch-secret-id"
    inherited = "".join(turns[:69])
    fork = record("session_meta", dict(id=child, forked_from_id=key, forked_from_ordinal_exclusive=7000))
    ignored = record(
        "event_msg",
        dict(
            type="agent_message", phase="commentary", channel="analysis", message="Compare private sentinel"
        ),
    )
    ignored += record(
        "event_msg",
        dict(type="agent_message", phase="commentary", recipient="tools", message="Fix private sentinel"),
    )
    ignored += record("response_item", dict(type="function_call_output", output="private sentinel"))
    branch = add(
        "04",
        child,
        fork
        + inherited
        + "".join(
            start("x" + str(n), 8000 + n * 100) + end("x" + str(n), 8090 + n * 100) for n in range(1, 10)
        )
        + start("x10", 9000)
        + ignored,
    )
    private = add("03", "unrelated", record("session_meta", dict(id="unrelated")) + turns[0])
    db.executemany(
        "INSERT INTO threads VALUES (?,?,?,?,0,NULL,?)",
        [
            (key, str(main), "Travel guide", 3, "pin"),
            (child, str(branch), "/private/sentinel", 1, None),
            ("unrelated", str(private), "Unrelated project", 2, None),
        ],
    )
    db.commit()
    db.close()
    return home, branch


def check(data):
    assert data["taskMap"] == 1 and len(data["threads"]) == 2
    main, branch = data["threads"]
    assert main["pinned"] and not branch["pinned"] and main["name"] == "Travel guide"
    assert len(main["turns"]) == 70 and len(branch["turns"]) == 10
    assert branch["parent"] == main["id"] and branch["after"] == 69
    assert branch["turns"][-1]["updates"] == 1
    assert branch["turns"][-1]["progress"][-1]["label"] == "Run checks"
    assert branch["name"] == "Conversation 2"
    assert all(
        w not in json.dumps(data) for w in ["sentinel", "secret-id", "/private", "Unrelated", 'type":']
    )


def wait_doc(proc, path, condition):
    until = time.monotonic() + 15
    while time.monotonic() < until and proc.poll() is None:
        if path.exists():
            try:
                obj = json.loads(path.read_text())
                if condition(obj):
                    return obj
            except ValueError:
                pass
        time.sleep(0.15)
    raise AssertionError("No expected snapshot, exit " + str(proc.poll()))


def run():
    with tempfile.TemporaryDirectory() as folder:
        base = Path(folder).resolve()
        home, branch = setup(base)
        output = base / "Downloads" / "Task Map.json"
        assert app.stamp("2026-06-01T00:00:00.1478Z") == app.stamp("2026-06-01T00:00:00Z") > 0
        a = app.Export(home)
        doc = a.build(True)
        check(doc)
        assert app.task_label("Check route data for private sentinel") == "Check route data"
        assert app.task_label("Design trail markers") == "Design trail markers"
        assert app.task_label("Fix the sidebar") == "Fix step sidebar"
        assert app.task_label("Build private sentinel") is None
        assert doc["threads"][0]["turns"][0]["stage"] == "Develop · Travel guide"
        key = app.sha256(app.encoded(["main-secret-id", "1"])).hexdigest()
        a.labels = {key: ["Explore trail routes", "Check route data"]}
        changed = a.build(True)["threads"][0]["turns"]
        assert changed[0]["stage"] == "Explore trail routes" and changed[0]["label"] == "Check route data"
        assert changed[1]["stage"] != "Explore trail routes"
        a.labels = {}
        assert app.Export(home, anonymous=True).build()["threads"][0]["name"] == "Conversation 1"
        assert doc["threads"][1]["turns"][-1]["state"] == "open"
        token = app.write_map(output, doc)
        if os.name != "nt":
            assert output.stat().st_mode & 0o077 == 0
        try:
            app.write_map(output, {})
            raise AssertionError("Overwrote an existing file")
        except FileExistsError:
            pass
        output.write_text("keep my changes")
        try:
            app.write_map(output, doc, token)
            raise AssertionError("Overwrote an external change")
        except ValueError:
            pass
        assert output.read_text() == "keep my changes"
        print(
            "70 + 10, 69 split, continuation, redaction, pin scope and overwrite protection passed.",
            flush=True,
        )
        if os.name == "nt":
            return
        proc = subprocess.Popen(
            [sys.executable, "-I", "-B", app.__file__, "--live", "--output-dir", str(output.parent)],
            env=dict(os.environ, HOME=folder, CODEX_HOME=str(home)),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        live = output.with_name("Task Map Live.json")
        try:
            check(wait_doc(proc, live, lambda x: x.get("live")))
            with branch.open("a") as out:
                row = end("x10", 9090)
                out.write(row[:-4])
                out.flush()
                assert a.build(True)["threads"][-1]["turns"][-1]["state"] == "open"
                out.write(row[-4:])
            check(wait_doc(proc, live, lambda x: x["threads"][-1]["turns"][-1]["state"] == "done"))
            proc.send_signal(signal.SIGINT)
            out, err = proc.communicate(timeout=5)
            assert proc.returncode == 0 and not err and b"Live updates stopped" in out
            assert json.loads(live.read_text())["live"] is False
            assert output.read_text() == "keep my changes"
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=5)
        print("Real foreground helper, split write, refresh and Ctrl+C passed.")
        assert app.stopped_map(live, a)
        assert app.stopped_map(live, app.Export(home, anonymous=True)) is None
        proc = subprocess.Popen(
            [sys.executable, "-I", "-B", app.__file__, "--live", "--output-dir", str(output.parent)],
            env=dict(os.environ, HOME=folder, CODEX_HOME=str(home)),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        try:
            check(wait_doc(proc, live, lambda x: x.get("live")))
            assert not output.with_name("Task Map Live 2.json").exists()
            assert app.stopped_map(live, a) is None
            proc.send_signal(signal.SIGINT)
            out, err = proc.communicate(timeout=5)
            assert proc.returncode == 0 and not err
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=5)
        assert app.stopped_map(live, a)
        # Simulate a redirected download and a fresh Codex invocation.
        custom = base / "Custom folder with spaces"
        custom.mkdir()
        script = custom / "Unique helper.py"
        script.write_bytes(Path(app.__file__).read_bytes())

        def control(op):
            return subprocess.check_output(
                [sys.executable, "-I", "-B", str(script), op],
                env=dict(os.environ, HOME=folder, CODEX_HOME=str(home)),
                timeout=40,
            ).decode()

        try:
            result = control("--start")
            target = custom / "Task Map Live.json"
            assert str(target) in result and json.loads(target.read_text())["live"]
            assert str(target) in control("--start") and not (custom / "Task Map Live 2.json").exists()
            first = control("--status")
            assert "Live." in first
            with branch.open("a") as f:
                f.write(start("x11", 9100))
            until = time.monotonic() + 10
            while time.monotonic() < until and first == control("--status"):
                time.sleep(0.25)
            assert first != control("--status")
            assert len(json.loads(target.read_bytes())["threads"][1]["turns"]) == 11
        finally:
            control("--stop")
        assert "stopped" in control("--status") and not json.loads(target.read_bytes())["live"]
        print("Background start, deduplication, live change, actual folder and cooperative stop passed.")
        edited = live.read_bytes() + b" "
        live.write_bytes(edited)
        assert app.stopped_map(live, a) is None
        other, token = app.start_export(live.parent, a, a.build(True))
        assert other.name == "Task Map Live 2.json"
        assert live.read_bytes() == edited and output.read_text() == "keep my changes"
        print("Same-file restart and separate outputs for edited or unrelated maps passed.")


if __name__ == "__main__":
    run()
