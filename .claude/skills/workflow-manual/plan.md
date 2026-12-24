# workflow: manual, the Spec Kit parts of Step 1

Moved out of `SKILL.md` in this folder, which holds "Input" and Steps 0 to 7. "Reading these files"
in `REFERENCE.md` says when to read this file. The text below is for Step 1, before the issue
exists. An issue that exists already is planned in the worktree, not in the main checkout, as "Input"
in `SKILL.md` says.

## Spec Kit in Step 1

- **Spec Kit spec flow**: offer it only when REFERENCE.md "Spec Kit" allows it. Run the skills in
  the main checkout, as REFERENCE.md "Planning mode" says. The spec files stay untracked;
  `workflow-branch` moves them into the worktree.
- **Spec Kit bug triage** (`BUG-TRIAGE.md`): offer it for a bug, when "Bug triage" there allows
  it. Check the slug, then run `/speckit-bug-assess "<symptom>" slug=<slug>` in the main checkout. Write
  a Constitution Check at the end of `assessment.md`. The approved plan is `assessment.md` with that
  check.
  The notes stay untracked; `workflow-branch` moves them into the worktree.

With Spec Kit, also pass the planning folder (`.specify/specs/<name>/` or `.specify/bugs/<slug>/`, still
without the issue number). `workflow-ticket` adds the number to the folder and the `Spec:` or
`Bug notes:` line to the issue.
