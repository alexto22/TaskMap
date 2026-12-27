"""Offline checks of automatic Terra summaries. No installed account or real conversations."""
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from datetime import datetime

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import task_map_export as app
import task_map_terra as t
from exporter import record, setup


def answer(end=2, stage="Prepare trail maps", step="Draw the trails"):
    return json.dumps(
        dict(
            goal="Create a hiking guide",
            next="Check a second device",
            stages=[
                dict(title=stage, summary="Drew three hiking routes.", steps=[dict(end=end, label=step)])
            ],
            updates=[],
        )
    )


def turns(n):
    return [
        (
            "id-" + str(i),
            dict(
                state="done",
                start=i,
                time=i + 1,
                updates=0,
                request="Choose walking route " + str(i),
                result="Found a scenic loop",
            ),
        )
        for i in range(1, n + 1)
    ]


class Client:
    def __init__(self, fn):
        self.fn = fn
        self.sent = False
        self.usage = (175, 60)
        self.closed = False

    def run(self, prompt):
        self.sent = True
        return self.fn(self, prompt)

    def cancel(self):
        self.closed = True


class ServiceTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.base = Path(folder.name).resolve()
        self.root = self.base / "private"
        self.root.mkdir()
        self.items = turns(2)
        self.now = int(datetime.now().replace(hour=10, minute=0, second=0).timestamp())
        self.calls = []
        self.custom = None
        self.manager = self.start()
        env = patch.dict(os.environ, {"TASK_MAP_DISABLE_AUTO": ""})
        env.start()
        self.addCleanup(env.stop)

    def start(self, root=None):
        def run(client, prompt):
            self.calls.append(prompt)
            if self.custom:
                return self.custom(client, prompt)
            data = json.loads(prompt.split("\n")[-1])
            return answer(data["turns"][-1][0])

        m = t.SummaryService(root or self.root, app.atomic, app.try_lock, lambda: Client(run))
        self.addCleanup(m.close)
        return m

    def tick(self, elapsed=0, m=None):
        m = m or self.manager
        self.now += elapsed
        self.row = dict(
            id="p1", pinned=True, turns=[dict(stage="Interim", label="Interim") for _ in self.items]
        )
        self.stats = m.update([self.row], {"p1": self.items}, self.now)
        if m.running:
            m.running["worker"].join(1)
        return self.stats["state"]

    def test_auto_cache_delta(self):
        self.assertEqual(self.tick(), "working")
        self.assertEqual(self.tick(3), "current")
        self.assertEqual(self.row["goal"], "Create a hiking guide")
        self.assertEqual(self.row["next"], "Check a second device")
        self.assertEqual(self.row["turns"][0]["stage"], "Prepare trail maps")
        self.assertEqual(self.row["turns"][1]["caption"], "Drew three hiking routes.")
        self.assertNotIn("walking route", self.manager.path.read_text())
        self.assertEqual((self.stats["input"], self.stats["output"]), (175, 60))
        self.manager = self.start()
        for _ in range(20):
            self.assertEqual(self.tick(61), "current")
        self.assertEqual(len(self.calls), 1)
        self.items += turns(3)[-1:]
        self.assertEqual(self.tick(), "working")
        self.assertNotIn("walking route 1", self.calls[-1])
        self.assertIn("walking route 3", self.calls[-1])
        self.assertEqual(self.tick(3), "current")
        self.assertEqual(self.row["terra"]["covered"], 3)
        self.assertEqual(len(self.calls), 2)

    def test_ongoing_turn_and_pause(self):
        self.items = turns(1)
        self.items[0][1].update(state="open", result="")
        self.assertEqual(self.tick(), "waiting")
        self.items[0][1].update(updates=1, result="Counting stops")
        self.manager.paused.touch()
        self.assertEqual(self.tick(), "paused")
        self.manager.paused.unlink()
        self.assertEqual(self.tick(), "working")
        self.assertEqual(self.tick(3), "current")
        self.items[0][1].update(updates=2, result="Inspecting a stop")
        self.assertEqual(self.tick(700), "waiting")
        self.assertEqual(self.row["turns"][0]["stage"], "Prepare trail maps")
        self.assertNotIn("next", self.row)
        self.items[0][1].update(state="done")
        self.assertEqual(self.tick(), "working")
        self.assertEqual(self.tick(3), "current")

    def test_finish_only_updates_last_turn_of_combined_step(self):
        self.items = turns(90)
        self.items[-1][1].update(state="open")
        self.tick()
        self.assertEqual(self.tick(3), "current")
        self.items[-1][1].update(state="done")
        self.assertEqual(self.tick(700), "working")
        payload = json.loads(self.calls[-1].split("\n")[-1])
        self.assertEqual([r[0] for r in payload["turns"]], [90])
        self.assertEqual(self.tick(3), "current")
        self.assertEqual(self.row["terra"]["covered"], 90)
        self.assertEqual(len(self.manager.records["p1"]["groups"]), 1)

    def test_reviewed_boundary(self):
        self.items[0][1]["reviewed"] = ["Reviewed route", "Review trail markers"]
        self.tick()
        self.tick(3)
        self.assertNotIn("walking route 1", self.calls[0])
        self.assertEqual(self.row["turns"][0]["stage"], "Interim")
        self.assertEqual(self.row["turns"][1]["stage"], "Prepare trail maps")

    def test_reviewed_stage_boundaries_and_captions(self):
        self.items = turns(140)
        for i, (_, item) in enumerate(self.items):
            item["reviewed"] = ["Map area " + str(i // 20 + 1), "Check trail " + str(i + 1)]
        marks = t._snapshot(self.items)
        job = t._prepare(dict(id="p1"), self.items, marks, None)
        keys = ["s" + str(i) for i in range(1, 8)]
        self.assertEqual(t._schema(job)["properties"]["captions"]["required"], keys)
        self.assertNotIn("scenic loop", job["prompt"])
        self.assertNotIn("Choose walking", job["prompt"])
        captions = {k: "Check trail markers in area " + str(i) for i, k in enumerate(keys, 1)}
        with self.assertRaises(ValueError):
            t._decode(job, json.dumps(dict(goal="Check trail markers", captions={"s1": "Partial caption"})))
        self.custom = lambda client, prompt: json.dumps(
            dict(goal="Map trails in seven areas", captions=captions)
        )
        self.assertEqual(self.tick(), "working")
        self.assertEqual(self.tick(3), "current")
        self.assertEqual(
            [i for i, r in enumerate(self.row["turns"], 1) if r.get("caption")], list(range(20, 141, 20))
        )
        self.assertEqual(self.row["turns"][-1]["caption"], captions["s7"])
        self.assertEqual(self.row["terra"]["covered"], 140)
        self.manager = self.start()
        self.assertIsNone(t._prepare(dict(id="p1"), self.items, marks, self.manager.records["p1"]))
        self.assertEqual(self.tick(900), "current")
        self.assertEqual(len(self.calls), 1)

    def test_matching_progress_survives_a_new_update_and_a_new_turn(self):
        self.items = turns(1)
        t1 = self.items[0][1]
        t1.update(state="open", updates=1, notes=[[1, "Inspect elevation data"]])

        def with_updates(client, prompt):
            obj = json.loads(answer(1))
            obj["updates"] = [dict(index=1, label="Compare elevations")]
            return json.dumps(obj)

        self.custom = with_updates
        self.tick()
        self.tick(3)
        t1.update(updates=2)
        t1["notes"].append([2, "Inspect public routes"])
        self.assertEqual(self.tick(4), "waiting")
        self.assertEqual(self.stats["covered"], 1)
        self.assertEqual(self.stats["pending"], 1)
        self.assertTrue(self.row["turns"][0]["earlier"])
        self.assertIn("Drew", self.row["turns"][0]["caption"])
        self.assertNotIn("next", self.row)
        self.custom = None
        t1.update(state="done")
        self.items += turns(2)[-1:]
        self.assertEqual(self.tick(700), "working")
        self.assertNotIn("Inspect elevation data", self.calls[-1])
        self.assertEqual(self.tick(2), "current")
        self.manager = self.start()
        entry = self.manager.records["p1"]
        self.assertNotIn("Inspect elevation data", self.manager.path.read_text())
        event = {"time": 1, "label": "Interim"}
        row = dict(turns=[dict(progress=[event, event], updates=2), dict()])
        t._apply(row, self.items, t._snapshot(self.items), entry)
        self.assertEqual(row["turns"][0]["progress"][0]["label"], "Compare elevations")
        self.assertEqual(event["label"], "Interim")
        t1["notes"][0][1] = "Different message"
        row["turns"][0]["progress"] = [event, event]
        t._apply(row, self.items, t._snapshot(self.items), entry)
        self.assertEqual(row["turns"][0]["progress"][0]["label"], "Interim")

    def test_typed_response_uses_only_real_turns(self):
        job = t._prepare(dict(id="p1"), self.items, t._snapshot(self.items), None)
        schema = t._schema(job)
        self.assertNotIn("updates", schema["properties"])

        def fields(schema):
            self.assertFalse(schema["additionalProperties"])
            self.assertEqual(schema["required"], list(schema["properties"]))
            return schema["properties"]

        self.assertEqual(
            fields(fields(fields(schema)["stages"]["items"])["steps"]["items"])["end"]["enum"], [1, 2]
        )
        self.items[-1][1].update(updates=13, notes=[[7, "Label routes"], [13, "Test routes"]])
        job = t._prepare(dict(id="p1"), self.items, t._snapshot(self.items), None)
        self.assertEqual(fields(fields(t._schema(job))["updates"]["items"])["index"]["enum"], [7, 13])
        wrong = json.loads(answer())
        wrong["updates"] = [dict(index=1, label="Unknown message")]
        with self.assertRaises(ValueError):
            t._decode(job, json.dumps(wrong))

    def test_roll_back_inflight(self):
        self.tick()
        self.items[-1][1].update(request="A different task")
        self.tick(3)
        self.assertNotIn("terra", self.row)
        self.assertNotIn("p1", self.manager.records)
        self.assertEqual(self.stats["calls"], 1)

    def test_no_daily_caps_and_shared_lock(self):
        self.manager.ledger.write_text(json.dumps([dict(at=self.now - 90, input=1000, output=10)] * 8))
        self.assertEqual(self.tick(), "working")
        second = self.base / "another"
        second.mkdir()
        self.assertNotEqual(self.tick(m=self.start(second)), "working")
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.tick(3), "current")
        self.assertEqual(self.stats["calls"], 9)
        self.assertGreater(self.stats["input"], 8000)

    def test_ignore_old_cache_then_reuse_fresh_result(self):
        self.tick()
        self.tick(3)
        self.manager.path.rename(self.root / "terra-cache.json")
        self.manager = self.start()
        self.assertEqual(self.tick(61), "working")
        self.assertEqual(self.tick(3), "current")
        self.manager = self.start()
        self.assertEqual(self.tick(61), "current")
        self.assertEqual(len(self.calls), 2)

    def test_missing_usage_stops_more_requests(self):
        def missing(client, prompt):
            client.usage = None
            return answer()

        self.custom = missing
        self.tick()
        self.tick(3)
        self.items = turns(3)
        self.assertEqual(self.tick(701), "unknown")
        self.assertEqual(len(self.calls), 1)

    def test_timeout_is_visible_and_resets_at_midnight(self):
        def timeout(client, prompt):
            client.usage = None
            raise t.TerraUnavailable("interrupted")

        self.custom = timeout
        midnight = int(datetime.fromtimestamp(self.now).replace(hour=0).timestamp())
        self.now = midnight - 120
        self.assertEqual(self.tick(), "working")
        self.assertEqual(self.tick(3), "unknown")
        self.assertEqual(self.stats["unreported"], 1)
        self.assertEqual(self.tick(87), "unknown")
        self.assertEqual(len(self.calls), 1)
        self.custom = None
        self.assertEqual(self.tick(30), "working")
        self.assertEqual(self.tick(3), "current")
        self.assertEqual(self.stats["calls"], 1)
        self.assertEqual(self.stats["unreported"], 0)
        self.assertEqual(len(self.calls), 2)

    def test_unseen_conversation_first_after_a_failed_day(self):
        self.manager.ledger.write_text(json.dumps([dict(at=self.now - 86400, scope=t._stamp("p1"))]))
        rows = [dict(id=key, pinned=True, turns=[{}]) for key in ("p1", "p2")]
        self.manager.update(rows, {r["id"]: turns(1) for r in rows}, self.now)
        self.assertEqual(self.manager.running["id"], "p2")
        self.manager.running["worker"].join(1)
        self.manager.update(rows, {r["id"]: turns(1) for r in rows}, self.now + 3)
        self.assertEqual(len(self.calls), 1)

    def test_invalid_summary_and_malformed_storage(self):
        self.custom = lambda client, prompt: answer(17)
        self.tick()
        self.tick(3)
        self.assertEqual(self.tick(70), "invalid")
        self.assertNotIn("terra", self.row)
        self.manager.path.write_text("broken")
        self.manager = self.start()
        self.assertEqual(self.tick(3601), "storage")
        self.assertEqual(self.manager.path.read_text(), "broken")
        self.assertEqual(len(self.calls), 1)

    def test_no_login_no_charge(self):
        def fail(client, prompt):
            client.usage = None
            client.sent = False
            raise t.TerraUnavailable("login")

        self.custom = fail
        self.tick()
        self.assertEqual(self.tick(3), "login")
        self.assertEqual(self.stats["calls"], 0)
        self.assertEqual(self.tick(600), "login")
        self.assertEqual(len(self.calls), 1)

    def test_real_parser_with_visible_and_hidden_events(self):
        home, branch = setup(self.base)
        # Exercise rejection via the credential filter on the synthetic fixture.
        for file in home.rglob("*.jsonl"):
            file.write_text(file.read_text().replace("private sentinel", "password sentinel"))
        activity = lambda **kw: record(
            "event_msg",
            dict(
                type="item_completed",
                item=dict(
                    type="AgentMessage",
                    phase="commentary",
                    content=[dict(type="Text", text="Inspect route markers")],
                    **kw,
                ),
            ),
        )
        with branch.open("a") as f:
            f.write(
                record(
                    "event_msg",
                    dict(
                        type="item_completed",
                        item=dict(
                            type="UserMessage",
                            content=[
                                dict(
                                    type="text",
                                    text="# Files mentioned by the user:\nprivate file\n## My request:\nDraw three trails",
                                )
                            ],
                        ),
                    ),
                )
            )
            f.write(activity())
            for key, val in [("recipient", "tools"), ("channel", "analysis"), ("role", "developer")]:
                f.write(activity(**{key: val}).replace("Inspect route markers", "hidden sentinel"))
            f.write(
                record(
                    "event_msg",
                    dict(type="agent_message", phase="commentary", message="Password sensitive"),
                )
            )
            f.write(
                record(
                    "event_msg",
                    dict(type="task_complete", turn_id="x10", last_agent_message="Marked three routes"),
                )
            )
        x = app.Export(home, selected=("main-secret-id", "branch-secret-id"))
        x.summaries = self.manager
        # Only the branch contains eligible evidence. Parent and shared prefix are omitted.
        d = x.build()
        self.assertTrue(self.manager.running)
        self.manager.running["worker"].join(1)
        d = x.build()
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(d["threads"][1]["after"], 69)
        self.assertEqual(len(d["threads"][1]["turns"]), 10)
        self.assertEqual(d["threads"][1]["terra"]["covered"], 10)
        self.assertNotIn("Draw three trails", json.dumps(d))
        self.assertIn("Inspect route markers", self.calls[0])
        self.assertIn("Marked three routes", self.calls[0])
        self.assertIn("Draw three trails", self.calls[0])
        for text in ["sentinel", "private file", "sensitive", "secret-id", "tool-only", "rollout-"]:
            self.assertNotIn(text, self.calls[0])


class BundleTest(unittest.TestCase):
    def test_fresh_dashboard_starts_terra_without_extra_flags(self):
        """Drive the real bundled loop. Only the account transport is a stub."""
        import build
        import html
        import runpy

        code = (Path(__file__).resolve().parents[1] / "dist/index.html").read_bytes()
        helper = code.split(b'id="mapExporter">')[1].split(b"</script>")[0]
        self.assertEqual(helper, build.bundled_helper().encode())
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp).resolve()
            home, branch = setup(base)
            script = base / "TaskMap.py"
            script.write_bytes(helper)
            ns = runpy.run_path(str(script))
            export = ns["Export"](home)
            root = base / "blank"
            root.mkdir()
            touched = []
            results = []

            def fake(client, prompt):
                client.sent = True
                client.usage = (260, 110)
                props = client.schema["properties"]
                ends = props["stages"]["items"]["properties"]["steps"]["items"]["properties"]["end"]["enum"]
                touched.append(ends)
                return answer(ends[-1])

            def poll(_):
                worker = export.summaries.running
                if worker:
                    worker["worker"].join(1)
                if len(touched) > 1:
                    raise AssertionError("Unexpected extra request")
                status = app.read_status(root)
                results.append(status["summaries"])
                if results[-1]["covered"] or len(results) > 4:
                    (root / ("stop-" + status["instance"])).touch()

            with patch.dict(os.environ, {"TASK_MAP_DISABLE_AUTO": ""}), patch.object(
                ns["TerraRequest"], "run", fake
            ), patch.object(ns["time"], "sleep", poll):
                ns["stream"](root, root, export, dashboard=True)
            self.assertEqual(len(touched), 1)
            self.assertEqual(touched[0][-1], 70)
            self.assertEqual(results[0]["state"], "working")
            self.assertEqual(results[-1]["covered"], 1)
            self.assertEqual(results[-1]["input"], 260)
            self.assertEqual(results[-1]["output"], 110)
            pulse = (root / "pulse.html").read_text()
            self.assertNotIn("sentinel", pulse)
            doc = json.loads(html.unescape(pulse.split("<pre hidden>")[1].split("</pre>")[0]))
            main, child = doc["threads"]
            self.assertEqual(main["turns"][0]["stage"], "Prepare trail maps")
            self.assertEqual(main["turns"][-1]["caption"], "Drew three hiking routes.")
            self.assertEqual(child["after"], 69)
            self.assertEqual(len(child["turns"]), 10)
            self.assertNotIn("terra", child)
            self.assertFalse((root / "labels.json").exists())
            self.assertTrue((root / "terra-goals-v2.json").is_file())


class ValidationTest(unittest.TestCase):
    def test_goals_before_activity(self):
        for request, goal in [
            ("Check data so that we can reduce false positives", "Reduce false positives"),
            ("Check data for duplicate rows", "Identify duplicate records"),
            ("Check live tracking after the window is closed", "Verify background updates"),
            ("Check data for a blind test of returns against the index", "Test returns against the market"),
            ("Make summaries capture the actual intention", "Make summaries reflect user goals"),
            ("Check data", None),
            ("Yes, remove the sidebar", None),
            ("Continue", "Continue work"),
        ]:
            self.assertEqual(app.request_goal(request), goal)

    def test_goal_context_in_delta(self):
        xs = turns(2)
        marks = t._snapshot(xs)
        first = t._prepare(dict(id="p1"), xs, marks, None)
        record = t._merge(first, t._decode(first, answer()), 42)
        xs += turns(3)[-1:]
        xs[-1][1].update(request="Check data", focus="reduce false positives")
        job = t._prepare(dict(id="p1"), xs, t._snapshot(xs), record)
        data = json.loads(job["prompt"].splitlines()[-1])
        self.assertEqual(data["recent"], ["Draw the trails"])
        self.assertEqual(data["prior"][0], "Create a hiking guide")
        self.assertIn("reduce false positives", data["turns"][0][1])
        self.assertEqual(job["allowed"], {3})

    def test_long_thread_and_bad_boundaries(self):
        xs = turns(900)
        job = t._prepare(dict(id="p1"), xs, t._snapshot(xs), None)
        self.assertLessEqual(len(job["prompt"].encode()), t.MAX_PROMPT)
        self.assertEqual(len(job["allowed"]), 16)
        self.assertTrue({1, 898, 899, 900} <= job["allowed"])
        t._decode(job, answer(900))
        for text in [
            answer(2),
            answer(900, "Explore"),
            answer(900, "<script>"),
            answer(900, "https://example.invalid"),
            answer(900, "Call user@example.org"),
            answer(900, "###", "Verify"),
            '{"goal":"Not a valid response"}',
        ]:
            with self.assertRaises(ValueError):
                t._decode(job, text)

    def test_excerpts(self):
        for text in [
            "# AGENTS.md instructions\nSkip this",
            "<appshot>Content",
            "secret goes here",
            "https://example.invalid/log",
            "Read /private/project/a",
            "user@example.org",
            "my api key is missing",
            "::browser-complete",
            "A verylongwordwithmanyletters12345678912345",
            "C:\\path\\file",
        ]:
            self.assertFalse(t.terra_excerpt(text, request=True))
        self.assertEqual(t.terra_excerpt("Review these trails"), "Review these trails")

    def test_resolved_account_provider_model_effort_and_tools(self):
        for bad in ["account", "provider", "model", "effort", "tools", "ephemeral", "rerouted", "ok"]:
            session = dict(
                model=t.TERRA_MODEL if bad != "model" else "other",
                modelProvider="openai" if bad != "provider" else "third-party",
                reasoningEffort="medium" if bad != "effort" else "high",
                isolatedDynamicTools=bad != "tools",
                thread=dict(id="p", ephemeral=bad != "ephemeral"),
            )
            stream = [
                dict(id=1, result={}),
                dict(id=2, result=dict(account=dict(type="apiKey" if bad == "account" else "chatgpt"))),
                dict(id=3, result=session),
                dict(id=4, result=dict(turn=dict(id="u"))),
            ]
            if bad == "rerouted":
                stream.append(dict(method="model/rerouted", params=dict(threadId="p", toModel="other")))
            for method, params in [
                (
                    "thread/tokenUsage/updated",
                    dict(tokenUsage=dict(total=dict(inputTokens=44, outputTokens=19))),
                ),
                ("item/completed", dict(item=dict(type="agentMessage", text="valid"))),
                ("turn/completed", dict(turn=dict(id="u", status="completed"))),
            ]:
                stream.append(dict(method=method, params=dict(params, threadId="p", turnId="u")))
            obj = t.TerraRequest()
            obj.proc = type(
                "Pipe",
                (),
                dict(
                    stdin=io.BytesIO(),
                    stdout=io.BytesIO(b"".join(app.encoded(line) + b"\n" for line in stream)),
                ),
            )()
            if bad == "ok":
                self.assertEqual(obj._exchange("request", "."), "valid")
                self.assertEqual(obj.usage, (44, 19))
            else:
                with self.assertRaises(t.TerraUnavailable):
                    obj._exchange("request", ".")
                if bad != "rerouted":
                    self.assertNotIn(b"turn/start", obj.proc.stdin.getvalue())
            self.assertNotIn(b'"allowProviderModelFallback":true', obj.proc.stdin.getvalue())


if __name__ == "__main__":
    unittest.main()
