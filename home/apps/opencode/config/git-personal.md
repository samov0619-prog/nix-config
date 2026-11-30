## Git Workflow

- Create Git commits ONLY after a separate explicit user request to commit the
  current task changes. Review, completion and checkpoint requests do not authorize
  a commit. Without that request, leave changes uncommitted and report their state.
- Obtain explicit approval before rewriting history, integrating commits, changing
  the checkout, discarding files, mutating saved stashes or deleting/force-updating
  refs and worktrees. A general fix/review request does not authorize these actions.
- Keep approval-sensitive Git mutations at Ask; do not request or save Always
  approval for them. Use explicit subcommands and separate flags, not aliases,
  wrappers or combined options to bypass approval. Inspection and comparisons do
  not need mutation approval.
- Before creating a branch or commit, ALWAYS inspect the user's style with `git log --author="$(git config user.name)" --oneline --branches --remotes -n 15` and follow it.
