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

State now is what the next session trusts, so it never says less than the newest Log line. When your work makes a line of it untrue, correct that line; do not add a dated update beside it. In a context that other sessions share, change only what your work changed.

## Prompt

Written for a session with no memory.

Sections, in this order:

1. One line telling the agent which folder or repository to work in.
2. Read first, as [[wikilinks]].
3. What to do.
4. Done looks like, ending with: write a Findings note with a verdict and the evidence.

No rules, no pasted context, no session ids. The copy button adds the rules when the prompt is copied.

Copy prompt copies only the first fenced block with no language. Fence code with a language (`bash`, `json`, `diff`), never a bare, `text` or `markdown` fence, unless that block is the whole prompt.

## Findings

Opens with a verdict callout. Then what changed, what was learned, the evidence, corrections to the Context notes, and the next steps.

Evidence is file:line, a command and its output, or a link. Mark each claim verified or assumed. Prefer the code, the live system and official docs over notes and memory.

## Status

Where long-running work stands, for the owner to read at a glance. Only for work that runs over days or waits on something; otherwise State now in the Context note is enough.

- One per task, kept up to date in place. Never a second one.
- Opens with a callout: where it stands, what it waits on, what happens next and when.
- No prompt in it. A prompt for the next session is a Prompt note.
- It covers this task only. The project's state stays in State now of the project context.

## After the last step

Work often goes on in the same session after the recipe is done: the owner says to build what was found. The notes go with it. After each piece of work, and before the session ends:

1. Add what changed and its evidence to the Findings note you wrote, under a dated heading, and correct the verdict if it moved. Start a second Findings note only for a separate question.
2. Append a Log line.
3. Correct State now in the project context, and the task's Status note if it has one.

## Comms

A message for the owner to send; never send it.

- Frontmatter: `to:` (person or channel), `via:` (Slack, Email, Teams or Other), `sent_at:` empty.
- Body: the message and nothing else. No heading, no notes to the owner.
- Concise and technical: the point or the ask first, then short bullet points. A link inline next to each claim wherever one exists.
- Copy message follows the same fence rule as Copy prompt.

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
