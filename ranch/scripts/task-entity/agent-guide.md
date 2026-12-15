# Agent guide: task notes

This guide is for an agent session that writes notes for a task in this vault. Copy for agent on a task puts the rules in the prompt; this guide says how each note is shaped. The installer overwrites this file on every install, so do not edit it here.

A task lives at `spice/tasks/<Task>/<Task>.md`. Its notes live in `spice/tasks/<Task>/notes/`, each with `type: task-doc` and a `kind`.

## Context

One per task.

Sections, in this order:

1. Goal.
2. State now.
3. Decisions and why.
4. Verified and assumed, kept apart.
5. Where things live.
6. Open questions.
7. Log.

A subtask's Context links the project context and never restates it.

## Prompt

Written for a session with no memory.

Sections, in this order:

1. How to use: the folder to start the session in, and the tool.
2. Read first.
3. What to do.
4. Done looks like.

No rules, no pasted context, no session ids. The copy button adds the rules when the prompt is copied.

## Findings

Opens with a verdict callout. Then what changed, what was learned, the evidence, corrections to the Context notes, and the next steps.

## Log

The last section of a Context note. One line per entry, newest last, append only:

`- <YYYY-MM-DD> · [[<task name>]] · <one sentence> · [[<note name>]]`

## Names

- A note is `<Title> (<task name>).md`.
- A second note of a kind is `<Kind> 2`, then `<Kind> 3`.
- Some notes carry their own title over their kind: a Review and a Dead end are
  Findings, a Brief and a Runbook are notes. Their second is `Review 2` and so on.
- A Questions note has one section per decision and ends each with an empty
  `Answer:` line. The owner writes the answer there; the next session reads it.
- A continuation is a new prompt in the same task, never a new task.

## Subtasks

A subtask is `<n> - <Title>`: a folder and a note of the same name inside its parent's folder. When a note of that name exists anywhere in the vault, add the project task's name in parentheses.

## Links

- Vault notes by wikilink: `[[Name]]`. A link by name still resolves after a finished task moves to `_done/`.
- Repositories by name or by a `~/` path.

## Style

The vault's `CLAUDE.md` decides note style when it says anything about it.
