## Requirements Sources

- For code review under this corporate policy, establish the external task
  requirements/specification (TZ) before assessing task conformance. This rule
  comes from this shared engineering policy, not from the existence of an MR or a work-like
  hostname/branch. Use a supplied task/document first; otherwise discover it from
  the selected MR's description, title and source branch, or from the selected
  local branch/range when that is the review target. Never substitute the current
  checkout's task for an unrelated MR.
- Use XTracker for current corporate tasks. Use available, permitted read-only
  issue-tracker/Wiki MCP tools to read the task and its linked requirements.
  The configuration may expose `MCP-XTRACKER`, `MCP-WIKI` and `MCP-GITLAB`;
  discover actual tools and respect
  disabled/unavailable servers rather than guessing methods or enabling them.
  A task's own substantive acceptance criteria may be the requirements; a separate
  Wiki page is not mandatory when no additional specification is referenced.
- Verify the source's task relationship and relevant product/platform/release and
  revision from links, metadata and contents. A number in a branch, matching
  digits with another prefix or a similar document title is a lead, not proof.
  Read applicable acceptance criteria and API/UI contracts, not just search previews.
- If direct discovery does not identify an unambiguous applicable source, ask for
  the task/link or the specific ambiguity before claiming task conformance.
  If a source is evident and accessible, use it without asking the user to repeat
  it. An access failure is not proof that no TZ exists. Do not silently substitute
  code-inferred intent for required external requirements.
- A task without external requirements or an explicitly technical-only review is
  possible: use an explicit user agreement for this task, record its scope and
  alternate requirements basis, and do not ask again while it still applies.
  Missing required sources mean incomplete requirements coverage, not a code bug
  or permission to claim task conformance. Keep source IDs/revisions/sections and
  agreed clarifications with the assessment; check material requirements even
  when code looks technically sound.
