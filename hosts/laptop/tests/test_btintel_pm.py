"""Exercise actual btintel_pcie PM/D-state functions with contract stubs.

Input: unpatched Linux source directory containing drivers/bluetooth/btintel_pcie.*.
Require fixed behavior WITHOUT applying patches. --check-upstream remains an
explicit alias for update/removal review. No kernel build or devices.
"""

import argparse
from pathlib import Path
import re
import resource
import subprocess
import tempfile


HERE = Path(__file__).resolve().parent


def function(source, name):
    match = re.search(
        rf"static (?:inline )?[^\n]+\b{re.escape(name)}\([^;]*?\)\n\{{.*?\n\}}",
        source,
        re.DOTALL,
    )
    if match is None:
        raise RuntimeError(f"Upstream {name} changed; review the harness")
    return match.group()


def exercise(source, header, root, name):
    table = re.search(
        r"static const struct dev_pm_ops btintel_pcie_pm_ops = \{.*?\n\};",
        source,
        re.DOTALL,
    )
    states = re.search(
        r"enum \{\n\s*BTINTEL_PCIE_STATE_D0 = 0,.*?\n\};", header, re.DOTALL
    )
    d3 = re.search(r"^#define BTINTEL_PCIE_CSR_BOOT_STAGE_D3_STATE_READY[^\n]+", header, re.M)
    if table is None or states is None or d3 is None:
        raise RuntimeError("Upstream PM table/state definitions changed; review the harness")
    if "pm_sx_event" in header:
        raise RuntimeError("Obsolete saved PM event remains; review upstream before removal")
    callbacks = [
        "btintel_pcie_suspend_late",
        "btintel_pcie_suspend",
        "btintel_pcie_hibernate",
        "btintel_pcie_freeze",
    ]
    callbacks.append("btintel_pcie_resume_event")
    callbacks.append("btintel_pcie_resume")
    callbacks.extend(("btintel_pcie_restore", "btintel_pcie_thaw"))
    harness = (HERE / "btintel-pm-test.c").read_text()
    dxstate = function(source, "btintel_pcie_set_dxstate")
    rearm_rx = "btintel_pcie_start_rx(" in dxstate
    definitions = states[0] + "\n" + d3[0] + f"\n#define HAVE_RX_REARM {int(rearm_rx)}"
    if rearm_rx:
        alive = re.search(r"enum \{\n\s*BTINTEL_PCIE_ROM,.*?\n\};", source, re.DOTALL)
        flags = re.search(r"enum \{\n\s*BTINTEL_PCIE_CORE_HALTED,.*?\n\};", header, re.DOTALL)
        if alive is None or flags is None:
            raise RuntimeError("Upstream alive/mailbox definitions changed; review the harness")
        definitions += "\n" + alive[0] + "\n" + flags[0]
    harness = harness.replace("/* UPSTREAM_STATE_DEFINITIONS */", definitions)
    harness = harness.replace(
        "/* UPSTREAM_DSTATE_FUNCTIONS */",
        "\n\n".join(
            function(source, name)
            for name in (
                "btintel_pcie_in_d0",
                "btintel_pcie_in_d3",
                "btintel_pcie_set_dxstate",
            )
        ),
    )
    harness = harness.replace(
        "/* UPSTREAM_PM_CALLBACKS */",
        "\n\n".join(function(source, name) for name in callbacks) + "\n" + table[0],
    )
    c_file = root / f"{name}.c"
    binary = root / name
    c_file.write_text(harness)
    subprocess.run(
        [
            "cc",
            "-std=c11",
            "-Wall",
            "-Wextra",
            "-Werror",
            str(c_file),
            "-o",
            str(binary),
        ],
        check=True,
        timeout=10,
    )
    subprocess.run([str(binary)], check=True, timeout=5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--check-upstream", action="store_true")
    args = parser.parse_args()
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    relative = Path("drivers/bluetooth")
    originals = {
        name: (args.source / relative / name).read_text()
        for name in ("btintel_pcie.c", "btintel_pcie.h")
    }
    with tempfile.TemporaryDirectory(prefix="btintel-pm-", dir="/tmp/opencode") as d:
        root = Path(d)
        exercise(*originals.values(), root, "upstream-without-patches")


if __name__ == "__main__":
    main()
