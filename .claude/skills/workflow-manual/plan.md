# workflow: manual, the Spec Kit parts of Step 1

This is for Step 1, before the issue exists. An issue that exists already is planned in the worktree,
as "Input" in `SKILL.md` says.

## Spec Kit in Step 1

- **Spec Kit spec flow**: offer it only when REFERENCE.md "Spec Kit" allows it. Run the skills in
  the main checkout, as REFERENCE.md "Planning mode" says.
- **Spec Kit bug triage**: offer it for a bug, when "Bug triage" in `BUG-TRIAGE.md` allows it. Check
  the slug, then run `/speckit-bug-assess "<symptom>" slug=<slug>` in the main checkout. Write a
  Constitution Check at the end of `assessment.md`. The approved plan is `assessment.md` with that
  check. When the check ends with `Mode: spec flow`, follow "Mode: spec flow" in `BUG-TRIAGE.md`. There
  is no issue yet, so its changes to the issue go in the ticket draft.

The files stay untracked; `workflow-branch` moves them into the worktree. Pass the planning folder
(`.specify/specs/<name>/` or `.specify/bugs/<slug>/`, still without the issue number) to
`workflow-ticket`. It adds the number to the folder and the `Spec:` or `Bug notes:` line to the issue.
