# Task recipes: Copy for agent on a task

Requested by Will on 2026-12-14 ("a new button within to do tasks to copy prompt templates for different ways of setting up a self prompting / documenting task"; then "slice 1, your defaults"). This builds on the task notes and Claude loop work (specs `2026-11-12-task-notes-design.md` and `2026-11-13-task-flow-design.md` §2).

This spec covers slice 1 in full. Slices 2 to 4 are listed at the end and are not part of this work.

## Why

Will runs agent sessions out of task folders: a Context note, a Prompt note for a fresh session, a Findings note, and a project-wide Context on the parent task. He sets this up by typing a long prompt with three or four full paths each time. A survey of one consumer vault on 2026-12-14 (538 task notes of `type: task-doc`, 152 prompts read) measured what that costs:

- **The setup lands differently each time.** 30 of 248 tasks with notes have all three of Context, Prompt and Findings.
- **The rules drift.** "Update the project context when done" is in 11% of prompts, in three wordings that contradict each other. No Findings note says a Context was updated.
- **Paths go stale.** 139 of 152 prompts hard-code a vault root that exists on one machine only. 32 links died when a finished task moved to `_done/`.
- **A continuation becomes a new task.** 32 tasks are named Continuing, Part 2 or similar, against 3 folders with a second prompt.
- **Copy for Claude starts too late.** It exists only on a prompt note, so the first step is always typed by hand. Its trailer names findings, comms and handoff and says nothing about Context, the parent task or subtasks.
- **Two tools write into these folders:** opencode and Claude Code.

Inference, not quoted: the goal is that Will never types the setup prompt again, and that every session follows the same rules without the rules living in notes where they go stale.

## Rulings

- **A recipe is a prompt template that the button fills from the task when it is clicked.** The clipboard text is three parts in this order: the recipe's steps, the task facts, the rules.
- **Rules travel in the clipboard, never in a note.** A prompt note that an agent writes does not repeat the rules; the button adds them when the prompt is copied. (Ruling; cost if wrong: a prompt pasted by hand from the note, not through the button, arrives without rules.)
- **Vault paths in the clipboard are relative to the vault root.** The root is one line of the task facts, read from this device at click time.
- **Notes point at other notes with wikilinks, not paths.** A link by name still resolves after a task moves to `_done/`.
- **One rollup policy.** A session appends one dated line to the Log section of the project context. It does not edit other sections of a note it was not told to write. (Ruling; cost if wrong: a project context that needs a rewrite pass, which Checkpoint on the project task already does.)
- **Agents never change a task's `status`.** They list what is ready to mark done.
- **No vault writes.** Slice 1 only reads the vault and writes the clipboard, so it adds no gesture write and no new Dataview surface.
- **Stock recipes live in code.** They ship with the mechanism and improve with each release. Recipes that a vault owns are slice 4.
- **The button says "agent", not "Claude".** The prompt-note button `Copy for Claude` becomes `Copy for agent`.
- **Phones.** The menu is a `MenuPopover`, so it is a sheet on a phone. Nothing is hover-only.
- **Ranch mirrors.** Mirrors in `ranch/scripts/` equal their `platform/` source.

## 1. Where the button is

All three open the same menu through `TaskRecipes.openMenu({ app, taskPath, anchor })`.

- **Task card.** A `Copy for agent` button in the Notes section (`TaskDocs.render`), in one row with `+ Note`. It is not shown for a task under `_trash/`.
- **Prompt note header card.** `Copy for agent` replaces `Copy for Claude` in the same place and with the same visibility rule (`kind` is prompt and the task note exists). It does not open the menu: it copies the Run recipe with this note's prompt.
- **To-Do row.** The row's More actions menu gets `Copy for agent…`, which opens the recipe menu anchored to the More button.

The menu has the title `Copy for agent` and two sections:

| Section | Entry | Key |
| --- | --- | --- |
| Start a new session | Run this task | `run` |
| Start a new session | Investigate | `investigate` |
| For the session you are in | Checkpoint | `checkpoint` |
| For the session you are in | Set up project | `setup` |
| For the session you are in | Wrap up | `wrapup` |

Choosing an entry copies the text with `TaskDocs._copyText` and shows `<Entry> copied (<n> characters)`, or `Could not copy the <entry> recipe` for 5 seconds on failure.

## 2. Task facts

`TaskRecipes.gather(app, taskPath)` reads the vault and returns plain data. `TaskRecipes.facts(data)` is pure and turns it into the facts the recipes and the facts block use.

- **Vault root.** `adapter.getBasePath()` when the adapter has it, else blank.
- **Task.** Title, note name, vault path, status (`TaskEntity.taskState`).
- **Notes.** Every `type: task-doc` note in the task's `notes/` folder: name, kind (`TaskDocs.kindOf`), whether it is blank, `created_at`.
- **Blank.** `TaskDocs.isBlank(text)`, pure: true when nothing is left after removing the frontmatter, the `dataviewjs` blocks, headings, callout title lines with no text under them, HTML comments and white space. A header-only note and an unfilled skeleton are both blank.
- **Project task.** The top task of the folder chain under `spice/tasks/` (after any `_done/YYYY/MM/`). When the task has no parent it is its own project task.
- **Project context.** The project task's first `kind: context` note by `created_at`. When there is none, the path where it goes: `notes/Context (<Project task name>).md`.
- **Parent chain.** The titles from the project task down to this task.
- **Subtasks.** The task's direct subtasks, in card order, each with its status.
- **Project.** The `project` link's text, when set.

### Targets

`TaskRecipes.target(facts, kind)`, pure, names the note a recipe writes for a kind, so the agent never chooses a name:

1. the task's blank note of that kind, the oldest first; else
2. a new note. Its title is the kind's label for the first note of that kind in the folder and `<Label> <n>` after that, where n is the count of that kind's notes plus one. Its file is `<Title> (<Task name>).md`, with ` 2`, ` 3`, … added while a note of that name exists anywhere in the vault.

`context` is the exception: it has one note per task. Its target is the task's first context note, blank or not, else a new one.

The target carries `{ path, name, exists }`. Recipe text says `fill it` for an existing target and `create it from the skeleton below` for a new one.

### The facts block

Lines with nothing to say are left out.

```
Task facts (read from the vault on <YYYY-MM-DD HH:mm>):
- Vault root on this machine: <root>
- Task: "<title>" · <task path> · <open | done>
- Notes folder: <notes path>/
- Notes there now: "<name>" <kind>, <filled | blank> · …
- Parent chain: <A> › <B> › <this task>
- Project task: "<title>" · <path>
- Project context: <path> (<exists | not written yet>)
- Subtasks: "<title>" <status> · …
- Project: <name>
```

- With no notes the line reads `Notes there now: none`.
- `Parent chain` and `Project task` are left out when the task is the project task.
- With a blank root the first line reads: `Vault root: not known on this device. The vault is named "<vault name>". Find it, and stop if you cannot.`

## 3. The rules

`TaskRecipes.rules(facts)`, pure. The same text follows every recipe.

```
Rules for this vault. They apply to every step above.
1. Every vault path here is relative to the vault root in the task facts. If that folder does not exist, stop and say so.
2. Before you write a note, read <guide path>. If it is missing, carry on with these rules.
3. Write only to the notes named above. To add a note that is not named, name it "<Title> (<task name>).md" and start it from the skeleton below.
4. In a note, point at other vault notes with [[wikilinks]], never with a full path: a task's folder moves when the task is finished. To open [[Name]], find Name.md under spice/tasks/.
5. Keep each note's frontmatter and the two dataviewjs blocks under it. Write below them.
6. Never change a task's status. In your report, list the tasks that are ready to mark done.
7. Nothing here approves a push, a pull request, a merge, a change to production or to another team's system, or a message sent to a person. Ask first. Reading and local commands need no ask.
8. Never write a secret, a token or customer data into a note.
9. Set session: in the frontmatter of each note you write to this session's id or link.
10. Finish with a report of ten lines or fewer: the verdict first, then the notes you wrote, the log line you added, and what needs the owner.

Skeleton for a new note (set kind and title; created_at is the time you write it):
<TaskDocs.compose('findings', 'Findings', <task name>, '<ISO time>')>
```

- **The skeleton is generated, not typed.** It is the output of `TaskDocs.compose`, so it cannot drift from what `+ Note` writes.
- **The guide path** is the installed path of the agent guide (§5).
- **The log line** is defined once, as `TaskRecipes.logStep(facts, noteName)`, and every recipe uses it:
  - for a subtask: `Append one line to the Log section at the end of <project context path> (add the section if it is missing): "- <YYYY-MM-DD> · [[<task name>]] · <one sentence> · [[<note name>]]".`
  - for the project task: the same line, into the Log section of its own Context note. When that note does not exist the step is left out, except in Checkpoint and Set up project, which create it.

## 4. The recipes

`TaskRecipes.render(key, facts, opts)`, pure, returns steps, a blank line, the facts block, a blank line, the rules. `<read first>` below is the ordered list of what exists: the project context (when it exists and is not this task's own), this task's Context note (when filled), then the task note.

### Run this task

With a filled prompt note (the newest filled `kind: prompt` note, or the note whose header card was clicked), the steps are that note's prompt (`TaskDocs.extractPrompt`), then:

```
When the work is done:
1. Write what you did and what you found to <findings target> (<fill it | create it from the skeleton below>).
2. <log step, naming the findings note>
```

With no filled prompt note:

```
Do this task: "<title>".
Read first, in this order: <read first>. The ask is the task note's text.
```

followed by the same `When the work is done` steps.

### Investigate

```
Investigate the task "<title>" and report. Change nothing outside the notes named here: no code, no infrastructure, no messages.
Read first, in this order: <read first>. The question is the task note's text.
Write <findings target> (<fill it | create it …>) with these sections, in this order:
1. Verdict: three lines or fewer.
2. What is true today: each fact with how you checked it.
3. Options: for each one, what it is, what it costs and what could go wrong.
4. Recommendation.
5. Not verified: what you assumed, and why you could not check it.
6. Questions for the owner.
Then: <log step, naming the findings note>
```

### Checkpoint

```
Checkpoint this session for the task "<title>", so that a session with no memory can continue from the notes alone.
1. <Rewrite | Create> <context target>: the goal, the state now, the decisions made and why, what is verified and what is assumed, where things live (repositories, branches, links) and the open questions. Keep its Log section.
2. Write the continuation prompt to <prompt target> (<fill it | create it …>). Start it with how to use it: the folder to start the session in, and the tool. Then what to read first (as [[wikilinks]]), where the work stands, the next steps in order, and what done looks like. Do not paste the context into the prompt; point at the Context note. Do not repeat these rules in it; the copy button adds them.
3. <log step, naming the prompt note>
4. Reply with the name of the prompt note, so the owner can copy it into a new session.
```

A filled prompt note is never overwritten: the prompt target is a blank prompt note or a new `Prompt <n>`. The newest filled prompt is the current one (derived, not stored).

### Set up project

```
Set up the task "<title>" as a project that documents itself: one subtask per step, each with its own Context and Prompt, and one project context that every session reads.
The plan comes from the task note, the notes listed in the task facts and what this session already knows. If that is not enough to plan from, say what is missing and stop.
1. <Rewrite | Create> the project context <context target>: the goal, the state now, the decisions, the constraints, where things live, the steps in order (one line each, as [[links]] to the subtasks), and a Log section at the end.
2. Make one subtask per step. The subtasks that exist are in the task facts: keep them and their names. Create a missing one as a folder and a note of the same name, "<n> - <Title>", under <task folder>/, from the task skeleton below.
3. In each subtask, write notes/Context (<subtask name>).md: only what that step needs beyond the project context. Link the project context; do not restate it.
4. In each subtask, write notes/Prompt (<subtask name>).md for a session with no memory: how to use it (the folder to start the session in, and the tool), what to read first, what to do, and what done looks like. Do not repeat these rules in it; the copy button adds them.
5. Do not create Findings notes. The session that does the work writes them.
6. Reply with a table: step, subtask, where to run it, what it waits on.

Skeleton for a new subtask (set title and created_at):
<TaskEntity.composeNote for an open subtask of this task, with the parent's project>
```

- When run on a subtask, the recipe still sets up the task it was clicked on; the project context in step 1 is that task's own Context note.
- The task skeleton is generated from `TaskEntity.composeNote`, so it cannot drift from what the task dialog writes.

### Wrap up

```
Wrap up this session's work on the task "<title>".
1. Write <findings target> (<fill it | create it …>): the verdict in three lines or fewer, what you changed (with links to pull requests and commits), what you learned, the evidence, what in the Context notes is now wrong, and the next steps.
2. Bring the state-now part of <context note> up to date.
3. <log step, naming the findings note>
4. In your reply, list the tasks that are ready to mark done.
```

Step 2 is left out when the task has no Context note.

## 5. The agent guide

`platform/mechanisms/task-entity/agent-guide.md` installs to `{{scripts_path}}/task-entity/agent-guide.md` and is overwritten on every install. It holds what does not fit in ten rules and does not change per task:

- **Context.** One per task. Sections: goal; state now; decisions and why; verified and assumed, kept apart; where things live; open questions; Log. A subtask's Context links the project context and never restates it.
- **Prompt.** Written for a session with no memory. Sections: how to use (folder, tool); read first; what to do; done looks like. No rules, no pasted context, no session ids.
- **Findings.** Opens with a verdict callout. Then what changed, what was learned, evidence, corrections to the Context notes, next steps.
- **Log.** The last section of a Context note. One line per entry, newest last, in the format of §3. Append only.
- **Names.** `<Title> (<task name>).md`; a second note of a kind is `<Kind> 2`. A continuation is a new prompt in the same task, never a new task.
- **Subtasks.** `<n> - <Title>`, folder and note of the same name. When a note of that name exists anywhere in the vault, add the project task's name in parentheses.
- **Links.** Wikilinks to vault notes. Repositories by name or `~/` path.
- **Style.** The vault's `CLAUDE.md` decides note style when it says anything about it.

`TaskRecipes.GUIDE` is the guide's vault path. If the installer cannot place a markdown file under `{{scripts_path}}`, use the nearest path it can, and keep one constant.

## 6. Code

- **New file** `platform/mechanisms/task-entity/task-recipes.js`, class `TaskRecipes`, listed in the mechanism manifest's `files[]` and `customjs_classes`, mirrored to `ranch/scripts/task-entity/`.
  - Pure: `RECIPES`, `facts`, `target`, `rules`, `logStep`, `factsBlock`, `render`.
  - Reads the vault: `gather`, `openMenu`.
- **`task-docs.js`.**
  - Add `isBlank` (pure).
  - The prompt note's button becomes `Copy for agent` and calls `TaskRecipes.render('run', …)` with that note.
  - Add the `Copy for agent` button to the Notes section.
  - Remove `claudeContext` and `forClaude` and their instance wrappers.
- **`task-today-list.js`.** The More actions entry.
- **`manifest.json`.** The new files. The `spice/tasks/<Task>/notes/` row of `claude_surface` gains: `session:` on any note a session writes; link other notes with wikilinks; the guide's path.
- **`README.md`.** A Recipes section; the Copy for Claude paragraph is replaced.

## 7. Tests

`platform/test/run-task-recipes.js`, added to `platform/test/preflight-manifest.json`. Every check below is on pure functions with plain data, except the menu check.

- **Paths.** In every recipe's output, the vault root appears once, in the facts block, and no other line contains it.
- **Rules.** Each of the ten rules is present in every recipe's output. Each rule has its own check, and that check fails when the rule's line is removed from `rules`.
- **Skeletons.** The note skeleton equals `TaskDocs.compose` output. The subtask skeleton parses with `TaskEntity.parseNote` as an open task whose parent is this task.
- **Targets.**
  - A blank Prompt is filled.
  - A filled Prompt gives `Prompt 2 (<Task>)`, and two give `Prompt 3`.
  - A name taken elsewhere in the vault gets a suffix.
  - Context never gets a second note.
- **Blank.** A header-only note, a headings-only skeleton and an empty-callout skeleton are blank; one line of text is not.
- **Project task.** A subtask's log step names the project context; the project task's names its own Context; a task under `_done/YYYY/MM/` resolves its real current path.
- **Run.** With a filled prompt the steps start with that prompt's text; without one they start with `Do this task`.
- **No root.** A blank vault root gives the "not known on this device" line and no absolute path.
- **Left out.** Wrap up on a task with no Context has no step 2. A project task has no Parent chain or Project task line.
- **Menu.** `openMenu` passes five entries in two sections to `MenuPopover.open`, and falls back to copying `run` when `MenuPopover` is missing.
- **`run-task-docs.js`.** The `forClaude` checks go; the button's label and its call into `TaskRecipes` are checked.

## Slice 1c: template audit (2026-12-14)

An audit of all nineteen templates, and the owner's report that Draft message showed a Findings skeleton, changed these:

- **Skeletons.** Each recipe's note skeleton is drawn for the note it writes (`skeletonNote`): Draft message a comms note, Plan first a plan note, Checkpoint and Split the next Prompt, and so on. Plan my day and Week in review write no note and carry none. Every step that creates a note names its kind and title.
- **Rules.** Rule 3 gives way to a step that names a wider scope (Tidy, a wiki runbook). Rule 9 sets `session:` only when the session knows its id. Rule 10 lets a longer reply a step asks for (a message, table, plan or list) come before the report.
- **Rigor.** Investigate, Review, Plan and Brief ask for primary sources, evidence per claim (file:line, command and output, links), verified kept apart from assumed, at least two options, and an attempt to disprove the leading answer.
- **Comms.** Concise, technical, bullet points, a link inline next to each claim; `via:` is one of Slack, Email, Teams or Other; the body is the message only.
- **Copy buttons.** Notes written for Copy prompt and Copy message fence code only with a language, since those buttons copy the first bare fenced block.
- **Log.** When the project context does not exist, the log step says to create it first. Run subtasks in parallel writes every Log line itself after the subagents return.
- **Facts.** Subtasks list as `"<title>" [[<name>]] <status>`.
- **Menu.** The desktop dropdown opens above its button when the room below is short, and its height never runs past the window.

## Slice 1d: Prompt for tomorrow (2026-12-15)

A seventeenth task recipe, for the end of a day of work that needs checking the next morning. In the session it: brings this task's Context up to date with the state, what shipped, the tests and how to rerun them, the observability (dashboards, alerts, log queries such as New Relic) and the tickets (Azure DevOps, Jira); lists the ticket updates and makes the approved ones after one ask; creates or reuses a "<n> - Validate Next Day" subtask of the project task with `due:` the next day, so it lands on tomorrow's To-Do and Plan my day marks it prompt ready; and writes that subtask's Prompt: one check per thing that must work, where to look, healthy versus broken, and the rollback or fix path, with a rollback, a production change or a message left for the owner's yes.

## Slice 1e: follow-through (2026-12-29)

From two weeks of use in a work vault. Notes written by a recipe were well formed, but the owner mostly runs Investigate and then keeps working in the same session for days, and no recipe covered that: State now fell behind its own Log in about half of the projects, and in several no Findings note held the implementation.

- **State now follows the Log.** This replaces the ruling "One rollup policy". The log step now also corrects the State now section of the project context, only where the work changed it. The recipes whose own steps update that note do not say it twice. Tidy project checks State now against the later Log lines.
- **Rule 11.** Work done after the last step goes into the notes too: a dated heading in the Findings, a Log line, State now.
- **Rule 7 (owner's ruling, 2026-12-29).** A session that may change code pushes, opens the pull request and merges it once its checks pass, with no approver. It does not get around a check or review the repository requires. Other production changes, another team's system, deleting data and messages to people still wait for a yes.
- **Rule 3** names a new note after the task whose folder it goes in, not the task that was clicked. **Rule 9** says where the session id is, after `session:` fell from 27 of 27 notes to 30 of 36 under the softer wording.
- **Same session only.** The recipes for the session you are in stop when the conversation holds no work on the task; pasted into a new session they rebuilt it from the notes. Draft message stops only when there are no Findings to draft from.
- **Empty task notes.** Most tasks had nothing written in them, while three recipes said the ask was the task note's text. Run, Investigate and Plan first now take the title and what the owner typed with the prompt, or ask.
- **Menu.** The three recipes last used on the device come first, under Recent; the full list below keeps its order. Checkpoint is labelled Save and continue later; its key is still `checkpoint`.
- **Prompt for tomorrow** makes a top-level task, `Validate <project task>`, in place of the "<n> - Validate Next Day" subtask of slice 1d. A subtask lists only on its parent's card (#986, #990), so the check never showed on tomorrow's To-Do or in Plan my day. The skeleton carries its title and due date.
- **Resume** shows on any note with `session:`, not only a handoff, and gives an opencode id (`ses_...`) `opencode --session <id>`.
- **`status` kind.** Sessions wrote 15 Status notes as `kind: handoff`, so each offered Copy prompt over text that is not a prompt. A Status note has no copy button; a filled one is read first, and every recipe that logs its work keeps it current.

## Later slices (not this work)

- **Slice 2.** The button creates the notes a recipe names, so no agent creates a note; blank notes shown as blank on the card.
- **Slice 3.** A derived project board on the parent task (per subtask: Context, Prompt, Findings filled, reported but open).
- **Slice 4.** Recipes a vault owns, as notes; a second menu group (orchestrate subtasks, one worker per repository, validate, draft a message, debrief).

## Order of work

One PR:

1. `task-recipes.js` pure functions with `run-task-recipes.js`.
2. `isBlank`, `gather`, `openMenu`.
3. The three buttons.
4. The agent guide, the manifest, the README.
