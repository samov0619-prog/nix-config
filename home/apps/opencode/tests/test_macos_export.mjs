// Export/config/source contracts only, not the corporate Mac's live runtime.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, posix } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const evaluate = (directory) =>
  JSON.parse(
    execFileSync(
      "nix",
      [
        "eval",
        "--offline",
        "--json",
        "--file",
        join(root, "macos/export.nix"),
        "--apply",
        `f: f { personalDirectory = ${JSON.stringify(directory)}; }`,
      ],
      { timeout: 10000, maxBuffer: 4 * 1024 * 1024 },
    ),
  );
const { files } = evaluate("~/.config/opencode-local");
const text = (entry) => entry.text ?? readFileSync(entry.source, "utf8");
const nativeGit = JSON.parse(
  read(
    "macos/updates/opencode-native-git-policies-2026-11-30.verification.json",
  ),
);
const statsMove = JSON.parse(
  read("macos/updates/opencode-permission-stats-2026-11-30.verification.json"),
);
const routineChecks = JSON.parse(
  read("macos/updates/opencode-routine-checks-2026-12-01-r2.verification.json"),
);
const rewindRoutineChecks = (target) =>
  execFileSync(
    "git",
    ["apply", "--reverse", join(root, "macos/updates", routineChecks.patch)],
    { cwd: target },
  );
// Current exports have compact generated JSON; the patch preserves the supplied
// two-space personal JSONC. Reconstruct older fixtures without changing old patches.
const rewindStatsMove = (target, kind) => {
  if (kind === "common") rewindRoutineChecks(target);
  if (kind === "personal") {
    const path = join(target, "opencode.jsonc");
    writeFileSync(
      path,
      JSON.stringify(JSON.parse(readFileSync(path, "utf8")), null, 2) + "\n",
    );
  }
  execFileSync(
    "git",
    ["apply", "--reverse", join(root, "macos/updates", statsMove[kind].patch)],
    { cwd: target },
  );
};
assert.ok(
  process.env.OPENCODE_TEST_TYPESCRIPT,
  "Set OPENCODE_TEST_TYPESCRIPT to an installed typescript.js; no dependencies are installed by this test.",
);
const ts = (
  await import(pathToFileURL(process.env.OPENCODE_TEST_TYPESCRIPT).href)
).default;
const parsed = ts.parseConfigFileTextToJson(
  "opencode.jsonc",
  text(files["opencode/opencode.jsonc"]),
);
assert.equal(parsed.error, undefined, "the preserved team's JSONC must parse");
const common = parsed.config;
const personal = JSON.parse(text(files["opencode-local/opencode.jsonc"]));

test("corporate protected settings/plugins and historical acceptance remain byte-identical", () => {
  const baseline = JSON.parse(read("macos/sources/baseline.json"));
  for (const [name, expected] of Object.entries(baseline.preserved)) {
    const bytes = readFileSync(join(root, "macos/sources", name));
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      expected,
      name,
    );
    // Explicitly retired deployments retain their original source fingerprints.
    if (
      [
        "common/scripts/task-report.py",
        "common/plugins/git-offline/index.ts",
      ].includes(name)
    ) {
      assert.equal(files[name.replace(/^common\//, "opencode/")], undefined);
      continue;
    }
    const output =
      name === "common/plugins/permission-stats/index.ts"
        ? "opencode-local/plugins/permission-stats/index.ts"
        : name
            .replace(/^common\//, "opencode/")
            .replace(/^personal-history\//, "opencode-local/");
    assert.equal(text(files[output]), bytes.toString("utf8"), output);
  }
});

test("retained export settings keep seven historical MCPs and no Samov role/workflow dependency", () => {
  // The user-confirmed shared repository has six, without Figma. These retained
  // settings are not that live repository; this documentation update does not
  // authorize replacing its integrations.
  assert.deepEqual(Object.keys(common.mcp.servers), [
    "MCP-WIKI",
    "MCP-KAITEN",
    "MCP-XTRACKER",
    "MCP-GITLAB",
    "Chrome MCP",
    "MCP-HUB",
    "Figma-Framelink",
  ]);
  assert.deepEqual(
    Object.keys(common.agents),
    ["title"],
    "preserve the team's native title model setting",
  );
  assert.equal(common.default_agent, undefined);
  assert.equal(common.instructions, undefined);
  assert.equal(common.skills, undefined);
  const body = text(files["opencode/AGENTS.md"]);
  assert.doesNotMatch(
    body,
    /Samov|Goals and Approach|\bFish\b|opencode-local|discussion-map|delegated-review|NixOS|\bnsh\b/,
  );
  assert.doesNotMatch(
    body,
    /XTracker|## Git Workflow|## Architecture Principles/,
  );
  const engineering = text(files["opencode/skills/engineering/SKILL.md"]);
  assert.match(engineering, /XTracker/);
  assert.doesNotMatch(engineering, /## Git Workflow|git commit|git log/);
  assert.doesNotMatch(
    Object.keys(files)
      .filter((name) => name.startsWith("opencode/"))
      .join("\n"),
    /agents\/review|delegated-review|discussion-map|problem-brief/,
  );
  assert.equal(common.commands?.["problem-brief"], undefined);
  assert.ok(files["opencode-local/commands/problem-brief.md"]);
  assert.ok(files["opencode-local/problem-brief.README.md"]);
});

test("Mac permission accounting is personal-only while permissions UI remains shared", () => {
  assert.deepEqual(personal.plugins, ["./plugins/permission-stats"]);
  assert.equal(files["opencode/plugins/permission-stats/index.ts"], undefined);
  assert.equal(
    text(files["opencode-local/plugins/permission-stats/index.ts"]),
    read("plugins/permission-stats.ts"),
  );
  assert.doesNotMatch(
    text(files["opencode/README.md"]),
    /permission-stats|permission-history/i,
  );
  assert.match(
    text(files["opencode-local/README.md"]),
    /plugins\/permission-stats/,
  );
  assert.match(
    text(files["opencode-local/README.md"]),
    /permission-history\.jsonl/,
  );
  for (const name of ["state.ts", "tui.ts"])
    assert.equal(
      text(files[`opencode/plugins/permissions/${name}`]),
      read(`macos/sources/common/plugins/permissions/${name}`),
    );
  const custom = evaluate("/Users/example/custom-config/opencode-local").files;
  const settings = JSON.parse(text(custom["opencode-local/opencode.jsonc"]));
  assert.deepEqual(settings.plugins, ["./plugins/permission-stats"]);
  assert.ok(custom["opencode-local/plugins/permission-stats/index.ts"]);
});

test("personal commands/roles are explicit, frontmatter-free, parent-model inheriting and manual-map only", () => {
  assert.deepEqual(Object.keys(personal.agents), ["research", "review"]);
  for (const agent of Object.values(personal.agents))
    assert.equal(agent.model, undefined);
  for (const [name, command] of Object.entries(personal.commands)) {
    assert.equal(command.subagent, false);
    assert.equal(command.agent, undefined);
    assert.equal(command.model, undefined);
    assert.equal(command.template, `{file:commands/${name}.md}`);
    assert.ok(
      !text(files[`opencode-local/commands/${name}.md`]).startsWith("---"),
    );
  }
  assert.deepEqual(Object.keys(personal.commands).sort(), [
    "browser-verification",
    "delegated-review",
    "delegated-review-chrome",
    "problem-brief",
    "task-analysis",
  ]);
  assert.match(
    text(files["opencode-local/skills/discussion-map/SKILL.md"]),
    /opencode\/autoinvoke: false/,
  );
  assert.match(text(files["opencode-local/git-workflow.md"]), /FBDC-<number>/);
  assert.doesNotMatch(
    text(files["opencode-local/git-workflow.md"]),
    /remote Git operations|git push|git pull|git fetch/,
  );
  assert.doesNotMatch(
    JSON.stringify(personal),
    /decision-check|agent-todo|switch-paid|local\.model-routing/,
  );
});

test("custom-XDG export rewrites personal policy/instruction/skill paths without global discovery links", () => {
  const exported = evaluate(
    "/Users/example/custom-config/opencode-local",
  ).files;
  for (const [name, entry] of Object.entries(exported)) {
    if (!name.startsWith("opencode-local/")) continue;
    if (name.includes("/update-2026-11-16/")) continue; // historical artifacts remain verbatim
    // The static guide documents the default install and how to select custom XDG;
    // its examples are not runtime paths generated for this deployment.
    if (name === "opencode-local/README.md") continue;
    assert.doesNotMatch(text(entry), /~\/\.config\/opencode-local/);
  }
  const settings = JSON.parse(text(exported["opencode-local/opencode.jsonc"]));
  assert.deepEqual(settings.instructions, [
    "/Users/example/custom-config/opencode-local/AGENTS-personal.md",
  ]);
  assert.deepEqual(settings.skills, [
    "/Users/example/custom-config/opencode-local/skills",
  ]);
  assert.match(text(exported["opencode-local/README.md"]), /XDG_CONFIG_HOME/);
  assert.match(text(exported["opencode-local/README.md"]), /personalDirectory/);
});

test("export excludes mutable/private state, external voice installation, binaries and home sound patches", () => {
  const names = Object.keys(files);
  assert.doesNotMatch(
    names.join("\n"),
    /cli\.json|service.*\.json|\.env|auth\.json|node_modules|\/voice\/|sounds\/|session-attention|\.db(?:$|\n)/,
  );
  const skill = text(
    files["opencode/skills/code-patterns-skill-generator/SKILL.md"],
  );
  assert.match(skill, /path determines the skill ID/);
  assert.match(skill, /Frequency is evidence of a convention, not correctness/);
  assert.match(skill, /the project's documented shell search commands/);
  assert.doesNotMatch(skill, /\brg\b|\bfd\b|ripgrep/);
  assert.doesNotMatch(skill, /grep -r|restart OpenCode|DO NOT add.*metadata/);
  assert.equal(files["opencode/skills/task-summary-log/SKILL.md"], undefined);
  assert.equal(files["opencode/scripts/task-report.py"], undefined);
  assert.doesNotMatch(
    Object.keys(files).join("\n"),
    /promptLogs|task-summary-log|task-report/,
  );
});

test("exported READMEs document V2 installation without legacy migration and retain resolve, structure and skill-publication guidance", () => {
  const commonReadme = text(files["opencode/README.md"]);
  const personalReadme = text(files["opencode-local/README.md"]);
  assert.ok(commonReadme.startsWith("# Общая конфигурация OpenCode\n"));
  for (const heading of [
    "## Установка",
    "### Перезапуск сервиса OpenCode",
    "### Совмещение с личной конфигурацией",
    "#### Как объединяются конфиги и правила",
    "#### Подключение личных агентов и команд",
    "#### Проверка resolve",
    "## Структура",
    "### Разрешения и политики",
    "### Источники требований при ревью",
    "### Плагины",
    "## Чеклист по добавлению скиллов (проверка человеком)",
    "### Скиллы",
    "## Документация",
  ]) {
    assert.ok(commonReadme.includes(heading + "\n"), heading);
  }
  for (const variable of [
    "MCP_WIKI_URL",
    "MCP_WIKI_AUTHORIZATION",
    "MCP_KAITEN_URL",
    "MCP_KAITEN_AUTHORIZATION",
    "MCP_XTRACKER_URL",
    "MCP_XTRACKER_AUTHORIZATION",
    "MCP_GITLAB_URL",
    "MCP_GITLAB_AUTHORIZATION",
    "MCP_HUB_URL",
    "MCP_HUB_AUTHORIZATION",
    "COPILOT_API_KEY",
  ]) {
    assert.ok(commonReadme.includes(variable), variable);
  }
  assert.match(commonReadme, /opencode service restart/);
  assert.match(commonReadme, /opencode debug config/);
  assert.match(commonReadme, /\| `AGENTS\.md`\s+\|/);
  assert.match(commonReadme, /\| `cli\.json`\s+\|/);
  assert.match(commonReadme, /\]\(agent-skills-review-checklist\.md\)/);
  assert.match(commonReadme, /OpenCode \*\*2\.4\.0\*\*/);
  // Requirement-source guidance still refers to MR branches. Only migration
  // and configuration-branch switching instructions are unwanted.
  assert.doesNotMatch(
    commonReadme,
    /\bV1\b|Переход на V2|миграци|`master`|ветк[^.\n]*`v2`|переключаться|opencode upgrade --major|git (?:fetch|switch|pull)[^\n]*\bv2\b/i,
  );
  assert.match(commonReadme, /шесть MCP/);
  assert.match(commonReadme, /`MCP-KAITEN` \(отключён\)/);
  assert.match(commonReadme, /Figma в общий набор не входит/);
  assert.doesNotMatch(commonReadme, /Figma-Framelink|FIGMA_API_KEY/);
  assert.doesNotMatch(commonReadme, /\.\.\/opencode-local\/README\.md/);
  assert.doesNotMatch(
    commonReadme,
    /discussion-map|problem-brief|agents\/review\.md/,
  );
  assert.equal(
    commonReadme.split("#### Подключение личных агентов и команд\n").length,
    2,
  );
  assert.equal((commonReadme.match(/```jsonc\n/g) ?? []).length, 1);
  assert.ok(
    commonReadme.indexOf("#### Как объединяются конфиги и правила") <
      commonReadme.indexOf("#### Подключение личных агентов и команд"),
  );
  assert.ok(
    commonReadme.indexOf("#### Подключение личных агентов и команд") <
      commonReadme.indexOf("#### Проверка resolve"),
  );
  const example = ts.parseConfigFileTextToJson(
    "personal-example.jsonc",
    commonReadme.match(/```jsonc\n([\s\S]*?)```/)[1],
  );
  assert.equal(example.error, undefined);
  assert.equal(example.config.agents["code-guide"].mode, "primary");
  assert.equal(
    example.config.agents["code-guide"].system,
    "{file:agents/code-guide.md}",
  );
  assert.deepEqual(example.config.commands["explain-code"], {
    description: "Объяснить выбранный код без изменений",
    subagent: false,
    template: "{file:commands/explain-code.md}",
  });
  assert.deepEqual(example.config.instructions, ["AGENTS-personal.md"]);
  assert.deepEqual(example.config.skills, ["skills"]);
  assert.match(commonReadme, /от каталога личного JSONC/);
  for (const name of ["agents", "commands"]) {
    assert.ok(personalReadme.includes(`{file:${name}/`), name);
  }
  assert.match(personalReadme, /## Роли и команды/);
  assert.match(personalReadme, /Симлинки в Common не нужны/);
  assert.match(personalReadme, /## Проверка resolve/);
  assert.match(personalReadme, /## Структура/);
  for (const name of ["opencode/README.md", "opencode-local/README.md"]) {
    const body = text(files[name]);
    assert.doesNotMatch(body, /корпоративн|инженерный конфиг/i);
    for (const [, target] of body.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
      if (/^https?:/.test(target)) continue;
      const resolved = posix.normalize(posix.join(posix.dirname(name), target));
      assert.ok(files[resolved], `${name} links to missing export ${resolved}`);
    }
  }
});

test("human AGENTS explanation is documentation, not an automatically loaded definition", () => {
  const name = "opencode/agents.README.md";
  const guide = text(files[name]);
  assert.ok(guide.startsWith("# Правила Common: пояснение AGENTS.md\n"));
  assert.ok(!guide.startsWith("---"), "no role/command/skill frontmatter");
  assert.match(guide, /не подхватывает его автоматически/);
  assert.match(guide, /не скрыт от файловых инструментов/);
  assert.doesNotMatch(
    guide,
    /^## Git$|git-offline|Правила создания веток и коммитов/m,
  );
  for (const [path, entry] of Object.entries(files)) {
    if (path === name || path.endsWith("README.md")) continue;
    assert.doesNotMatch(
      text(entry),
      /agents\.README\.md/,
      `${path} must not inject the human guide into model instructions`,
    );
  }
});

test("engineering patches round-trip exact recorded baselines without touching settings or user logs", () => {
  const evidence = JSON.parse(
    read("macos/updates/opencode-engineering-2026-11-30.verification.json"),
  );
  const personalR2 = JSON.parse(
    read(
      "macos/updates/opencode-personal-engineering-2026-11-30-r2.verification.json",
    ),
  );
  const followup = JSON.parse(
    read("macos/updates/opencode-git-workflow-2026-11-30.verification.json"),
  );
  const directory = mkdtempSync("/tmp/opencode/mac-engineering-patch-test-");
  const sha = (data) => createHash("sha256").update(data).digest("hex");
  try {
    for (const [kind, prefix, patchName] of [
      ["common", "opencode", "opencode-engineering-2026-11-30.patch"],
      [
        "personal",
        "opencode-local",
        "opencode-personal-engineering-2026-11-30.patch",
      ],
      ["personal-r2", "opencode-local", personalR2.patch],
    ]) {
      const record = kind === "personal-r2" ? personalR2 : evidence[kind];
      const target = join(directory, prefix);
      for (const [name, entry] of Object.entries(files)) {
        if (!name.startsWith(`${prefix}/`)) continue;
        const path = join(directory, name);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text(entry));
      }
      rewindStatsMove(target, kind === "common" ? "common" : "personal");
      if (kind === "common")
        execFileSync(
          "git",
          ["apply", "--reverse", join(root, "macos/updates", nativeGit.patch)],
          { cwd: target },
        );
      // Reconstruct the historical output; the follow-up must not rewrite the
      // already issued engineering patches or their recorded fingerprints.
      execFileSync(
        "git",
        [
          "apply",
          "--reverse",
          join(
            root,
            "macos/updates",
            followup[kind === "common" ? "common" : "personal"].patch,
          ),
        ],
        { cwd: target },
      );
      if (kind === "personal-r2") {
        const path = join(target, "AGENTS-personal.md");
        const body = readFileSync(path, "utf8");
        const homeTools = read("config/AGENTS.md").match(
          /^## Tools\n[\s\S]*?(?=^## )/m,
        )?.[0];
        assert.equal(personalR2.restoredToolsSection, homeTools);
        assert.ok(body.includes(homeTools));
        writeFileSync(path, body + "\n" + personalR2.preservedReportSection);
      }
      const manual = join(target, "promptLogs/manual.md");
      mkdirSync(dirname(manual), { recursive: true });
      writeFileSync(manual, "Keep this existing user journal.\n");
      const names = [
        ...Object.keys(files)
          .filter((name) => name.startsWith(`${prefix}/`))
          .map((name) => name.slice(prefix.length + 1)),
        ...record.changedPaths,
        ...(kind === "common" ? nativeGit.changedPaths : []),
        ...statsMove[kind === "common" ? "common" : "personal"].changedPaths,
        "promptLogs/manual.md",
      ];
      const snapshot = () =>
        Object.fromEntries(
          [...new Set(names)].sort().map((name) => {
            const path = join(target, name);
            return [name, existsSync(path) ? sha(readFileSync(path)) : null];
          }),
        );
      const expected = snapshot();
      const patch = join(root, "macos/updates", patchName);
      assert.equal(
        sha(readFileSync(patch)),
        kind === "personal-r2"
          ? personalR2.patchSha256
          : evidence.patches[patchName],
      );
      assert.notEqual(
        spawnSync("git", ["apply", "--check", patch], { cwd: target }).status,
        0,
        "an already-applied patch must be rejected",
      );
      assert.deepEqual(snapshot(), expected);
      execFileSync("git", ["apply", "--reverse", "--check", patch], {
        cwd: target,
      });
      execFileSync("git", ["apply", "--reverse", patch], { cwd: target });
      const before = snapshot();
      for (const name of record.changedPaths) {
        assert.equal(before[name], record.base[name] ?? null, name);
        assert.equal(expected[name], record.result[name] ?? null, name);
      }
      const changed = Object.keys(before).filter(
        (name) => before[name] !== expected[name],
      );
      assert.deepEqual(changed.sort(), record.changedPaths);
      execFileSync("git", ["apply", "--check", patch], { cwd: target });
      const instruction = join(
        target,
        kind === "common" ? "AGENTS.md" : "AGENTS-personal.md",
      );
      const original = readFileSync(instruction);
      writeFileSync(instruction, "Conflicting manual instructions.\n");
      const conflict = snapshot();
      assert.notEqual(
        spawnSync("git", ["apply", patch], { cwd: target }).status,
        0,
        "a conflicting patch must fail without partial writes",
      );
      assert.deepEqual(snapshot(), conflict);
      writeFileSync(instruction, original);
      execFileSync("git", ["apply", patch], { cwd: target });
      assert.deepEqual(snapshot(), expected);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("personal-only Git patches preserve exact TRF2 hashes, journals and unrelated export files", () => {
  const evidence = JSON.parse(
    read("macos/updates/opencode-git-workflow-2026-11-30.verification.json"),
  );
  const directory = mkdtempSync("/tmp/opencode/mac-git-workflow-patch-test-");
  const sha = (data) => createHash("sha256").update(data).digest("hex");
  try {
    for (const [kind, prefix] of [
      ["common", "opencode"],
      ["personal", "opencode-local"],
    ]) {
      const record = evidence[kind];
      const target = join(directory, prefix);
      for (const [name, entry] of Object.entries(files)) {
        if (!name.startsWith(`${prefix}/`)) continue;
        const path = join(directory, name);
        mkdirSync(dirname(path), { recursive: true });
        const body = text(entry);
        writeFileSync(
          path,
          body +
            (name === "opencode-local/AGENTS-personal.md"
              ? "\n" + evidence.preservedReportSection
              : ""),
        );
      }
      rewindStatsMove(target, kind);
      if (kind === "common")
        execFileSync(
          "git",
          ["apply", "--reverse", join(root, "macos/updates", nativeGit.patch)],
          { cwd: target },
        );
      const manual = join(target, "promptLogs/manual.md");
      mkdirSync(dirname(manual), { recursive: true });
      writeFileSync(manual, "Keep this existing user journal.\n");
      const names = [
        ...Object.keys(files)
          .filter((name) => name.startsWith(`${prefix}/`))
          .map((name) => name.slice(prefix.length + 1)),
        ...(kind === "common" ? nativeGit.changedPaths : []),
        ...statsMove[kind].changedPaths,
        "promptLogs/manual.md",
      ];
      const uniqueNames = [...new Set(names)].sort();
      const snapshot = () =>
        Object.fromEntries(
          uniqueNames.map((name) => [
            name,
            existsSync(join(target, name))
              ? sha(readFileSync(join(target, name)))
              : null,
          ]),
        );
      const after = snapshot();
      for (const name of record.changedPaths)
        assert.equal(after[name], record.result[name], name);
      const patch = join(root, "macos/updates", record.patch);
      assert.equal(sha(readFileSync(patch)), record.patchSha256);
      assert.notEqual(
        spawnSync("git", ["apply", patch], { cwd: target }).status,
        0,
      );
      assert.deepEqual(snapshot(), after);
      execFileSync("git", ["apply", "--reverse", "--check", patch], {
        cwd: target,
      });
      execFileSync("git", ["apply", "--reverse", patch], { cwd: target });
      const before = snapshot();
      assert.deepEqual(
        uniqueNames.filter((name) => before[name] !== after[name]),
        record.changedPaths,
      );
      for (const name of record.changedPaths)
        assert.equal(before[name], record.base[name], name);
      execFileSync("git", ["apply", "--check", patch], { cwd: target });
      for (const name of record.changedPaths) {
        const path = join(target, name);
        const original = readFileSync(path);
        writeFileSync(path, "Conflicting manual content.\n");
        const conflict = snapshot();
        assert.notEqual(
          spawnSync("git", ["apply", patch], { cwd: target }).status,
          0,
          `conflict in ${name} must refuse the entire patch`,
        );
        assert.deepEqual(snapshot(), conflict);
        writeFileSync(path, original);
      }
      execFileSync("git", ["apply", patch], { cwd: target });
      assert.deepEqual(snapshot(), after);
      if (kind === "personal") {
        const body = readFileSync(join(target, "AGENTS-personal.md"), "utf8");
        assert.ok(body.includes(evidence.toolsSection));
        assert.ok(body.endsWith(evidence.preservedReportSection));
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("native Git policy patch removes only the retired plugin and updates two guides atomically", () => {
  const directory = mkdtempSync("/tmp/opencode/mac-native-git-patch-test-");
  const sha = (data) => createHash("sha256").update(data).digest("hex");
  try {
    for (const [name, entry] of Object.entries(files)) {
      if (!name.startsWith("opencode/")) continue;
      const path = join(directory, name.slice("opencode/".length));
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text(entry));
    }
    rewindStatsMove(directory, "common");
    assert.equal(files["opencode/plugins/git-offline/index.ts"], undefined);
    const manual = join(directory, "promptLogs/manual.md");
    mkdirSync(dirname(manual), { recursive: true });
    writeFileSync(manual, "Keep this existing user journal.\n");
    const names = [
      ...new Set([
        ...Object.keys(files)
          .filter((name) => name.startsWith("opencode/"))
          .map((name) => name.slice("opencode/".length)),
        ...nativeGit.changedPaths,
        ...statsMove.common.changedPaths,
        "promptLogs/manual.md",
      ]),
    ].sort();
    const snapshot = () =>
      Object.fromEntries(
        names.map((name) => {
          const path = join(directory, name);
          return [name, existsSync(path) ? sha(readFileSync(path)) : null];
        }),
      );
    const after = snapshot();
    for (const name of nativeGit.changedPaths)
      assert.equal(after[name], nativeGit.result[name] ?? null, name);
    const patch = join(root, "macos/updates", nativeGit.patch);
    assert.equal(sha(readFileSync(patch)), nativeGit.patchSha256);
    assert.notEqual(
      spawnSync("git", ["apply", patch], { cwd: directory }).status,
      0,
    );
    assert.deepEqual(snapshot(), after);
    execFileSync("git", ["apply", "--reverse", "--check", patch], {
      cwd: directory,
    });
    execFileSync("git", ["apply", "--reverse", patch], { cwd: directory });
    const before = snapshot();
    for (const name of nativeGit.changedPaths)
      assert.equal(before[name], nativeGit.base[name], name);
    assert.deepEqual(
      names.filter((name) => before[name] !== after[name]),
      nativeGit.changedPaths,
    );
    execFileSync("git", ["apply", "--check", patch], { cwd: directory });
    for (const name of nativeGit.changedPaths) {
      const path = join(directory, name);
      const original = readFileSync(path);
      writeFileSync(path, "Conflicting user content.\n");
      const conflict = snapshot();
      assert.notEqual(
        spawnSync("git", ["apply", patch], { cwd: directory }).status,
        0,
      );
      assert.deepEqual(snapshot(), conflict);
      writeFileSync(path, original);
    }
    execFileSync("git", ["apply", patch], { cwd: directory });
    assert.deepEqual(snapshot(), after);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("Permission Stats migration patches round-trip exactly and preserve unrelated files and journals", () => {
  const directory = mkdtempSync(
    "/tmp/opencode/mac-permission-stats-patch-test-",
  );
  const sha = (data) => createHash("sha256").update(data).digest("hex");
  try {
    for (const [kind, prefix] of [
      ["common", "opencode"],
      ["personal", "opencode-local"],
    ]) {
      const record = statsMove[kind];
      const target = join(directory, prefix);
      for (const [name, entry] of Object.entries(files)) {
        if (!name.startsWith(`${prefix}/`)) continue;
        const path = join(directory, name);
        mkdirSync(dirname(path), { recursive: true });
        const body = text(entry);
        writeFileSync(
          path,
          name === "opencode-local/opencode.jsonc"
            ? JSON.stringify(JSON.parse(body), null, 2) + "\n"
            : body,
        );
      }
      if (kind === "common") rewindRoutineChecks(target);
      const manual = join(target, "state/opencode/permission-history.jsonl");
      mkdirSync(dirname(manual), { recursive: true });
      writeFileSync(manual, '{"existing":"permission decision"}\n');
      const names = [
        ...new Set([
          ...Object.keys(files)
            .filter((name) => name.startsWith(`${prefix}/`))
            .map((name) => name.slice(prefix.length + 1)),
          ...record.changedPaths,
          "state/opencode/permission-history.jsonl",
        ]),
      ].sort();
      const snapshot = () =>
        Object.fromEntries(
          names.map((name) => {
            const path = join(target, name);
            return [name, existsSync(path) ? sha(readFileSync(path)) : null];
          }),
        );
      const after = snapshot();
      for (const name of record.changedPaths)
        assert.equal(after[name], record.result[name] ?? null, name);
      const patch = join(root, "macos/updates", record.patch);
      assert.equal(sha(readFileSync(patch)), record.patchSha256);
      assert.notEqual(
        spawnSync("git", ["apply", patch], { cwd: target }).status,
        0,
      );
      assert.deepEqual(snapshot(), after);
      execFileSync("git", ["apply", "--reverse", "--check", patch], {
        cwd: target,
      });
      execFileSync("git", ["apply", "--reverse", patch], { cwd: target });
      const before = snapshot();
      for (const name of record.changedPaths)
        assert.equal(before[name], record.base[name] ?? null, name);
      assert.deepEqual(
        names.filter((name) => before[name] !== after[name]),
        record.changedPaths,
      );
      execFileSync("git", ["apply", "--check", patch], { cwd: target });
      for (const name of record.changedPaths) {
        const path = join(target, name);
        const original = existsSync(path) ? readFileSync(path) : null;
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, "Conflicting user content.\n");
        const conflict = snapshot();
        assert.notEqual(
          spawnSync("git", ["apply", patch], { cwd: target }).status,
          0,
        );
        assert.deepEqual(snapshot(), conflict);
        if (original) writeFileSync(path, original);
        else rmSync(path);
      }
      execFileSync("git", ["apply", patch], { cwd: target });
      assert.deepEqual(snapshot(), after);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("routine verification patch changes only engineering guidance with exact reversal and atomic conflicts", () => {
  const directory = mkdtempSync("/tmp/opencode/mac-routine-checks-patch-test-");
  const sha = (data) => createHash("sha256").update(data).digest("hex");
  try {
    for (const [name, entry] of Object.entries(files)) {
      if (!name.startsWith("opencode/")) continue;
      const path = join(directory, name.slice("opencode/".length));
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text(entry));
    }
    const manual = join(directory, "promptLogs/manual.md");
    mkdirSync(dirname(manual), { recursive: true });
    writeFileSync(manual, "Preserve the user's journal.\n");
    const names = [
      ...Object.keys(files)
        .filter((name) => name.startsWith("opencode/"))
        .map((name) => name.slice("opencode/".length)),
      "promptLogs/manual.md",
    ].sort();
    const snapshot = () =>
      Object.fromEntries(
        names.map((name) => [name, sha(readFileSync(join(directory, name)))]),
      );
    const after = snapshot();
    const patch = join(root, "macos/updates", routineChecks.patch);
    assert.equal(sha(readFileSync(patch)), routineChecks.patchSha256);
    for (const name of routineChecks.changedPaths)
      assert.equal(after[name], routineChecks.result[name], name);
    assert.notEqual(
      spawnSync("git", ["apply", patch], { cwd: directory }).status,
      0,
    );
    assert.deepEqual(snapshot(), after);
    execFileSync("git", ["apply", "--reverse", "--check", patch], {
      cwd: directory,
    });
    rewindRoutineChecks(directory);
    const before = snapshot();
    for (const name of routineChecks.changedPaths)
      assert.equal(before[name], routineChecks.base[name], name);
    assert.deepEqual(
      names.filter((name) => before[name] !== after[name]),
      routineChecks.changedPaths,
    );
    execFileSync("git", ["apply", "--check", patch], { cwd: directory });
    for (const name of routineChecks.changedPaths) {
      const path = join(directory, name);
      const original = readFileSync(path);
      writeFileSync(path, "Conflicting user guidance.\n");
      const conflict = snapshot();
      assert.notEqual(
        spawnSync("git", ["apply", patch], { cwd: directory }).status,
        0,
      );
      assert.deepEqual(snapshot(), conflict);
      writeFileSync(path, original);
    }
    execFileSync("git", ["apply", patch], { cwd: directory });
    assert.deepEqual(snapshot(), after);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("exporter writes ordinary staging files, manifests hashes and refuses overwrite/live-config destinations", () => {
  const directory = mkdtempSync("/tmp/opencode/mac-export-test-");
  try {
    const output = join(directory, "stage");
    const script = join(root, "scripts/export-macos.py");
    execFileSync("python3", ["-B", script, output], { timeout: 20000 });
    const manifest = JSON.parse(
      readFileSync(join(output, "manifest.json"), "utf8"),
    );
    for (const [name, hash] of Object.entries(manifest.files)) {
      const path = join(output, name);
      assert.ok(lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink());
      assert.equal(
        createHash("sha256").update(readFileSync(path)).digest("hex"),
        hash,
      );
    }
    assert.equal(Object.keys(manifest.files).length, Object.keys(files).length);
    assert.ok(
      manifest.files["UPGRADE-240.md"],
      "the package includes its backup/rollback procedure",
    );
    assert.equal(spawnSync("python3", ["-B", script, output]).status, 2);
    const live = join(directory, ".config/new-root");
    assert.equal(spawnSync("python3", ["-B", script, live]).status, 2);
    assert.equal(existsSync(live), false);
    const custom = join(directory, "custom-xdg/new-root");
    assert.equal(
      spawnSync("python3", ["-B", script, custom], {
        env: { ...process.env, XDG_CONFIG_HOME: join(directory, "custom-xdg") },
      }).status,
      2,
    );
    assert.equal(existsSync(custom), false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
