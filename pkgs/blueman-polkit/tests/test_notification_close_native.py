"""Real GTK3/Hyprland regression; briefly shows and closes only test windows.

Uses the installed Blueman GI runtime, but never starts an applet, BlueZ access
or notification factory. The compositor close targets a verified test PID/address,
not the active window. Core dumps are disabled for the expected baseline crash.
"""

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess

from test_notification_timeout import apply_patch, read_source


CHILD = r'''
import ctypes, json, os, resource, site, socket, subprocess, sys
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
assert ctypes.CDLL(None).prctl(4, 0, 0, 0, 0) == 0
for path in json.loads(sys.argv[1]):
    site.addsitedir(path)
namespace = {"__name__": "blueman_notification_probe"}
exec(compile(sys.argv[2], "<Blueman Notification.py>", "exec"), namespace)
Gtk, GLib = namespace["Gtk"], namespace["GLib"]
ok, _ = Gtk.init_check([])
assert ok, "No usable GTK display"
mode = sys.argv[3]
responses = []
kwargs = {"actions": [("confirm", "Confirm")], "actions_cb": responses.append}
window = namespace["_NotificationDialog"](
    "Blueman isolated close test", "Connected",
    **(kwargs if mode == "interactive-close" else {}))
window.set_title("Blueman isolated close test")
events = []
finished = False
failures = []

def record(name):
    events.append(name)
    print(name, flush=True)

def update():
    global finished
    record("late-battery-update")
    window.set_message("Connected 90%")
    window.set_notification_icon("battery")
    record("update-survived")
    assert not window.get_visible(), "Update reopened the notification"
    assert "destroy" not in events, "Compositor destroyed a reusable dialog"
    assert ("compositor-close-own-window" in events) == (mode != "expire")
    assert ("response" in events) == (mode != "expire")
    assert window._timeout_id == 0, "Dismissal left an expiry timer"
    assert responses == (["close"] if mode == "interactive-close" else [])
    finished = True
    Gtk.main_quit()
    return False

def on_hidden(*_):
    record("hide")
    GLib.idle_add(update)

def close_own_window():
    try:
        clients = json.loads(subprocess.check_output(
            ["hyprctl", "-j", "clients"], text=True, timeout=5))
        own = [c for c in clients if c["pid"] == os.getpid()
               and c["title"] == "Blueman isolated close test"]
        assert len(own) == 1, f"Expected only our own window, got {len(own)}"
        record("compositor-close-own-window")
        result = subprocess.run(
            ["hyprctl", "dispatch", "closewindow", "address:" + own[0]["address"]],
            check=True, capture_output=True, text=True, timeout=5)
        assert result.stdout.strip() == "ok", result.stdout + result.stderr
    except Exception as error:
        failures.append(str(error))
        Gtk.main_quit()
    return False

# Subscribe before mapping; GTK's map-event can precede Hyprland registration.
event_socket = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
event_socket.connect(os.path.join(
    os.environ["XDG_RUNTIME_DIR"], "hypr", os.environ["HYPRLAND_INSTANCE_SIGNATURE"],
    ".socket2.sock"))
pending = ""

def on_hypr_event(*_):
    global pending
    pending += event_socket.recv(65536).decode()
    while "\n" in pending:
        line, pending = pending.split("\n", 1)
        if line.startswith("openwindow>>") and line.endswith(",Blueman isolated close test"):
            GLib.idle_add(close_own_window)
            return False
    return True

def fail():
    print("FAIL: close/update did not complete", flush=True)
    os._exit(2)

window.connect("delete-event", lambda *_: record("delete-event") or False)
window.connect("response", lambda *_: record("response"))
window.connect("hide", on_hidden)
window.connect("destroy", lambda *_: record("destroy"))
if mode != "expire":
    GLib.io_add_watch(event_socket.fileno(), GLib.IO_IN, on_hypr_event)
GLib.timeout_add_seconds(8, fail)
window.show()
Gtk.main()
assert not failures, failures
assert finished
print(json.dumps({"mode": mode, "events": events}), flush=True)
'''


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Unpatched Blueman source/tarball")
    parser.add_argument("--check-upstream", action="store_true",
                        help="Run fixed contracts without patching or baseline crash")
    parser.add_argument("--blueman", default=shutil.which("blueman-manager"))
    args = parser.parse_args()
    if not args.blueman:
        parser.error("Provide an already-installed --blueman launcher")
    if not os.environ.get("HYPRLAND_INSTANCE_SIGNATURE"):
        parser.error("Run in a live Hyprland session; test windows will be shown")
    launcher = Path(args.blueman).resolve()
    wrapper = launcher.read_bytes().decode("utf-8", errors="ignore")
    entry = (launcher.parent / "..blueman-manager-wrapped-wrapped").read_text()
    python = entry.splitlines()[0][2:]
    paths = re.findall(
        r"'(/nix/store/[^']+/lib/python[^']+/site-packages)'", entry.splitlines()[1])
    if not paths:
        raise RuntimeError("Installed Blueman wrapper layout changed")
    env = os.environ.copy()
    for key in ("GI_TYPELIB_PATH", "GIO_EXTRA_MODULES", "XDG_DATA_DIRS"):
        values = [value for name, value in re.findall(
            r"--prefix '([^']+)' ':' '([^']+)'", wrapper) if name == key]
        if not values:
            raise RuntimeError(f"Missing {key} in installed Blueman wrapper")
        env[key] = ":".join(values + ([env[key]] if env.get(key) else []))
    env["PYTHONNOUSERSITE"] = "true"
    original = read_source(args.source)
    patched = original if args.check_upstream else apply_patch(original)

    def probe(text, mode, expected):
        result = subprocess.run(
            [python, "-B", "-c", CHILD, json.dumps(paths), text, mode],
            env=env, capture_output=True, text=True, timeout=12)
        assert result.returncode == expected, (
            mode, result.returncode, result.stdout, result.stderr)
        if expected == -signal.SIGSEGV:
            assert "destroy\nlate-battery-update\n" in result.stdout, result.stdout
            assert "GTK_IS_LABEL" in result.stderr, result.stderr
        else:
            assert "update-survived" in result.stdout, result.stdout
            assert not result.stderr, result.stderr
        label = "baseline" if expected == -signal.SIGSEGV else "fixed"
        print(f"PASS {label} {mode}: exit={result.returncode}")

    if not args.check_upstream:
        probe(original, "close", -signal.SIGSEGV)
    for mode in ("close", "interactive-close", "expire"):
        probe(patched, mode, 0)


if __name__ == "__main__":
    main()
