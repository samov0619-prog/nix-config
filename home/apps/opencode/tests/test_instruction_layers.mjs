// Source/evaluation contracts, not evidence of compliance by a real model.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { instructions } from "./instructions.mjs";
import { homeWiring } from "./home-wiring.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const common = read("../config/AGENTS.common.md");
const personal = read("../config/AGENTS.md");
const home = read("../config/AGENTS.home.md");
const review = read("../config/AGENTS.review.md");
const corporate = read("../config/AGENTS.corporate.md");
const corporatePersonal = read("../config/AGENTS.corporate-personal.md");
const skill = read("../skills/engineering/SKILL.md");
const section = (text, heading) =>
  text.match(
    new RegExp(`^## ${heading}\\n[\\s\\S]*?(?=^## |^# |$(?![\\s\\S]))`, "m"),
  )?.[0] ?? "";
const hash = (text) =>
  createHash("sha256").update(text.replace(/\s+/g, " ").trim()).digest("hex");

test("instruction and skill variants use explicit source lists", () => {
  assert.deepEqual(Object.keys(instructions).sort(), [
    "corporate",
    "corporateEngineering",
    "corporatePersonal",
    "corporatePersonalGit",
    "home",
    "homeBase",
    "homeEngineering",
    "homePersonal",
    "homePersonalGit",
  ]);
  assert.equal(instructions.homeBase, common + "\n" + home);
  assert.equal(instructions.homePersonal, personal + "\n" + review);
  assert.equal(
    instructions.home,
    instructions.homeBase + "\n" + instructions.homePersonal,
  );
  assert.equal(instructions.corporate, common + "\n" + corporate);
  assert.equal(
    instructions.corporatePersonal,
    personal + "\n" + corporatePersonal,
  );
  assert.equal(instructions.homeEngineering, skill);
  assert.equal(
    instructions.homePersonalGit,
    read("../config/git-personal.md") + "\n" + read("../config/git-home.md"),
  );
  assert.equal(
    instructions.corporateEngineering,
    skill + "\n" + read("../config/engineering-corporate.md"),
  );
  assert.equal(
    instructions.corporatePersonalGit,
    read("../config/git-personal.md") +
      "\n" +
      read("../config/git-corporate-personal.md"),
  );
});

test("ambient shared rules route engineering without imposing a Git workflow", () => {
  for (const text of [instructions.homeBase, instructions.corporate]) {
    assert.match(text, /Before proposing a technical design/);
    assert.match(text, /changing code or configuration, or reviewing\s+code/);
    assert.doesNotMatch(text, /Git operations/);
    assert.match(text, /Do not load it for simple repository questions/);
    assert.match(
      text,
      /Reuse the skill if its current instructions are already in context/,
    );
    assert.match(text, /Do not bypass task restrictions/);
    assert.match(text, /Do not include secrets or unnecessary personal data/);
    assert.ok(section(text, "Source Exploration"));
    assert.doesNotMatch(
      text,
      /^## (Engineering Choices|Architecture Principles|Formatting|Verification and Resources|Code Comments|Git Workflow|Requirements Sources)$/m,
    );
    assert.doesNotMatch(text, /tool-call quota|task-summary-log|promptLogs/);
  }
  assert.doesNotMatch(
    common,
    /Samov|Fish|nixpkgs|XTracker|opencode-local|\brg\b|\bfd\b/,
  );
  assert.ok(common.split("\n").length < 60);
});

test("actual Linux and Darwin module outputs install the engineering skill", () => {
  for (const linux of [true, false]) {
    const result = homeWiring(true, linux, "/home/fixture/custom-config");
    assert.equal(result.baseText, instructions.homeBase);
    assert.equal(result.engineeringText, instructions.homeEngineering);
    assert.ok(result.names.includes("opencode/skills/engineering/SKILL.md"));
    assert.ok(result.names.includes("opencode-local/git-workflow.md"));
    assert.equal(
      result.personalFiles["git-workflow.md"].text,
      instructions.homePersonalGit,
    );
    assert.match(
      result.personalFiles["AGENTS-personal.md"].text,
      /\/home\/fixture\/custom-config\/opencode-local\/git-workflow\.md/,
    );
    assert.doesNotMatch(
      result.baseText,
      /Goals and Approach|review-analysis|XTracker|FBDC-/,
    );
  }
});

test("engineering keeps the agreed architecture and replaces unsupported-path preference", () => {
  const choices = section(skill, "Engineering Choices");
  assert.equal((choices.match(/^- /gm) ?? []).length, 5);
  assert.match(choices, /Small amounts of custom code are acceptable/);
  assert.match(
    choices,
    /ready-made solution\s+does not by itself justify additional dependencies/,
  );
  assert.match(choices, /documented public APIs/);
  assert.match(choices, /obtain the user's agreement before implementing/);
  assert.match(choices, /Do not remove accepted fixes without checking/);
  assert.doesNotMatch(
    choices,
    /prefer the supported, conventional|custom or unsupported path/,
  );
  const architecture = section(skill, "Architecture Principles");
  assert.equal((architecture.match(/^- /gm) ?? []).length, 7);
  for (const marker of [
    "simplest design",
    "clear responsibilities",
    "dependency cycles",
    "interfaces and contracts",
    "independently testable",
    "same knowledge or rule",
    "agree on the expanded scope before making changes",
    "follow project requirements, including its AGENTS.md",
  ])
    assert.ok(architecture.includes(marker), marker);
  assert.doesNotMatch(skill + read("../macos/agents.README.md"), /SOLID|FSD/);
});

test("checks require tests for behavior without redundant build approval or irrelevant reports", () => {
  const checks = section(skill, "Verification and Resources");
  assert.equal((checks.match(/^- /gm) ?? []).length, 8);
  assert.match(
    checks,
    /Add or update automated tests for new and changed behavior/,
  );
  assert.match(
    checks,
    /without separate approval, including builds when needed/,
  );
  assert.match(checks, /As part of\s+implementation or a fix/);
  assert.match(
    checks,
    /Seek agreement before substantially costly verification or work outside the\s+agreed scope/,
  );
  assert.match(
    checks,
    /Assess expected resource use and side\s+effects in the target environment/,
  );
  assert.match(
    checks,
    /not the command's name or a lack of timing\s+measurements alone/,
  );
  assert.match(
    checks,
    /explicit task\/project restrictions and read-only modes/,
  );
  assert.match(checks, /Do not plan or list checks immaterial to the task/);
  assert.match(
    checks,
    /checks actually performed and material unverified aspects/,
  );
  assert.match(checks, /not solely the current\s+implementation's output/);
  assert.match(checks, /Test the implementation itself, not a copy/);
  assert.match(checks, /Do not weaken checks/);
  assert.doesNotMatch(
    skill,
    /Reuse verification|do not authorize builds|instead of starting another build/,
  );
  assert.match(skill, /A missing global command does not establish/);
  assert.match(
    skill,
    /Do not warn about a formatter or linter that the project does not specify/,
  );
  assert.equal(
    (section(skill, "Code Comments").match(/^- /gm) ?? []).length,
    2,
  );
});

test("verification is language-neutral, discovers available checks and assesses side effects", () => {
  for (const text of [
    instructions.homeEngineering,
    instructions.corporateEngineering,
  ]) {
    const checks = section(text, "Verification and Resources");
    assert.match(
      checks,
      /project's instructions, documentation, configuration\s+and available tools/,
    );
    assert.match(
      checks,
      /absence of a dedicated command does not establish\s+that a verification method is unavailable/,
    );
    assert.match(
      checks,
      /cover the changed\s+behavior and broaden them when needed/,
    );
    assert.match(checks, /state the limits of partial coverage/);
    assert.match(
      checks,
      /Inspect unfamiliar verification commands for side effects/,
    );
    assert.match(checks, /Normal generated artifacts are expected/);
    assert.match(
      checks,
      /deployment, installation, destructive\s+actions and writes to external services need their own authorization/,
    );
    assert.match(
      checks,
      /find an appropriate alternative or report the concrete blocker\s+rather than abandoning verification/,
    );
    assert.doesNotMatch(checks, /npm|typecheck|TypeScript|Vue|webpack|kernel/i);
  }
  const guide = section(
    read("../macos/agents.README.md"),
    "Проверки и ресурсы",
  );
  assert.match(guide, /включая сборку, когда она нужна/);
  assert.match(guide, /Отсутствие отдельной команды/);
  assert.match(guide, /Оценивайте ожидаемый расход ресурсов/);
  assert.match(guide, /изучайте их побочные действия/);
  assert.doesNotMatch(guide, /npm|typecheck|TypeScript|Vue|webpack|ядр/i);
});

test("Git workflow is personal on both targets; only textual network bans are removed", () => {
  const personalGit = read("../config/git-personal.md");
  assert.equal(
    section(instructions.homePersonalGit, "Git Workflow").trim(),
    personalGit.trim(),
  );
  for (const text of [
    instructions.homeEngineering,
    instructions.corporateEngineering,
    instructions.homeBase,
    instructions.corporate,
  ])
    assert.doesNotMatch(
      text,
      /Git Workflow|git log|git commit|task\/ticket number/,
    );
  for (const text of [
    instructions.homePersonalGit,
    instructions.corporatePersonalGit,
  ]) {
    assert.match(text, /ONLY after a separate explicit user request/);
    assert.match(text, /Obtain explicit approval before rewriting history/);
    assert.match(text, /Keep approval-sensitive Git mutations at Ask/);
    assert.match(
      text,
      /git log --author=.*--oneline --branches --remotes -n 15/,
    );
    assert.doesNotMatch(
      text,
      /remote Git operations|Git operations against a remote|git push|git pull|git fetch/,
    );
  }
  assert.match(
    instructions.homePersonalGit,
    /ONLY ask for a task or ticket number when that history establishes/,
  );
  for (const text of [
    instructions.homePersonal,
    instructions.corporatePersonal,
  ]) {
    assert.match(
      text,
      /Before Git operations beyond local read-only inspection/,
    );
    assert.match(text, /opencode-local\/git-workflow.md/);
    assert.match(
      text,
      /Git operations alone do not require loading `engineering`/,
    );
  }
  assert.doesNotMatch(
    instructions.corporateEngineering,
    /Samov|FBDC-|opencode-local|nixpkgs/,
  );
  assert.doesNotMatch(instructions.homeEngineering, /XTracker|FBDC-|MCP-WIKI/);
  assert.match(
    instructions.corporatePersonal,
    /opencode-local\/git-workflow.md/,
  );
  assert.match(instructions.corporatePersonalGit, /FBDC-<number>/);
  assert.match(
    instructions.corporatePersonalGit,
    /unless explicitly\s+told to work on someone else's branch or style/,
  );
  assert.match(
    instructions.corporatePersonalGit,
    /Do not reuse a task key from history/,
  );
  assert.match(instructions.corporatePersonalGit, /Older `KT-\.\.\.`/);
});

test("unrelated personal, home environment, review and output-selection rules retain their baseline", () => {
  // The broad historical 68-bullet guard no longer applies to the quiz-approved
  // rewrite. Retain fingerprints of the unaffected portions instead.
  const personalUnchanged = instructions.homePersonal
    .replace(section(instructions.homePersonal, "Files for Handoff"), "")
    .replace(section(instructions.homePersonal, "Personal Git Workflow"), "")
    .replace("# Samov's Personal Rules", "")
    .replace("# Personal Review Workflows", "");
  assert.equal(
    hash(personalUnchanged),
    "5235a950a2577ff5992b6712c73ed83b55bc861fc4a30c9f7f1cd204a53afe9a",
  );
  assert.equal(
    hash(home),
    "30720f2285a724318f2f600eb4c195c676998302317c6b2074ccc35b415ad965",
  );
  assert.equal(
    hash(section(corporatePersonal, "Review Workflows")),
    "66be1f807bd35c76101f8cc56c9f3a9072339d92161150d761b524951431e9b8",
  );
  assert.equal(
    hash(section(corporate, "Tool Output Selection")),
    "9791ebaf726a09444d292bf0bc4a233890d2814ceaa58f3c3576093a63a6dafd",
  );
});

test("handoff location is personal and task-log/report workflows are not deployed", () => {
  assert.match(
    instructions.homePersonal,
    /finished files intended for handoff in `~\/Downloads\/`/,
  );
  assert.match(
    instructions.corporatePersonal,
    /finished files intended for handoff in `~\/Downloads\/`/,
  );
  assert.doesNotMatch(
    instructions.corporate + instructions.corporateEngineering,
    /Downloads|Task Log|task-summary-log|promptLogs|task-report/,
  );
  assert.doesNotMatch(
    read("../default.nix") + read("../macos/export.nix"),
    /task-report|task-summary-log/,
  );
  assert.equal(
    existsSync(new URL("../skills/task-summary-log/SKILL.md", import.meta.url)),
    false,
  );
  assert.equal(
    existsSync(new URL("../scripts/task-report.py", import.meta.url)),
    false,
  );
});

test("team requirements retain their substantive contracts after moving into engineering", () => {
  const requirements = section(
    instructions.corporateEngineering,
    "Requirements Sources",
  );
  assert.equal((requirements.match(/^- /gm) ?? []).length, 5);
  for (const marker of [
    "Use a supplied task/document first",
    "Never substitute the current",
    "Use XTracker for current corporate tasks",
  ])
    assert.ok(requirements.includes(marker), marker);
  assert.match(requirements, /matching\s+digits.*is a lead, not proof/s);
  assert.match(
    requirements,
    /An access failure is not proof that no TZ exists/,
  );
  assert.match(requirements, /explicit user agreement for this task/);
  assert.match(
    requirements,
    /Missing required sources mean incomplete requirements coverage, not a code bug/,
  );
});
