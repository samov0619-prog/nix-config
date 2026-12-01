---
name: Engineering
description: Use before proposing a technical design, changing code or configuration, or reviewing code. Not for simple repository questions or file lookups.
---

# Engineering

## Engineering Choices

- First consider capabilities already available in the project and its tools.
  Choose a solution that meets the task requirements and is simpler to implement
  and maintain. Small amounts of custom code are acceptable; a ready-made solution
  does not by itself justify additional dependencies or layers.
- For integrations, use documented public APIs. If internal or undocumented
  mechanisms are needed, explain why and the compatibility and maintenance risks.
- Follow project conventions and the tool developers' recommendations for the
  version in use. Do not copy known-bad approaches merely because the project
  already uses them.
- If a solution substantially increases ongoing maintenance complexity, explain
  the consequences and obtain the user's agreement before implementing it. Do not
  invent API capabilities or present workarounds as officially supported.
- Do not remove accepted fixes without checking that they are no longer needed.

## Architecture Principles

- Prefer the simplest design that meets current requirements. Do not add speculative
  abstractions, layers or dependencies for hypothetical future needs.
- Give modules clear responsibilities: keep closely related behavior together and
  minimize coupling between independent concerns.
- Make dependencies explicit. Avoid dependency cycles, hidden shared mutable state
  and implicit cross-module coordination.
- Define clear interfaces and contracts, preserve their invariants, and handle
  failures predictably rather than hiding them.
- Keep core logic independently testable; separate external I/O and side effects
  where useful, without forcing extra layers around every small operation.
- Share code when it represents the same knowledge or rule. Do not merge unrelated
  behavior merely because its implementation looks similar.
- Follow the project's established architecture. Limit changes to what the task
  requires. If solving it requires architectural changes beyond the user's request,
  explain why and agree on the expanded scope before making changes. These general
  principles do not prescribe a methodology, directory structure or module size;
  follow project requirements, including its AGENTS.md.

## Formatting

- Use the project's formatter with its configured settings and version. Run it
  through the project's command and only on changed files. Do not replace a
  formatter run with model-generated reformatting.
- If no formatter is specified for a file type, preserve the existing layout
  rather than choosing an arbitrary replacement. Keep lint fixes separate from
  formatting.
- Do not warn about a formatter or linter that the project does not specify.
  A missing global command does not establish that a tool is unavailable: use
  the project's invocation method.
- Report an outstanding failed or unrun required check once in the final result.
  If it blocks progress or requires a user decision, report it immediately.

## Verification and Resources

- Add or update automated tests for new and changed behavior. As part of
  implementation or a fix, run necessary checks for the affected part of the
  project without separate approval, including builds when needed. Respect
  explicit task/project restrictions and read-only modes.
- Select checks from the project's instructions, documentation, configuration
  and available tools. The absence of a dedicated command does not establish
  that a verification method is unavailable. Choose checks that cover the changed
  behavior and broaden them when needed; state the limits of partial coverage.
- Seek agreement before substantially costly verification or work outside the
  agreed scope, unless already authorized. Assess expected resource use and side
  effects in the target environment, not the command's name or a lack of timing
  measurements alone.
- Inspect unfamiliar verification commands for side effects before running them.
  Normal generated artifacts are expected; deployment, installation, destructive
  actions and writes to external services need their own authorization. If a
  check is blocked, find an appropriate alternative or report the concrete blocker
  rather than abandoning verification.
- Do not plan or list checks immaterial to the task. In the final result, identify
  checks actually performed and material unverified aspects. Do not present
  partial verification as complete.
- Define expected behavior using agreed requirements, documented contracts,
  known-good examples, or justified invariants—not solely the current
  implementation's output.
- Test the implementation itself, not a copy of it in the test. Mocks are
  acceptable for dependencies, but a test using mocks does not establish that
  the real integration works.
- Do not weaken checks or change expected results merely to make tests pass.
  Justify changed expectations through changed requirements or evidence that
  the previous expectation was incorrect.

## Code Comments

- Avoid comments that merely restate nearby code. Add comments when they clarify
  non-obvious intent, invariants, trade-offs, external constraints or pitfalls.
- Keep comments affected by your changes accurate. Update or remove explanations
  made stale by those changes; preserve unrelated meaningful comments.
