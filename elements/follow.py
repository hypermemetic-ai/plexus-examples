#!/usr/bin/python3
"""Author the current file and each completed save, including editor renames."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import subprocess
import time

from gi.repository import Gio, GLib

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("name")
parser.add_argument("file", type=Path)
args = parser.parse_args()
path = args.file.absolute()
address = "ws://127.0.0.1:4803/"
env = dict(os.environ, XDG_CACHE_HOME=str(Path.home() / ".cache/cargo-target/LAYERS-46"))


def author(source, started):
    try:
        result = subprocess.run(
            ["axon", "-j", address, "elements", "author", "--name", args.name, "--source", "-"],
            input=source, capture_output=True, env=env, timeout=15,
        )
        if result.returncode:
            answer = result.stderr.decode().strip()
        else:
            answer = json.loads(result.stdout)["version"]
    except (OSError, ValueError, KeyError, subprocess.TimeoutExpired) as error:
        answer = str(error)
    elapsed = (time.monotonic() - started) * 1000
    print(f"{answer} ({elapsed:.1f} ms)", flush=True)


with ThreadPoolExecutor(max_workers=1) as queue:
    def save():
        started = time.monotonic()
        try:
            source = path.read_bytes()
        except OSError as error:
            print(error, flush=True)
            return
        queue.submit(author, source, started)

    def changed(_monitor, file, other, event):
        events = Gio.FileMonitorEvent
        if event in (events.CHANGES_DONE_HINT, events.MOVED_IN) and file.get_path() == str(path):
            save()
        elif event == events.RENAMED and other and other.get_path() == str(path):
            save()

    directory = Gio.File.new_for_path(str(path.parent))
    monitor = directory.monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, None)
    monitor.set_rate_limit(0)
    monitor.connect("changed", changed)
    save()
    try:
        GLib.MainLoop().run()
    except KeyboardInterrupt:
        pass
