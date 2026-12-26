"""Build the static setup site and a separate, self-contained offline dashboard."""
from pathlib import Path
from base64 import b64encode
from hashlib import sha256
from zlib import compress

root = Path(__file__).resolve().parent
src = root / "src"


def read(name):
    return (src / name).read_text(encoding="utf-8")


def b64(b):
    return b64encode(b).decode("ascii")


def build(local, exporter=""):
    common = [read("mind.js"), read("map.js")]
    worker = read("read.js")
    if local:
        parts = [
            read("sample.js").split("const demoAPI")[0],
            read("source.js").split("function workerReader")[0],
            read("portable.js"),
            *common,
            read("dashboard.js"),
        ]
        welcome = read("dashboard.html")
        extra = ""
        permitted = "frame-src file:"
    else:
        parts = [
            read("sample.js"),
            read("source.js"),
            *common,
            read("start.js").replace("__EXPORTER_SHA256__", sha256(exporter.encode()).hexdigest()),
        ]
        welcome = read("welcome.html")
        assert "</script" not in exporter.lower()
        extra = f'<script type="text/plain" id="mapExporter">{exporter}</script><script type="text/plain" id="logParser">{worker}</script>'
        permitted = "worker-src blob:"
    js = "\n;\n".join(parts)
    for token in [
        "fetch(",
        "XMLHttpRequest",
        "WebSocket(",
        "localhost",
        "127.0.0.1",
        "</script>",
        "localStorage",
        "sessionStorage",
        "sendBeacon",
        "showOpenFilePicker",
        "showDirectoryPicker",
    ]:
        assert token not in js + worker, token
    css = "\n".join(map(read, ("map.css", "mind.css", "web.css")))
    html = read("index.html")
    policy = f"default-src 'none'; script-src 'sha256-{b64(sha256(js.encode()).digest())}'; {permitted}; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"
    icon = b64((src / "icon.svg").read_bytes())
    html = (
        html[: html.index('<link rel="icon"')]
        + f"""<meta http-equiv="Content-Security-Policy" content="{policy}">
        <meta name="referrer" content="no-referrer">
        <link rel="icon" href="data:image/svg+xml;base64,{icon}">
        <style>{css}</style>
      """
        + html[html.index("</head>") :]
    )
    if local:
        html = html.replace("Session source and disconnect", "Live tracking details")
    return (
        html.replace("<!-- welcome -->", welcome)
        .replace("</body>", f"{extra}<script>{js}</script></body>")
        .encode()
    )


def bundled_helper():
    helper = (root / "task_map_export.py").read_text(encoding="utf-8")
    imports = helper[
        helper.index("# BEGIN SUMMARY IMPORT") : helper.index("# END SUMMARY IMPORT")
        + len("# END SUMMARY IMPORT")
    ]
    helper = helper.replace(imports, (root / "task_map_terra.py").read_text(encoding="utf-8").rstrip())
    assert helper.count("__BUNDLED_UI__") == 1
    helper = helper.replace("__BUNDLED_UI__", b64(compress(build(True), 9)))
    compile(helper, "TaskMap.py", "exec")
    return helper


if __name__ == "__main__":
    helper = bundled_helper()
    (root / "dist").mkdir(exist_ok=True)
    (root / "dist/index.html").write_bytes(build(False, helper))
