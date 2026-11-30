// Native policy declaration guards, not a sandbox or live shell-parser test.
import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";

test("native safety declarations are unchanged and the shell-hook source is retired", () => {
  const settings = JSON.parse(
    execFileSync("nix", [
      "eval",
      "--offline",
      "--json",
      "--file",
      new URL("../config/v2-settings.nix", import.meta.url).pathname,
      "--apply",
      "f: f {}",
    ]),
  );
  // Recorded before removing git-offline: preserve rules and their ordering.
  assert.equal(
    createHash("sha256")
      .update(
        JSON.stringify({
          permissions: settings.permissions,
          policies: settings.policies,
        }),
      )
      .digest("hex"),
    "90b5c4b186b25585bc69acebbfe8e300e3cfeabdae15ea2269583b0d6448a099",
  );
  assert.equal(
    existsSync(new URL("../plugins/git-offline.ts", import.meta.url)),
    false,
  );
});

test("native policies distinguish cached remote inspection from network commands", () => {
  const settings = JSON.parse(
    execFileSync("nix", [
      "eval",
      "--offline",
      "--json",
      "--file",
      new URL("../config/v2-settings.nix", import.meta.url).pathname,
      "--apply",
      "f: f { lib = {}; }",
    ]),
  );
  const effect = (command) =>
    settings.policies
      .filter(
        (p) =>
          p.action === "tool.use" &&
          new RegExp(
            "^" +
              p.resource
                .split("*")
                .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
                .join(".*") +
              "$",
          ).test("shell:" + command),
      )
      .at(-1)?.effect;
  for (const command of [
    "git fetch",
    "git -C /repo push origin main",
    "git -c color.ui=always pull",
    "git remote update",
    "git remote show origin",
    "git -C /repo remote show origin",
    "git remote set-head origin --auto",
    "git remote add -f upstream https://example.invalid/repo",
  ])
    assert.equal(effect(command), "deny", command);
  for (const command of [
    "git remote show -n origin",
    "git -C /repo remote show origin -n",
  ])
    assert.equal(effect(command), "allow", command);
  for (const command of [
    "git status",
    "git remote -v",
    "git remote get-url origin",
    "git remote add upstream https://example.invalid/repo",
  ])
    assert.equal(effect(command), undefined, command);
});
