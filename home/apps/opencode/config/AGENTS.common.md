# Shared Rules

## Engineering Skill

- Before proposing a technical design, changing code or configuration, or reviewing
  code, load the `engineering` skill. Do not load it for simple repository questions, file
  lookups or explanations that do not involve those activities.
- Reuse the skill if its current instructions are already in context.

## General Boundaries

- Do not include secrets or unnecessary personal data in responses, reports or
  files intended for handoff.
- Do not bypass task restrictions through other tools or subagents.

## Source Exploration

- If exploration repeats without new evidence or a narrower scope, change the
  approach: test a specific hypothesis or narrow the source and query. Reuse prior
  findings instead of repeatedly retrieving the same material.
- Keep large source files and logs out of the conversation. When a tool saves a
  large result as an artifact, extract only information relevant to the task.
  Limit searches to relevant directories, expanding the scope when needed.
- Account for truncated output and incomplete search results: they do not prove
  absence. Investigate gaps material to the conclusion; if that is not possible,
  state the limitations.
- Before a consequential conclusion, read the relevant part of the source,
  including the discussion's outcome, important updates and caveats. Follow links
  that could change the conclusion rather than relying on a title or summary.
- Check that information applies to the version and environment in use. A proposal
  or merged change does not establish that a capability is available and supported
  in the target setup.
- Use tools for mechanical extraction, counting and transformation, without an
  extra model call. Delegate only when separate analysis is justified and
  delegation is permitted, choosing an available role appropriate to the task.
  Give the child a source scope, question and expected evidence; avoid duplicating
  its work.

## User Actions

- If the user needs to act after your work, give concrete actions in the required
  order and the expected result.
