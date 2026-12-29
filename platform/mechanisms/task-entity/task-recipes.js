class TaskRecipes {

    // Copy for agent: prompt recipes for an agent session on a task. A recipe
    // is a prompt template filled from the task when it is clicked; the
    // clipboard text is the recipe's steps, the task facts, then the rules
    // every session follows. Nothing here writes to the vault: it reads the
    // task and its notes and writes the clipboard.
    // Spec: Docs/superpowers/specs/2026-12-14-task-recipes-design.md.
    //
    // Pure: RECIPES, facts, target, rules, logStep, factsBlock, render.
    // Reads the vault: gather, copy, openMenu.

    facts(data) { return TaskRecipes.facts(data); }
    target(facts, kind) { return TaskRecipes.target(facts, kind); }
    titled(facts, kind, title) { return TaskRecipes.titled(facts, kind, title); }
    scopeFacts(data) { return TaskRecipes.scopeFacts(data); }
    renderScope(key, facts) { return TaskRecipes.renderScope(key, facts); }
    gatherScope(app, opts) { return TaskRecipes.gatherScope(app, opts); }
    copyScope(app, key, opts) { return TaskRecipes.copyScope(app, key, opts); }
    openScopeMenu(opts) { return TaskRecipes.openScopeMenu(opts); }
    get SCOPE_RECIPES() { return TaskRecipes.SCOPE_RECIPES; }
    rules(facts) { return TaskRecipes.rules(facts); }
    logStep(facts, noteName, opts) { return TaskRecipes.logStep(facts, noteName, opts); }
    factsBlock(facts) { return TaskRecipes.factsBlock(facts); }
    render(key, facts, opts) { return TaskRecipes.render(key, facts, opts); }
    gather(app, taskPath) { return TaskRecipes.gather(app, taskPath); }
    copy(app, taskPath, key, opts) { return TaskRecipes.copy(app, taskPath, key, opts); }
    openMenu(opts) { return TaskRecipes.openMenu(opts); }
    get RECIPES() { return TaskRecipes.RECIPES; }
    get GUIDE() { return TaskRecipes.GUIDE; }

    /**
     * The vault path of the agent guide (agent-guide.md, installed next to
     * this file by the task-entity manifest). Rule 2 names it.
     */
    static get GUIDE() { return 'ranch/scripts/task-entity/agent-guide.md'; }

    static get TITLE() { return 'Copy for agent'; }

    /** The menu entries, in order, with the section each sits in. */
    static get RECIPES() {
        return [
            { key: 'run', label: 'Run this task', section: 'Start a new session', hint: 'New session. Runs the task\'s prompt (or the task note), then writes Findings and a Log line.' },
            { key: 'investigate', label: 'Investigate', section: 'Start a new session', hint: 'New session. Looks into the question without changing anything; writes Findings with a verdict, options and a recommendation.' },
            { key: 'plan', label: 'Plan first', section: 'Start a new session', hint: 'New session. Writes a Plan note and stops for your yes before changing anything.' },
            { key: 'review', label: 'Review', section: 'Start a new session', hint: 'New session. Checks the last Findings against the real system and writes a Review of what held up.' },
            { key: 'runbook', label: 'Make a runbook', section: 'Start a new session', hint: 'New session. Turns the finished work into step-by-step instructions for next time.' },
            { key: 'setup', label: 'Set up project', section: 'Project', hint: 'Paste into the session that knows the plan. Writes the project context and one subtask per step, each with a Context and a Prompt.' },
            { key: 'split', label: 'Split this task', section: 'Project', hint: 'Current session. Breaks this task into subtasks, each with a Context and a Prompt, instead of a Part 2 task.' },
            { key: 'parallel', label: 'Run subtasks in parallel', section: 'Project', hint: 'New session. Runs every open subtask at once, one subagent each; each writes its own Findings.' },
            { key: 'brief', label: 'Brief me', section: 'Project', hint: 'New session. Read-only status of the whole project: done, in flight, blocked, next. Writes a Brief note.' },
            { key: 'tidy', label: 'Tidy project', section: 'Project', hint: 'New session. Fixes broken links and missing Log lines across the project and lists blank notes. Deletes nothing.' },
            { key: 'checkpoint', label: 'Save and continue later', section: 'For the session you are in', hint: 'Current session, when it is full or you are stopping. Saves the context and writes a handoff Prompt for a fresh session.' },
            { key: 'questions', label: 'Questions for me', section: 'For the session you are in', hint: 'Current session. Stops and writes the decisions it needs from you, with options and a recommendation. You answer in the note.' },
            { key: 'draft', label: 'Draft message', section: 'For the session you are in', hint: 'Current session. Drafts a Slack, ticket or PR message into a Comms note for you to send. Never sends it.' },
            { key: 'park', label: 'Park follow-ups', section: 'For the session you are in', hint: 'Current session. Turns side issues it noticed into new tasks, after your yes. Does none of them.' },
            { key: 'stop', label: 'Stop and record', section: 'For the session you are in', hint: 'Current session, when it went wrong. Records what was tried and why it failed, so no one repeats it.' },
            { key: 'tomorrow', label: 'Prompt for tomorrow', section: 'For the session you are in', hint: 'Current session, end of day. Records status, tests, monitoring and tickets, then makes a top-level task due tomorrow to check it all works.' },
            { key: 'wrapup', label: 'Wrap up', section: 'For the session you are in', hint: 'Current session, when the work is done. Writes Findings, updates the Context, logs it and lists tasks ready to mark done.' },
        ];
    }

    static _cjs() {
        try { return (typeof window !== 'undefined' && window.customJS) || {}; } catch (_e) { return {}; }
    }

    static _str(v) { return v == null ? '' : String(v).trim(); }

    static _baseOf(path) { return String(path == null ? '' : path).split('/').pop().replace(/\.md$/i, ''); }

    static _dirOf(path) {
        const p = String(path == null ? '' : path);
        const i = p.lastIndexOf('/');
        return i < 0 ? '' : p.slice(0, i);
    }

    /** Created first first; a note with no created_at after the rest. */
    static _byCreated(a, b) {
        const ca = TaskRecipes._str(a && a.created_at);
        const cb = TaskRecipes._str(b && b.created_at);
        if (ca !== cb) {
            if (!ca) return 1;
            if (!cb) return -1;
            return ca < cb ? -1 : 1;
        }
        return String((a && a.name) || '').localeCompare(String((b && b.name) || ''));
    }

    /** A kind's label, as TaskDocs.KINDS spells it: context → Context. */
    static _label(kind) {
        const s = String(kind || 'note');
        return s.charAt(0).toUpperCase() + s.slice(1);
    }

    /**
     * The subtasks in the order the task card lists them
     * (TaskNoteView._orderedChildren): open ones by sibling_rank, unranked
     * last in the order given, then finished ones newest first. Deleted ones
     * are left out.
     */
    static _cardOrder(list) {
        const rankOf = (t) => {
            const v = t ? t.sibling_rank : null;
            if (typeof v === 'number') return isFinite(v) ? v : null;
            if (typeof v !== 'string' || v.trim() === '') return null;
            const n = Number(v);
            return isFinite(n) ? n : null;
        };
        const live = (Array.isArray(list) ? list : []).filter((t) => t && t.status !== 'deleted');
        const open = live.filter((t) => t.status === 'open').map((t, i) => ({ t, i, r: rankOf(t) }))
            .sort((a, b) => {
                if (a.r == null && b.r == null) return a.i - b.i;
                if (a.r == null) return 1;
                if (b.r == null) return -1;
                return (a.r - b.r) || (a.i - b.i);
            })
            .map((x) => x.t);
        const done = live.filter((t) => t.status !== 'open')
            .sort((a, b) => String(b.completed_at || '').localeCompare(String(a.completed_at || '')));
        return open.concat(done);
    }

    /**
     * A new note's path in `notesFolder`: `<title> (<task name>).md`, with
     * " 2", " 3", … added while a note of that name exists anywhere in the
     * vault (`taken` holds lowercased basenames).
     */
    static _newNote(notesFolder, title, taskName, taken) {
        const t = taken instanceof Set ? taken : new Set();
        const base = title + ' (' + taskName + ')';
        let name = base;
        for (let n = 2; t.has(name.toLowerCase()) && n < 10000; n++) name = base + ' ' + n;
        return { path: notesFolder + '/' + name + '.md', name, title, exists: false };
    }

    /**
     * The facts the recipes use, from what gather read. Pure.
     * data = {
     *   now: 'YYYY-MM-DD HH:mm', iso, root, vaultName,
     *   task: { path, title, status, project, project_slug, blank },
     *   notes: [{ path, kind, title, blank, created_at, mtime, prompt }],
     *   chain: [{ path, title }] from the project task down to the task's parent,
     *   projectNotes: [{ path, kind, created_at }] (the project task's notes),
     *   subtasks: [{ path, title, status, sibling_rank, completed_at }],
     *   taken: [lowercased basename, …] (every note in the vault),
     * }
     */
    static facts(data) {
        const d = data || {};
        const t = d.task || {};
        const taskPath = String(t.path || '');
        const taskName = TaskRecipes._baseOf(taskPath);
        const folder = TaskRecipes._dirOf(taskPath);
        const notesFolder = folder + '/notes';
        const taken = new Set((Array.isArray(d.taken) ? d.taken : []).map((n) => String(n).toLowerCase()));
        const notes = (Array.isArray(d.notes) ? d.notes : []).map((n) => ({
            path: String(n.path || ''),
            name: TaskRecipes._baseOf(n.path),
            kind: String(n.kind || 'note'),
            title: TaskRecipes._str(n.title) || TaskRecipes._baseOf(n.path),
            blank: !!n.blank,
            created_at: TaskRecipes._str(n.created_at),
            mtime: Number(n.mtime) || 0,
            prompt: String(n.prompt || ''),
        }));
        const chain = (Array.isArray(d.chain) ? d.chain : []).map((c) => ({
            path: String(c.path || ''),
            name: TaskRecipes._baseOf(c.path),
            title: TaskRecipes._str(c.title) || TaskRecipes._baseOf(c.path),
        }));
        const task = {
            path: taskPath,
            name: taskName,
            title: TaskRecipes._str(t.title) || taskName,
            status: String(t.status || 'open'),
            folder,
            notesFolder,
            project: TaskRecipes._str(t.project),
            project_slug: TaskRecipes._str(t.project_slug),
            blank: !!t.blank,
        };
        const isProject = chain.length === 0;
        const projectTask = isProject ? { path: task.path, name: task.name, title: task.title } : chain[0];
        const contextOf = (list) => list.filter((n) => n.kind === 'context').sort(TaskRecipes._byCreated)[0] || null;
        const ownContext = contextOf(notes);
        let projectContext;
        if (isProject) {
            projectContext = ownContext
                ? { path: ownContext.path, name: ownContext.name, exists: true }
                : TaskRecipes._newNote(notesFolder, TaskRecipes._label('context'), taskName, taken);
        } else {
            const pNotes = (Array.isArray(d.projectNotes) ? d.projectNotes : []).map((n) => ({
                path: String(n.path || ''), name: TaskRecipes._baseOf(n.path), kind: String(n.kind || 'note'), created_at: TaskRecipes._str(n.created_at),
            }));
            const pc = contextOf(pNotes);
            projectContext = pc
                ? { path: pc.path, name: pc.name, exists: true }
                : TaskRecipes._newNote(TaskRecipes._dirOf(projectTask.path) + '/notes', TaskRecipes._label('context'), projectTask.name, taken);
        }
        const subtasks = TaskRecipes._cardOrder((Array.isArray(d.subtasks) ? d.subtasks : []).map((s) => ({
            path: String(s.path || ''),
            name: TaskRecipes._baseOf(s.path),
            title: TaskRecipes._str(s.title) || TaskRecipes._baseOf(s.path),
            status: String(s.status || 'open'),
            sibling_rank: s.sibling_rank,
            completed_at: s.completed_at,
        })));
        return {
            now: String(d.now || ''),
            date: String(d.now || '').slice(0, 10),
            iso: String(d.iso || ''),
            root: TaskRecipes._str(d.root),
            vaultName: TaskRecipes._str(d.vaultName),
            task,
            notes,
            chain,
            isProject,
            projectTask,
            projectContext,
            ownContext,
            subtasks,
            taken,
        };
    }

    /**
     * The note a recipe writes for `kind`, so the agent never picks a name:
     * the task's oldest blank note of that kind; else a new note titled with
     * the kind's label (`<Label> <n>` when the task has notes of that kind
     * already). A task has one context note: its first, blank or not. Pure.
     * → { path, name, title, exists }
     */
    static target(facts, kind) {
        const f = facts || {};
        const notes = Array.isArray(f.notes) ? f.notes : [];
        const k = String(kind || 'note');
        const mine = notes.filter((n) => n.kind === k).sort(TaskRecipes._byCreated);
        const pick = k === 'context' ? mine[0] : mine.find((n) => n.blank);
        if (pick) return { path: pick.path, name: pick.name, title: pick.title, exists: true };
        const label = TaskRecipes._label(k);
        const title = mine.length ? label + ' ' + (mine.length + 1) : label;
        return TaskRecipes._newNote(f.task.notesFolder, title, f.task.name, f.taken);
    }

    /**
     * Like target, for a note of `kind` with its own title (Review, Brief,
     * Dead end, Runbook): the task's oldest blank note of that kind whose
     * title starts with `title`; else a new note `<title>`, or
     * `<title> <n>` when the task has notes of that title already. Pure.
     */
    static titled(facts, kind, title) {
        const f = facts || {};
        const notes = Array.isArray(f.notes) ? f.notes : [];
        const k = String(kind || 'note');
        const t = String(title || TaskRecipes._label(k));
        const same = notes.filter((n) => n.kind === k && (n.title === t || n.title.indexOf(t + ' ') === 0)).sort(TaskRecipes._byCreated);
        const pick = same.find((n) => n.blank);
        if (pick) return { path: pick.path, name: pick.name, title: pick.title, exists: true };
        return TaskRecipes._newNote(f.task.notesFolder, same.length ? t + ' ' + (same.length + 1) : t, f.task.name, f.taken);
    }

    /** How to write target \`t\`: fill it, or create it from the note skeleton with its kind and title. */
    static _how(t, kind) {
        if (t && t.exists) return 'fill it';
        return 'create it from the note skeleton below, with kind: ' + String(kind || 'note') + ' and title: "' + (t ? t.title : '') + '"';
    }

    /** "<path> (fill it)" or "<path> (create it … kind … title …)". */
    static _at(t, kind) { return t.path + ' (' + TaskRecipes._how(t, kind) + ')'; }

    /**
     * Copy prompt and Copy message copy only the first fenced block with no
     * language (TaskDocs.extractPrompt), so a note written for them must not
     * hold one unless it is the whole text.
     */
    static get FENCE() {
        return 'Write it as plain markdown. Fence code only with a language (```bash, ```json, ```diff), never with a bare, text or markdown fence: the copy button copies only the first such block.';
    }

    /**
     * The step that appends one line to the Log section of the project
     * context and corrects its State now section. On the project task that
     * is its own Context note. When the project context does not exist the
     * step says to create it first, unless opts.creating and this is the
     * project task. opts.creating: the recipe's own steps create or update
     * this task's Context, so on the project task State now is done already.
     * opts.state false leaves State now out. Pure.
     */
    static logStep(facts, noteName, opts) {
        const f = facts || {};
        const pc = f.projectContext || {};
        const line = '"- <YYYY-MM-DD> · [[' + f.task.name + ']] · <one sentence> · [[' + noteName + ']]"';
        const o = opts || {};
        const own = !!(f.isProject && o.creating);
        const at = TaskRecipes._statusPath(f);
        const status = at && o.state !== false ? ' If this work changed what ' + at + ' says, update that note in place.' : '';
        if (pc.exists || own) {
            return 'Append one line to the Log section at the end of ' + pc.path + ' (add the section if it is missing): ' + line + '.'
                + (own || o.state === false ? '' : ' ' + TaskRecipes.STATE_NOW) + status;
        }
        return 'Append one line to the Log section at the end of ' + pc.path + ': ' + line
            + '. That note is not written yet: create it first (kind: context, title: "Context") with the goal, the state now and a Log section.' + status;
    }

    /** The path of the task's newest filled Status note, or ''. */
    static _statusPath(f) {
        const filled = TaskRecipes._filled({ notes: f.notes || [] }, 'status', '');
        return filled.length ? filled[filled.length - 1].path : '';
    }

    /** What every log step adds, so the context never says less than its own Log. */
    static get STATE_NOW() {
        return 'Then correct the State now section of that note where this work changed it (add the section if it is missing), and leave the rest of the note as it is.';
    }

    /**
     * Where the ask is: the task note's text or, when nothing is written
     * there, the title and what the owner typed with the prompt. `word` is
     * "ask" or "question". Pure.
     */
    static _ask(f, word) {
        if (!f.task.blank) return 'The ' + word + ' is the task note\'s text.';
        return 'The task note is empty, so the ' + word + ' is the task\'s title and whatever the owner wrote alongside this prompt. If those and the notes above do not say what is wanted, ask the owner in one line and wait. Put the ' + word + ', as you understood it, in one line at the top of the note you write.';
    }

    /**
     * The first line of a recipe that records what a session did. Pasted
     * into a new session it would rebuild that from the notes, as fact.
     */
    static get SAME_SESSION() {
        return 'This is for the session that did the work. If this conversation (or its summary) holds no work on the task, write nothing: say so in one line and stop.';
    }

    /** The skeleton a new note starts from: TaskDocs.compose's output. */
    static _noteSkeleton(f, note) {
        const TD = TaskRecipes._cjs().TaskDocs;
        if (!TD || typeof TD.compose !== 'function') return '';
        const n = note || { kind: 'findings', title: 'Findings' };
        return TD.compose(n.kind, n.title, n.task || (f.task ? f.task.name : '<task name>'), f.iso);
    }

    /**
     * The note a recipe's skeleton is drawn for: the note it mainly writes,
     * so the skeleton's kind and title are that note's. null for a recipe
     * that writes no note (its rules carry no skeleton). Pure.
     */
    static skeletonNote(key, facts) {
        const f = facts || {};
        const t = (kind) => ({ kind, title: TaskRecipes.target(f, kind).title });
        const titled = (kind, title) => ({ kind, title: TaskRecipes.titled(f, kind, title).title });
        switch (String(key || '')) {
            case 'run': case 'investigate': case 'wrapup': return t('findings');
            case 'plan': return t('plan');
            case 'review': return titled('findings', 'Review');
            case 'runbook': return titled('note', 'Runbook');
            case 'brief': return titled('note', 'Brief');
            case 'stop': return titled('findings', 'Dead end');
            case 'tomorrow': return { kind: 'prompt', title: 'Prompt', task: TaskRecipes._validateTask(f).name };
            case 'questions': return t('questions');
            case 'draft': return t('comms');
            case 'checkpoint': case 'split': return t('prompt');
            case 'setup': case 'tidy': return t('context');
            case 'parallel': return { kind: 'findings', title: 'Findings', task: '<subtask name>' };
            case 'park': case 'meeting': return { kind: 'context', title: 'Context', task: '<task name>' };
            default: return null;
        }
    }

    /**
     * The task Prompt for tomorrow makes: "Validate <project task>", with
     * " 2", " 3" while the name is taken. Top level, because a subtask lists
     * only on its parent's card and would not show on the day it is due.
     * `last` is the newest one there already, or ''. Pure.
     */
    static _validateTask(f) {
        const base = 'Validate ' + f.projectTask.name;
        const taken = f.taken instanceof Set ? f.taken : new Set();
        let name = base;
        let last = '';
        for (let n = 2; taken.has(name.toLowerCase()) && n < 10000; n++) { last = name; name = base + ' ' + n; }
        return { name, last };
    }

    /** The skeleton a new subtask starts from: what the task dialog writes. opts.top makes a top-level task, in no project unless opts.keepProject. */
    static _taskSkeleton(f, opts) {
        const o = opts || {};
        const cjs = TaskRecipes._cjs();
        const TE = cjs.TaskEntity;
        const TDlg = cjs.TaskDialog;
        if (!TE || !TDlg || typeof TE.composeNote !== 'function' || typeof TDlg.renderNote !== 'function') return '';
        const task = f.task || {};
        const project = task.project ? { name: task.project, slug: task.project_slug } : null;
        const parent = o.top ? '' : (o.parent || task.name);
        const note = TE.composeNote({ title: o.title || '', due: o.due || '', parent_task: parent ? '[[' + parent + ']]' : '', project: o.top && !o.keepProject ? null : project, links: [], now: f.iso, source: o.source || '', source_note: o.source_note || '' });
        return TDlg.renderNote(note.frontmatter, note.body).replace(/\n+$/, '');
    }

    /** The rules every recipe ends with. Pure. */
    static rules(facts, note) {
        const f = facts || {};
        const taskName = f.task ? f.task.name : '<task name>';
        const lines = [
            'Rules for this vault. They apply to every step above.',
            '1. Every vault path here is relative to the vault root in the task facts. If that folder does not exist, stop and say so.',
            '2. Before you write a note, read ' + TaskRecipes.GUIDE + '. If it is missing, carry on with these rules.',
            '3. Write only to the notes named above, unless a step names a wider scope. To add a note that is not named, name it "<Title> (<task name>).md" after the task whose notes/ folder it goes in ("' + taskName + '" for this one), and start it from the note skeleton below.',
            '4. In a note, point at other vault notes with [[wikilinks]], never with a full path: a task\'s folder moves when the task is finished. To open [[Name]], find Name.md under spice/tasks/.',
            '5. Keep each note\'s frontmatter and the two dataviewjs blocks under it. Write below them.',
            '6. Never change a task\'s status. In your report, list the tasks that are ready to mark done.',
            '7. Where the steps above or the owner let you change code, push a branch, open the pull request and merge it once its checks pass; you need no approver. Never get around a check or a review the repository requires: leave that pull request open and say so. Link every pull request in your note. For any other change to production or to another team\'s system, for deleting data, and for a message sent to a person, ask first and wait for the yes. Reading and local commands need no ask.',
            '8. Never write a secret, a token or customer data into a note.',
            '9. Set session: in the frontmatter of each note you create or fill to this session\'s id or link (in Claude Code the id is in $CLAUDE_CODE_SESSION_ID). Leave a session: that is already there as it is. Leave it out only when you looked and found no id.',
            '10. Finish with a report of ten lines or fewer: the verdict first, then the notes you wrote as [[links]], the log line you added, and what needs the owner. Where a step above asks for a longer reply (a message, a table, a plan or a list), give that reply first and the report after it.',
            '11. If you do more work after the last step, the notes go with it. After each piece of work, and before the session ends: add what changed and its evidence to the note you wrote, under a dated heading; append a Log line; and correct the State now section of the context. Do not wait to be asked.',
        ];
        const skeleton = note === null ? '' : TaskRecipes._noteSkeleton(f, note);
        if (skeleton) {
            const n = note || { kind: 'findings', title: 'Findings' };
            lines.push('', 'Note skeleton, drawn for the "' + n.title + '" note (kind: ' + n.kind + '). For any other note, set kind (prompt, context, findings, plan, questions, comms or note) and title to match. created_at holds the time of the copy; keep it.', skeleton.replace(/\n+$/, ''));
        }
        return lines.join('\n');
    }

    /** The task facts block; lines with nothing to say are left out. Pure. */
    static factsBlock(facts) {
        const f = facts || {};
        const out = ['Task facts (read from the vault on ' + f.now + '):'];
        if (f.root) out.push('- Vault root on this machine: ' + f.root);
        else out.push('- Vault root: not known on this device. The vault is named "' + f.vaultName + '". Find it, and stop if you cannot.');
        out.push('- Task: "' + f.task.title + '" · ' + f.task.path + ' · ' + f.task.status);
        out.push('- Notes folder: ' + f.task.notesFolder + '/');
        out.push('- Notes there now: ' + (f.notes.length
            ? f.notes.map((n) => '"' + n.name + '" ' + n.kind + ', ' + (n.blank ? 'blank' : 'filled')).join(' · ')
            : 'none'));
        if (!f.isProject) {
            out.push('- Parent chain: ' + f.chain.map((c) => c.title).concat([f.task.title]).join(' › '));
            out.push('- Project task: "' + f.projectTask.title + '" · ' + f.projectTask.path);
        }
        out.push('- Project context: ' + f.projectContext.path + ' (' + (f.projectContext.exists ? 'exists' : 'not written yet') + ')');
        if (f.subtasks.length) out.push('- Subtasks: ' + f.subtasks.map((s) => '"' + s.title + '" [[' + s.name + ']] ' + s.status).join(' · '));
        if (f.task.project) out.push('- Project: ' + f.task.project);
        return out.join('\n');
    }

    /** The day after \`date\` (YYYY-MM-DD), or a placeholder when there is none. Pure. */
    static _nextDay(date) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
        if (!m) return '<tomorrow, YYYY-MM-DD>';
        const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1));
        return d.toISOString().slice(0, 10);
    }

    /** "a", "a, then b", "a, b, then c". */
    static _inOrder(items) {
        if (items.length < 2) return items.join('');
        return items.slice(0, -1).join(', ') + ', then ' + items[items.length - 1];
    }

    /**
     * What to read first: the project context (when it exists and is not
     * this task's own), this task's Context note (when filled), its newest
     * filled Status note, the task note, the owner's answers.
     */
    static _readFirst(f) {
        const out = [];
        if (!f.isProject && f.projectContext.exists) out.push(f.projectContext.path);
        if (f.ownContext && !f.ownContext.blank) out.push(f.ownContext.path);
        const status = TaskRecipes._statusPath(f);
        if (status) out.push(status);
        out.push(f.task.path);
        const asked = TaskRecipes._filled(f, 'questions', '');
        if (asked.length) out.push(asked[asked.length - 1].path + ' (the owner\'s answers)');
        return TaskRecipes._inOrder(out);
    }

    /** The task's filled notes of `kind`, oldest first, leaving out titles starting with `skip`. */
    static _filled(f, kind, skip) {
        return f.notes.filter((n) => n.kind === kind && !n.blank && !(skip && (n.title === skip || n.title.indexOf(skip + ' ') === 0)))
            .sort(TaskRecipes._byCreated);
    }

    /** The project task's folder: the tree Brief me and Tidy project read. */
    static _projectFolder(f) { return f.isProject ? f.task.folder : TaskRecipes._dirOf(f.projectTask.path); }

    static _numbered(steps) { return steps.filter(Boolean).map((s, i) => (i + 1) + '. ' + s); }

    /** The newest filled prompt note: { name, text }, or null. */
    static _currentPrompt(f) {
        const filled = f.notes.filter((n) => n.kind === 'prompt' && !n.blank && n.prompt.trim());
        filled.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || (b.mtime - a.mtime));
        return filled[0] ? { name: filled[0].name, text: filled[0].prompt } : null;
    }

    static _steps(key, f, o) {
        const quote = '"' + f.task.title + '"';
        const at = TaskRecipes._at;
        const findings = TaskRecipes.target(f, 'findings');
        const context = TaskRecipes.target(f, 'context');
        const asked = TaskRecipes._filled(f, 'questions', '');
        const answers = asked.length ? asked[asked.length - 1] : null;
        const projectScope = f.isProject ? quote : 'the project "' + f.projectTask.title + '"';
        const writesContext = (t) => (t.exists ? '' : ' (kind: context, title: "Context")');
        if (key === 'run') {
            const prompt = o.prompt && String(o.prompt.text || '').trim() ? o.prompt : TaskRecipes._currentPrompt(f);
            const head = prompt
                ? [String(prompt.text).replace(/\s+$/, '')].concat(answers ? ['', 'Also read ' + answers.path + ': the owner\'s answers to earlier questions. Where they differ from the prompt, the answers win.'] : [])
                : ['Do this task: ' + quote + '.', 'Read first, in this order: ' + TaskRecipes._readFirst(f) + '. ' + TaskRecipes._ask(f, 'ask')];
            return head.concat(['', 'When the work is done:'], TaskRecipes._numbered([
                'Check each result against the real thing (run the test, read the output, open the page). A result you could not check is not done: say so.',
                'Write ' + at(findings, 'findings') + ': a verdict callout in three lines or fewer; what you changed, with links to commits and pull requests; the evidence (commands and their output, file:line); what is assumed and not checked; and the next steps.',
                TaskRecipes.logStep(f, findings.name),
            ]));
        }
        if (key === 'investigate') {
            const log = TaskRecipes.logStep(f, findings.name);
            return [
                'Investigate the task ' + quote + ' and report. Change nothing outside the notes named here: no code, no infrastructure, no messages. Read-only commands and throwaway local experiments are fine; clean them up.',
                'Read first, in this order: ' + TaskRecipes._readFirst(f) + '. ' + TaskRecipes._ask(f, 'question'),
                'Work from primary sources (the code, the live system read-only, official docs), not from notes or memory. Find at least two real explanations or options before you settle, then try to disprove your leading answer and say what you tried.',
                'Write ' + at(findings, 'findings') + ' with these sections, in this order:',
                '1. Verdict: three lines or fewer, with your confidence (high, medium or low) and why.',
                '2. What is true today: each fact with its source (file:line, the command and its output, or a link), marked verified or assumed.',
                '3. Options: at least two, each with what it is, what it costs, what could go wrong, and what evidence would prove it wrong.',
                '4. Recommendation, and what would change it.',
                '5. Not verified: what you assumed, and why you could not check it.',
                '6. Questions for the owner.',
            ].concat(log ? ['Then ' + log.charAt(0).toLowerCase() + log.slice(1)] : []);
        }
        if (key === 'plan') {
            const plan = TaskRecipes.target(f, 'plan');
            return [
                'Plan the task ' + quote + ' before doing it. Change nothing outside the notes named here: no code, no infrastructure, no messages.',
                'Read first, in this order: ' + TaskRecipes._readFirst(f) + '. ' + TaskRecipes._ask(f, 'ask'),
            ].concat(TaskRecipes._numbered([
                'Read the files and systems the work will touch before you plan. Cite file:line, or a command and its output, for each assumption the plan rests on.',
                'Write ' + at(plan, 'plan') + ': the goal in one line; the steps in order, each one action with the files, repositories or systems it touches; the options you rejected and why; what could go wrong and how to undo it; how you will check that it worked; what is not verified; and what needs the owner\'s yes.',
                TaskRecipes.logStep(f, plan.name),
                'Stop. Reply with [[' + plan.name + ']] and its steps, one line each, and wait for the owner\'s yes before you change anything.',
            ]));
        }
        if (key === 'review') {
            const review = TaskRecipes.titled(f, 'findings', 'Review');
            const done = TaskRecipes._filled(f, 'findings', 'Review');
            const what = done.length
                ? 'Then read the findings: ' + TaskRecipes._inOrder(done.map((n) => n.path)) + '.'
                : 'This task has no filled Findings note: review the work the task note says was done.';
            return [
                'Review the work on the task ' + quote + '. Another session did it; check it, do not trust it. Change nothing outside the notes named here. Read-only commands and local tests are fine; run nothing that changes shared state.',
                'Read first, in this order: ' + TaskRecipes._readFirst(f) + '. ' + what,
            ].concat(TaskRecipes._numbered([
                'Form your own view from the primary sources first (the code, the diff, the live system), then compare it with the findings. Re-run the commands they cite.',
                'Check each claim (each fact, each "done", each "works") and record how: file:line, or the command and its output. Look as well for what the task asked for that nobody claimed, and for evidence that contradicts the findings.',
                'Write ' + at(review, 'findings') + ': a verdict callout (approve, approve with changes, or reject) in three lines or fewer; a table of claim, result (held, did not hold, not checked) and evidence; what is missing; and what to do next.',
                TaskRecipes.logStep(f, review.name),
            ]));
        }
        if (key === 'runbook') {
            const rb = TaskRecipes.titled(f, 'note', 'Runbook');
            return [
                'Turn the work on the task ' + quote + ' into a runbook: the steps someone follows the next time this comes up, without reading the task.',
                'Read first, in this order: ' + TaskRecipes._readFirst(f) + ', then the filled notes listed in the task facts.',
            ].concat(TaskRecipes._numbered([
                'If the vault has a spice/wiki/ folder, read the vault\'s CLAUDE.md and the wiki rules it points to, and write the runbook as a wiki page where those rules put it; the wiki\'s rules then replace rules 3 and 5 and the note skeleton. Otherwise write it to ' + at(rb, 'note') + '.',
                'The runbook has: when to use it; what you need first (access, tools); the steps in order with the exact commands; how to check each step worked; what went wrong last time and the fix; and a [[link]] back to [[' + f.task.name + ']].',
                'Take each command from the task\'s evidence, or run it read-only to confirm it; mark any you could not confirm.',
                'Leave out what was true only this once: dates, one-off names, this session\'s dead ends.',
                TaskRecipes.logStep(f, '<the runbook\'s note name>'),
            ]));
        }
        if (key === 'setup') {
            const name = f.isProject ? 'the project context ' : 'this task\'s Context note ';
            const out = [
                'Set up the task ' + quote + ' as a project that documents itself: one subtask per step, each with its own Context and Prompt, and one context note that every session reads.',
                'The plan comes from the task note, the notes listed in the task facts and what this session already knows. If that is not enough to plan from, say what is missing and stop.',
            ].concat(TaskRecipes._numbered([
                (context.exists ? 'Rewrite ' : 'Create ') + name + context.path + writesContext(context) + ': the goal, the state now, the decisions, the constraints, where things live, the steps in order (one line each, as [[links]] to the subtasks), and a Log section at the end.',
                'Make one subtask per step. The subtasks that exist are in the task facts: keep them and their names. Create a missing one as a folder and a note of the same name, "<n> - <Title>", under ' + f.task.folder + '/, from the task skeleton below.',
                'In each subtask, write notes/Context (<subtask name>).md (kind: context, title: "Context"): only what that step needs beyond [[' + context.name + ']]. Link it; do not restate it.',
                'In each subtask, write notes/Prompt (<subtask name>).md (kind: prompt, title: "Prompt") for a session with no memory: a first line telling the agent which folder or repository to work in; what to read first, as [[wikilinks]]; what to do; and what done looks like, ending with "write a Findings note with a verdict and the evidence". Check that every file, command and path it names exists. Do not repeat these rules in it; the copy button adds them. ' + TaskRecipes.FENCE,
                'Do not create Findings notes. The session that does the work writes them.',
                TaskRecipes.logStep(f, context.name, { creating: true }),
                'Reply with a table: step, subtask, where to run it, what it waits on.',
            ]));
            const skeleton = TaskRecipes._taskSkeleton(f);
            return skeleton ? out.concat(['', 'Skeleton for a new subtask (set title and created_at):', skeleton]) : out;
        }
        if (key === 'split') {
            const out = [
                'Split the task ' + quote + ' into subtasks: it has grown past one session. Keep the work under this task; do not make a new "Part 2" task.',
                'The split comes from the task note, the notes listed in the task facts and what this session already knows.',
            ].concat(TaskRecipes._numbered([
                'Make one subtask per piece of work left. The subtasks that exist are in the task facts: keep them and their names. Create a missing one as a folder and a note of the same name, "<n> - <Title>", under ' + f.task.folder + '/, from the task skeleton below.',
                'In each new subtask, write notes/Context (<subtask name>).md (kind: context, title: "Context"): what that piece needs beyond [[' + context.name + ']]; link it, do not restate it. Then write notes/Prompt (<subtask name>).md (kind: prompt, title: "Prompt") for a session with no memory: a first line telling the agent which folder or repository to work in; what to read first, as [[wikilinks]]; what to do; and what done looks like, ending with "write a Findings note with a verdict and the evidence". Do not repeat these rules in it; the copy button adds them. ' + TaskRecipes.FENCE,
                (context.exists ? 'Update ' : 'Create ') + context.path + writesContext(context) + ': what is done so far, and the subtasks in order as [[links]]. Keep its Log section.',
                TaskRecipes.logStep(f, context.name, { creating: true }),
                'Reply with a table: subtask, what it does, what it waits on.',
            ]));
            const skeleton = TaskRecipes._taskSkeleton(f);
            return skeleton ? out.concat(['', 'Skeleton for a new subtask (set title and created_at):', skeleton]) : out;
        }
        if (key === 'parallel') {
            const open = f.subtasks.filter((x) => x.status === 'open');
            if (!open.length) return ['The task ' + quote + ' has no open subtasks, so there is nothing to run in parallel. Say so and stop.'];
            const pc = f.projectContext;
            return [
                'Run the open subtasks of ' + quote + ' in parallel. You are the orchestrator: start one subagent per subtask, and do not do their work yourself. If you cannot start subagents, say so and stop.',
                'Open subtasks: ' + open.map((x) => '[[' + x.name + ']]').join(', ') + '.',
            ].concat(TaskRecipes._numbered([
                'Read ' + TaskRecipes._readFirst(f) + ', then each subtask\'s note and the notes in its notes/ folder. A subtask that needs another one\'s result waits for it: say which ones wait, and why, before you start.',
                'Leave out a subtask with no filled Prompt note and no clear ask in its task note, and list it in your report.',
                'Give each subagent its subtask\'s Prompt note text (or its task note), the vault root, and the rules below word for word. Each subagent writes its own Findings in its subtask\'s notes folder (its oldest blank findings note, else "Findings (<subtask name>).md" from the note skeleton below), with a verdict callout and the evidence. Subagents do not touch the Log or the project context: that part of rules 10 and 11 is yours.',
                'Subagents bring questions to you, not to the owner. Where rule 7 says to ask first, ask the owner once, with every ask together.',
                'When every subagent is back, check that each wrote its Findings, and start a subagent again for any that did not. Then append one line per subtask to the Log section at the end of ' + pc.path
                    + (pc.exists ? ' (add the section if it is missing)' : ' (that note is not written yet: create it first, kind: context, title: "Context", with the goal and the subtasks as [[links]])')
                    + ': "- <YYYY-MM-DD> · [[<subtask name>]] · <one sentence> · [[<its Findings note>]]". ' + TaskRecipes.STATE_NOW,
            ]));
        }
        if (key === 'brief') {
            const brief = TaskRecipes.titled(f, 'note', 'Brief');
            return [
                'Brief the owner on ' + projectScope + ' and everything under it. Read only: change nothing outside the note named here.',
            ].concat(TaskRecipes._numbered([
                'Read ' + TaskRecipes._readFirst(f) + ', then every task under ' + TaskRecipes._projectFolder(f) + '/ and the notes in their notes/ folders. Finished tasks may have moved under spice/tasks/_done/; find them by name.',
                'Notes go stale: check each "done", "blocked" and "in flight" against the real thing (the pull request, the branch, the ticket, the system) and link it. Mark what you could not check.',
                'Write ' + at(brief, 'note') + ' with the date at the top, then: the state in three lines or fewer; done, each with its Findings as a [[link]]; in flight; blocked, and on what; the next three steps; what needs the owner.',
                'Add no Log line for this note.',
            ]));
        }
        if (key === 'tidy') {
            const pc = f.projectContext;
            const line = '"- <its created_at date, YYYY-MM-DD> · [[<task name>]] · <one sentence> · [[<note name>]]"';
            return [
                'Tidy the records of ' + projectScope + ' and every task under it. Change notes only: never a task\'s status, title or folder, and delete nothing. This recipe may edit any note in that tree; rule 3 gives way to it.',
            ].concat(TaskRecipes._numbered([
                'Read ' + (pc.exists ? pc.path + ', then ' : '') + 'every task under ' + TaskRecipes._projectFolder(f) + '/ and every note in their notes/ folders. Finished tasks may have moved under spice/tasks/_done/; find them by name.',
                'Rewrite each link that holds a full path, or that points at a note no longer where it says, as a [[wikilink]] to the note\'s name.',
                pc.exists
                    ? 'For each filled Findings note that the Log section at the end of ' + pc.path + ' does not link, append its line, oldest first: ' + line + '.'
                    : 'The project context ' + pc.path + ' is not written yet. Create it (kind: context, title: "Context"), with the goal, the state now and the tasks as [[links]], and a Log section holding one line per filled Findings note, oldest first: ' + line + '.',
                pc.exists ? 'Read the State now section of ' + pc.path + ' against the Log lines and Findings that came after it, and correct what they show is no longer true.' : '',
                'Find the blank notes (only frontmatter and the header) and the Findings notes that hold only headings. Do not fill or delete them; list them in your report with the task each belongs to.',
                'In your report, also list the tasks whose Findings say the work is done but which are still open. These lists may run past ten lines.',
            ]));
        }
        if (key === 'checkpoint') {
            const prompt = TaskRecipes.target(f, 'prompt');
            return ['Checkpoint this session for the task ' + quote + ', so that a session with no memory can continue from the notes alone.', TaskRecipes.SAME_SESSION].concat(TaskRecipes._numbered([
                (context.exists ? 'Rewrite ' : 'Create ') + context.path + writesContext(context) + ': the goal, the state now, the decisions made and why, what is verified and what is assumed (kept apart), where things live (repositories, branches, links) and the open questions. Keep its Log section.',
                'Write the continuation prompt to ' + at(prompt, 'prompt') + '. Start it with one line telling the agent which folder or repository to work in. Then what to read first (as [[wikilinks]]), where the work stands, the next steps in order, and what done looks like. Do not paste the context into the prompt; point at the Context note. Do not repeat these rules in it; the copy button adds them. ' + TaskRecipes.FENCE,
                TaskRecipes.logStep(f, prompt.name, { creating: true }),
                'Reply with [[' + prompt.name + ']], so the owner can open it and use Copy for agent on it in a new session.',
            ]));
        }
        if (key === 'questions') {
            const q = TaskRecipes.target(f, 'questions');
            return ['Stop work on the task ' + quote + ' and put your open questions to the owner in a note. Do no more work after this.', TaskRecipes.SAME_SESSION].concat(TaskRecipes._numbered([
                'Before you ask, check what you can: read the code and the docs, run read-only commands. Leave out anything you can answer that way.',
                'Write ' + at(q, 'questions') + '. One section per decision you are blocked on, the most blocking first: the question in one line; the evidence you already gathered (file:line, output, links); the options, each with what it costs and what could go wrong; your recommended answer and why; then a line "Answer:" left empty for the owner.',
                f.ownContext ? 'In the state-now part of ' + f.ownContext.path + ', add that the work waits on the answers in [[' + q.name + ']].' : '',
                TaskRecipes.logStep(f, q.name, { creating: !!f.ownContext }),
                'Reply with [[' + q.name + ']] and the questions, one line each. Once the owner has answered, Run this task reads the answers.',
            ]));
        }
        if (key === 'draft') {
            const c = TaskRecipes.target(f, 'comms');
            const done = TaskRecipes._filled(f, 'findings', '');
            const from = done.length ? TaskRecipes._inOrder(done.map((n) => n.path)) : 'this session\'s work';
            return ['Draft a message about the task ' + quote + ' for the owner to send. Do not send it, post it, or run anything that sends it.'].concat(done.length ? [] : [TaskRecipes.SAME_SESSION], TaskRecipes._numbered([
                'If this session does not know who the message is for and where it goes (Slack, email, Teams, a pull request or ticket comment), ask in one line before you write.',
                'Write it to ' + at(c, 'comms') + '. In the frontmatter set to: (the person or channel) and via: (Slack, Email, Teams or Other; Other for a pull request or ticket comment), and leave sent_at empty. Below the header put the message and nothing else: no heading, no notes to the owner. ' + TaskRecipes.FENCE,
                'Build it from ' + from + ', not from memory. Keep it concise and technical: the point or the ask in the first line, then short bullet points with the specifics (what changed, the numbers, the names of systems). Put a link inline next to each claim wherever one exists: the pull request, the ticket, the commit, the run, the dashboard. Claim nothing you have not checked; put what is not known yet in its own bullet.',
                TaskRecipes.logStep(f, c.name),
                'Reply with the message as it reads in the note, then one line on anything in it you could not verify.',
            ]));
        }
        if (key === 'park') {
            const parent = f.projectTask;
            const out = ['Park the follow-ups this session noticed on the task ' + quote + ' but did not do: make each one a task so nothing is lost, and start none of them.', TaskRecipes.SAME_SESSION].concat(TaskRecipes._numbered([
                'List the follow-ups first, one line each, and wait for the owner\'s yes or edits before you create anything.',
                'Make each one a task: a folder and a note named after its title, from the task skeleton below; if that name is taken anywhere in the vault, add " (' + parent.name + ')". A follow-up of this project goes under ' + TaskRecipes._projectFolder(f) + '/ with parent_task: "[[' + parent.name + ']]"; anything else goes under spice/tasks/ with parent_task, project and project_slug left empty.',
                'Give each one notes/Context (<task name>).md (kind: context, title: "Context", from the note skeleton below) of three lines or fewer: what was noticed, where (as a [[link]] to [[' + f.task.name + ']] or a note), and why it matters.',
                'For each new task: ' + TaskRecipes.logStep(f, '<new task name>', { state: false }),
                'Reply with the new tasks as [[links]].',
            ].filter((x) => x !== 'For each new task: ')));
            const skeleton = TaskRecipes._taskSkeleton(f, { parent: parent.name });
            return skeleton ? out.concat(['', 'Skeleton for a new task (set title and created_at):', skeleton]) : out;
        }
        if (key === 'stop') {
            const d = TaskRecipes.titled(f, 'findings', 'Dead end');
            return ['Stop work on the task ' + quote + ' and record what happened, so the next session does not repeat it. Change nothing else, and undo nothing unless the owner asks.', TaskRecipes.SAME_SESSION].concat(TaskRecipes._numbered([
                'Write ' + at(d, 'findings') + ': the verdict in three lines or fewer; what you tried, in order, each with what happened and the evidence (the command, the error, the output); why you think it failed, marked as a guess where it is one; what is left changed (files, branches, systems) and how to undo it; and what to try next, or what to ask first.',
                f.ownContext ? 'In the state-now part of ' + f.ownContext.path + ', add what not to try again, with a [[link]] to [[' + d.name + ']].' : '',
                TaskRecipes.logStep(f, d.name, { creating: !!f.ownContext }),
                'Reply with [[' + d.name + ']] and the one thing to try next.',
            ]));
        }
        if (key === 'tomorrow') {
            const day = TaskRecipes._nextDay(f.date);
            const v = TaskRecipes._validateTask(f);
            const out = ['Close out today on the task ' + quote + ' and set up tomorrow: a fresh session tomorrow must be able to check, from the notes alone, that everything still works, and know where to go if it does not.', TaskRecipes.SAME_SESSION].concat(TaskRecipes._numbered([
                (context.exists ? 'Bring ' + context.path + ' up to date' : 'Create ' + context.path + ' (kind: context, title: "Context")') + ', keeping its Log section: the state now; what shipped and where (pull requests, deploys, versions, as links); the tests run, how to run them again, and their results; observability (the dashboards, alerts, log searches and queries that show whether it works, such as New Relic, as links or exact queries); the tickets or stories this work touches (Azure DevOps, Jira) and their state; and how to roll back, as exact steps or a [[link]] to where they live. ' + 'Back each line with evidence (a link, a command and its output, file:line) and keep verified apart from assumed.',
                'Tickets: list each story or ticket this work touches and the update it needs (state, a comment, links to the pull request and the evidence). Ask the owner once, with every update listed, then make the ones approved; put the rest in your reply.',
                'Set up the next-day check as a top-level task, not a subtask: a subtask does not show on the day it is due. '
                    + (v.last ? 'If [[' + v.last + ']] is still open, use it: set its due: to ' + day + ' and use its name wherever this prompt says "' + v.name + '". Otherwise create ' : 'Create ')
                    + 'spice/tasks/' + v.name + '/' + v.name + '.md from the task skeleton below. Give it notes/Context (' + v.name + ').md (kind: context, title: "Context") that links [[' + context.name + ']] and does not restate it.',
                'Write its notes/Prompt (' + v.name + ').md (kind: prompt, title: "Prompt", from the note skeleton below) for a fresh session tomorrow: a first line telling the agent which folder or repository to work in; what to read first, as [[wikilinks]]; then one check for each thing that must work, each with where to look (the New Relic dashboard or query, the log search, the endpoint, the test command) and what healthy and broken look like; then, for a failure, the rollback steps or the fix path and who to tell, saying that a rollback, a change to production and a message need the owner\'s yes. Done looks like: a Findings note with a verdict (healthy, degraded or broken) and the evidence for each check. Check that every link, query and command in it is real. Do not repeat these rules in it; the copy button adds them. ' + TaskRecipes.FENCE,
                TaskRecipes.logStep(f, v.name, { creating: true }),
                'Reply with the validation task as a [[link]] and its due date, the ticket updates made or proposed, and anything tomorrow\'s session cannot check without the owner.',
            ]));
            const skeleton = TaskRecipes._taskSkeleton(f, { top: true, keepProject: true, title: v.name, due: day });
            return skeleton ? out.concat(['', 'Skeleton for the validation task (set created_at):', skeleton]) : out;
        }
        if (key === 'wrapup') {
            return ['Wrap up this session\'s work on the task ' + quote + '.', TaskRecipes.SAME_SESSION].concat(TaskRecipes._numbered([
                'Write ' + at(findings, 'findings') + ': a verdict callout in three lines or fewer; what you changed, with links to pull requests and commits; what you learned; the evidence (commands and their output, file:line); what in the Context notes is now wrong; and the next steps.',
                f.ownContext
                    ? 'Bring the state-now part of ' + f.ownContext.path + ' up to date.'
                    : 'Create ' + context.path + ' (kind: context, title: "Context") with the goal and the state now, so the next session starts from it.',
                TaskRecipes.logStep(f, findings.name, { creating: true }),
                'In your reply, list the tasks that are ready to mark done.',
            ]));
        }
        return null;
    }

    /**
     * The clipboard text for recipe `key`: its steps, a blank line, the task
     * facts, a blank line, the rules. '' for an unknown key. opts.prompt =
     * { name, text } makes Run use that prompt (the note whose header card
     * was clicked). Pure.
     */
    static render(key, facts, opts) {
        const f = facts || {};
        if (!f.task) return '';
        const steps = TaskRecipes._steps(String(key || ''), f, opts || {});
        if (!steps) return '';
        return steps.join('\n') + '\n\n' + TaskRecipes.factsBlock(f) + '\n\n' + TaskRecipes.rules(f, TaskRecipes.skeletonNote(key, f)) + '\n';
    }


    // ---------- Vault-wide recipes: Plan my day, Week in review (the Plan the
    // day panel) and Meeting to tasks (a meeting note). Their facts are the
    // vault's tasks, not one task's notes. ----------

    /** The vault-wide recipes. menu: false ones are copied straight from their button. */
    static get SCOPE_RECIPES() {
        return [
            { key: 'day', label: 'Plan my day', section: 'Today', hint: 'New session. Suggests an order for today\'s and overdue tasks. Writes nothing.' },
            { key: 'week', label: 'Week in review', section: 'Today', hint: 'New session. Sums up what finished, stalled and is overdue this week, ready for the weekly note. Writes nothing.' },
            { key: 'meeting', label: 'Meeting to tasks', menu: false, hint: 'New session. Turns this meeting\'s action items into tasks, after your yes, each with a Context note.' },
        ];
    }

    static _day(v) {
        const m = /^(\d{4}-\d{2}-\d{2})/.exec(TaskRecipes._str(v));
        return m ? m[1] : '';
    }

    /**
     * The facts the vault-wide recipes use. Pure.
     * data = { now, iso, today, weekStart, root, vaultName,
     *   tasks: [{ path, title, status, due, completed_at, pinned_at, parent_task, source_note, prompt }],
     *   meeting: { path, title } (Meeting to tasks only) }
     */
    static scopeFacts(data) {
        const d = data || {};
        const tasks = (Array.isArray(d.tasks) ? d.tasks : []).map((t) => ({
            path: String(t.path || ''),
            name: TaskRecipes._baseOf(t.path),
            title: TaskRecipes._str(t.title) || TaskRecipes._baseOf(t.path),
            status: String(t.status || 'open'),
            due: TaskRecipes._day(t.due),
            completed: TaskRecipes._day(t.completed_at),
            pinned_at: TaskRecipes._str(t.pinned_at),
            sub: !!TaskRecipes._str(t.parent_task),
            source_note: TaskRecipes._str(t.source_note).replace(/^\[\[|\]\]$/g, '').split('|')[0],
            prompt: !!t.prompt,
        }));
        const today = String(d.today || String(d.now || '').slice(0, 10));
        const byTitle = (a, b) => a.title.localeCompare(b.title);
        const open = tasks.filter((t) => t.status === 'open');
        const pinned = open.filter((t) => t.pinned_at).sort((a, b) => b.pinned_at.localeCompare(a.pinned_at))[0] || null;
        const meeting = d.meeting && d.meeting.path
            ? { path: String(d.meeting.path), name: TaskRecipes._baseOf(d.meeting.path), title: TaskRecipes._str(d.meeting.title) || TaskRecipes._baseOf(d.meeting.path) }
            : null;
        const weekStart = String(d.weekStart || '');
        return {
            now: String(d.now || ''),
            iso: String(d.iso || ''),
            today,
            weekStart,
            root: TaskRecipes._str(d.root),
            vaultName: TaskRecipes._str(d.vaultName),
            now_task: pinned,
            dueNow: open.filter((t) => !t.sub && t.due && t.due <= today).sort((a, b) => a.due.localeCompare(b.due) || byTitle(a, b)),
            overdue: open.filter((t) => !t.sub && t.due && t.due < today).sort((a, b) => a.due.localeCompare(b.due) || byTitle(a, b)),
            finished: tasks.filter((t) => t.status === 'done' && t.completed && t.completed >= weekStart && t.completed <= today)
                .sort((a, b) => a.completed.localeCompare(b.completed) || byTitle(a, b)),
            meeting,
            made: meeting ? tasks.filter((t) => t.source_note === meeting.name).sort(byTitle) : [],
            taken: new Set(),
        };
    }

    static _list(head, items, line) {
        const max = 40;
        if (!items.length) return ['- ' + head + ': none'];
        const out = ['- ' + head + ':'];
        for (const t of items.slice(0, max)) out.push('  - ' + line(t));
        if (items.length > max) out.push('  - and ' + (items.length - max) + ' more');
        return out;
    }

    /** The vault facts block for recipe `key`. Pure. */
    static scopeFactsBlock(key, facts) {
        const f = facts || {};
        const out = ['Vault facts (read from the vault on ' + f.now + '):'];
        if (f.root) out.push('- Vault root on this machine: ' + f.root);
        else out.push('- Vault root: not known on this device. The vault is named "' + f.vaultName + '". Find it, and stop if you cannot.');
        out.push('- Today: ' + f.today);
        out.push('- Tasks are notes with type: task at spice/tasks/<Name>/<Name>.md. A subtask sits in its parent\'s folder; a finished task moves under spice/tasks/_done/<YYYY>/<MM>/. A task\'s notes (type: task-doc; kind: prompt, context, findings and others) are in its notes/ folder.');
        const at = (t) => '"' + t.title + '" · ' + t.path;
        if (key === 'day') {
            out.push('- Now (pinned): ' + (f.now_task ? at(f.now_task) : 'none'));
            out.push(...TaskRecipes._list('Due today or overdue', f.dueNow, (t) => at(t) + ' · due ' + t.due + (t.prompt ? ' · prompt ready' : '')));
        } else if (key === 'week') {
            out.push(...TaskRecipes._list('Finished from ' + f.weekStart + ' to ' + f.today, f.finished, (t) => at(t) + ' · finished ' + t.completed));
            out.push(...TaskRecipes._list('Open and overdue', f.overdue, (t) => at(t) + ' · due ' + t.due));
        } else if (key === 'meeting' && f.meeting) {
            out.push('- Meeting: ' + at(f.meeting));
            out.push(...TaskRecipes._list('Tasks already made from it', f.made, at));
        }
        return out.join('\n');
    }

    static _scopeSteps(key, f) {
        if (key === 'day') {
            return ['Plan my day for ' + f.today + '. Read only: change nothing in the vault, and run nothing that changes state.'].concat(TaskRecipes._numbered([
                'Read each task listed in the vault facts, and the newest Context and Findings notes in its notes/ folder.',
                'Propose an order for today: the pinned Now task first unless something overdue is more urgent; the tasks marked "prompt ready" can run in an agent session while the owner does something else, so say which to start first; and what to move to another day, with the day.',
                'For each task in the order, one line: the first thing to do, a rough estimate of how long (call it an estimate), and what it waits on.',
                'Write no note. End your reply with the one task to start now.',
            ]));
        }
        if (key === 'week') {
            return ['Review the week from ' + f.weekStart + ' to ' + f.today + '. Read only: change nothing in the vault.'].concat(TaskRecipes._numbered([
                'Read each finished task in the vault facts and its Findings notes, then each overdue task and its newest notes.',
                'Look for stalled work too: open tasks under spice/tasks/ whose note files were last modified seven or more days ago but within the last month. Use the files\' modified times, not the frontmatter.',
                'Reply with text ready to paste into the weekly note: what got done (each as a [[link]] to the task, with one line on what it changed, taken from its Findings); what stalled, and why if the notes say; what is overdue; and the three things that matter most next week. Say where the notes left you guessing.',
                'Write no note.',
            ]));
        }
        if (key === 'meeting' && f.meeting) {
            const out = ['Turn the meeting "' + f.meeting.title + '" into tasks: its action items, the decisions that need a follow-up, and what the owner said they would do.'].concat(TaskRecipes._numbered([
                'Read ' + f.meeting.path + '. Skip a line that already ends with ✓ [[<task name>]], and anything that is already a task (the vault facts list the tasks made from this meeting).',
                'Reply with the tasks you would make, one line each: the title, a due date only if one was said (YYYY-MM-DD), whose it is, and the line of the meeting it comes from, quoted. Wait for the owner\'s yes or edits before you create anything.',
                'Make each one a task under spice/tasks/: a folder and a note of the same name, "<Title>", from the task skeleton below (its source and source_note are set already). Something another person owes the owner is titled "Hear back from <Name>: <thing>".',
                'Give each one notes/Context (<task name>).md (kind: context, title: "Context", from the note skeleton below) of three lines or fewer: what was said, who asked, and the due date, with a [[link]] to [[' + f.meeting.name + ']].',
                'Where an item came from a line starting with -> or →, end that line with " ✓ [[<task name>]]", so Make tasks does not offer it again. Change nothing else in the meeting note.',
                'Reply with the new tasks as [[links]].',
            ]));
            const skeleton = TaskRecipes._taskSkeleton(f, { top: true, source: 'meeting', source_note: '[[' + f.meeting.name + ']]' });
            return skeleton ? out.concat(['', 'Skeleton for a new task (set title, due and created_at):', skeleton]) : out;
        }
        return null;
    }

    /** The clipboard text for vault-wide recipe `key`: steps, vault facts, rules. '' for an unknown key. Pure. */
    static renderScope(key, facts) {
        const f = facts || {};
        const steps = TaskRecipes._scopeSteps(String(key || ''), f);
        if (!steps) return '';
        const rules = TaskRecipes.rules(f, TaskRecipes.skeletonNote(key, f)).replace('relative to the vault root in the task facts', 'relative to the vault root in the vault facts');
        return steps.join('\n') + '\n\n' + TaskRecipes.scopeFactsBlock(key, f) + '\n\n' + rules + '\n';
    }

    /**
     * Read the vault's tasks for the vault-wide recipes: the data scopeFacts
     * takes. opts.meetingPath names the meeting for Meeting to tasks. Reads
     * only; never throws; null without the vault.
     */
    static async gatherScope(app, opts) {
        try {
            const o = opts || {};
            const cjs = TaskRecipes._cjs();
            const TE = cjs.TaskEntity;
            const TD = cjs.TaskDocs;
            if (!app || !app.vault) return null;
            const vault = app.vault;
            const t = TaskRecipes._now();
            const today = t.now.slice(0, 10);
            let weekStart = '';
            try {
                if (typeof window !== 'undefined' && typeof window.moment === 'function') weekStart = window.moment().subtract(6, 'days').format('YYYY-MM-DD');
            } catch (_e) { weekStart = ''; }
            if (!weekStart) {
                const w = new Date(today + 'T12:00:00');
                w.setDate(w.getDate() - 6);
                weekStart = isNaN(w.getTime()) ? '' : w.toISOString().slice(0, 10);
            }
            const tasks = [];
            for (const file of vault.getMarkdownFiles() || []) {
                const p = String(file.path || '');
                if (p.indexOf('spice/tasks/') !== 0 || p.indexOf('spice/tasks/_trash/') === 0) continue;
                const fm = TaskRecipes._fmOf(app, file);
                if (String(fm.type || '') !== 'task') continue;
                const status = TE && typeof TE.taskState === 'function' ? TE.taskState({ path: p, status: fm.status }) : String(fm.status || 'open');
                tasks.push({ path: p, title: fm.title, status, due: fm.due, completed_at: fm.completed_at, pinned_at: fm.pinned_at, parent_task: fm.parent_task, source_note: fm.source_note, prompt: false, file });
            }
            const facts0 = TaskRecipes.scopeFacts({ today, weekStart, tasks });
            if (o.key === 'day' && TD && typeof TD.list === 'function') {
                const want = new Set(facts0.dueNow.map((x) => x.path));
                for (const task of tasks) {
                    if (!want.has(task.path)) continue;
                    for (const x of (TD.list(app, task.path) || []).filter((n) => TD.isDoc(n.fm) && n.kind === 'prompt')) {
                        let text = '';
                        try { text = await vault.cachedRead(x.file); } catch (_e) { text = ''; }
                        if (!TD.isBlank(text) && String(TD.extractPrompt(text) || '').trim()) { task.prompt = true; break; }
                    }
                }
            }
            let meeting = null;
            if (o.meetingPath) {
                const mf = vault.getAbstractFileByPath(String(o.meetingPath));
                if (mf) meeting = { path: mf.path, title: TaskRecipes._fmOf(app, mf).title || mf.basename };
            }
            let root = '';
            try { const ad = vault.adapter; if (ad && typeof ad.getBasePath === 'function') root = String(ad.getBasePath() || ''); } catch (_e) { root = ''; }
            let vaultName = '';
            try { vaultName = typeof vault.getName === 'function' ? String(vault.getName() || '') : ''; } catch (_e) { vaultName = ''; }
            return { now: t.now, iso: t.iso, today, weekStart, root, vaultName, tasks: tasks.map((x) => { const c = Object.assign({}, x); delete c.file; return c; }), meeting };
        } catch (_e) {
            return null;
        }
    }

    /** Copy vault-wide recipe `key` and say so. opts.meetingPath as in gatherScope. Resolves { ok, text }. Never throws. */
    static async copyScope(app, key, opts) {
        const r = TaskRecipes.SCOPE_RECIPES.find((x) => x.key === key);
        const label = r ? r.label : 'Recipe';
        let text = '';
        try {
            const data = await TaskRecipes.gatherScope(app, Object.assign({}, opts || {}, { key }));
            text = data ? TaskRecipes.renderScope(key, TaskRecipes.scopeFacts(data)) : '';
        } catch (_e) { text = ''; }
        return TaskRecipes._put(text, label);
    }

    /** The Copy for agent menu of the Plan the day panel: Plan my day, Week in review. Without MenuPopover it copies Plan my day. */
    static openScopeMenu(opts) {
        const o = opts || {};
        const app = o.app || (typeof window !== 'undefined' ? window.app : null);
        const MP = TaskRecipes._cjs().MenuPopover;
        if (!MP || typeof MP.open !== 'function') return TaskRecipes.copyScope(app, 'day');
        const entries = [];
        let section = null;
        for (const r of TaskRecipes.SCOPE_RECIPES.filter((x) => x.menu !== false)) {
            if (r.section !== section) { section = r.section; entries.push({ section }); }
            entries.push({ label: r.label, hint: r.hint, onSelect: () => { TaskRecipes.copyScope(app, r.key); } });
        }
        try { return MP.open(entries, { anchor: o.anchor, title: TaskRecipes.TITLE, animate: true }); } catch (_e) { return null; }
    }

    /** Write `text` to the clipboard and say so. Resolves { ok, text }. */
    static async _put(text, label) {
        let ok = false;
        if (text) {
            try {
                const TD = TaskRecipes._cjs().TaskDocs;
                ok = !!(TD && typeof TD.copyText === 'function'
                    ? await TD.copyText(text)
                    : (typeof navigator !== 'undefined' && navigator.clipboard ? await navigator.clipboard.writeText(text).then(() => true, () => false) : false));
            } catch (_e) { ok = false; }
        }
        TaskRecipes._notice(ok ? label + ' copied (' + text.length + ' characters)' : 'Could not copy the ' + label + ' recipe', ok ? 2500 : 5000);
        return { ok, text };
    }

    static _fmOf(app, file) {
        try { return (app.metadataCache.getFileCache(file) || {}).frontmatter || {}; } catch (_e) { return {}; }
    }

    static _now() {
        try {
            if (typeof window !== 'undefined' && typeof window.moment === 'function') {
                const m = window.moment();
                return { now: m.format('YYYY-MM-DD HH:mm'), iso: m.format('YYYY-MM-DDTHH:mm:ssZ') };
            }
        } catch (_e) {}
        const d = new Date();
        const p = (n) => String(n).padStart(2, '0');
        return { now: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()), iso: d.toISOString() };
    }

    /**
     * Read what the recipes need about the task at `taskPath` from this
     * device's vault: the data facts() takes. Reads only. Never throws;
     * null when there is no such task.
     */
    static async gather(app, taskPath) {
        try {
            const cjs = TaskRecipes._cjs();
            const TE = cjs.TaskEntity;
            const TD = cjs.TaskDocs;
            if (!app || !app.vault || !TE || !TD) return null;
            const vault = app.vault;
            const file = vault.getAbstractFileByPath(String(taskPath || ''));
            if (!file || Array.isArray(file.children) || !TE.isFolderNote(file.path)) return null;
            const fm = TaskRecipes._fmOf(app, file);
            const linkText = (v) => (typeof TE._linkText === 'function' ? TE._linkText(v) : String(v == null ? '' : v).replace(/^\[\[|\]\]$/g, ''));
            const read = async (f) => {
                try { return await (typeof vault.cachedRead === 'function' ? vault.cachedRead(f) : vault.read(f)); } catch (_e) { return ''; }
            };
            const docsOf = (p) => (TD.list(app, p) || []).filter((x) => TD.isDoc(x.fm));
            const notes = [];
            for (const x of docsOf(file.path)) {
                const text = await read(x.file);
                notes.push({
                    path: x.path,
                    kind: x.kind,
                    title: x.title,
                    blank: TD.isBlank(text),
                    created_at: TaskRecipes._str(x.fm.created_at),
                    mtime: x.mtime,
                    prompt: x.kind === 'prompt' ? TD.extractPrompt(text) : '',
                });
            }
            const chain = [];
            let up = TE.parentNotePathOf(file.path);
            for (let i = 0; up && i < 16; i++) {
                const pf = vault.getAbstractFileByPath(up);
                if (!pf) break;
                chain.unshift({ path: up, title: TaskRecipes._str(TaskRecipes._fmOf(app, pf).title) });
                up = TE.parentNotePathOf(up);
            }
            const projectNotes = chain.length
                ? docsOf(chain[0].path).map((x) => ({ path: x.path, kind: x.kind, created_at: TaskRecipes._str(x.fm.created_at) }))
                : [];
            const subtasks = [];
            const dir = vault.getAbstractFileByPath(TE.taskFolderOf(file.path));
            for (const c of (dir && dir.children) || []) {
                if (!Array.isArray(c.children)) continue;
                const name = String(c.path).split('/').pop();
                if (name === 'notes') continue;
                const sf = vault.getAbstractFileByPath(c.path + '/' + name + '.md');
                const sfm = sf ? TaskRecipes._fmOf(app, sf) : null;
                if (!sf || !sfm || String(sfm.type || '') !== 'task') continue;
                subtasks.push({
                    path: sf.path,
                    title: TaskRecipes._str(sfm.title),
                    status: TE.taskState({ path: sf.path, status: sfm.status }),
                    sibling_rank: sfm.sibling_rank,
                    completed_at: sfm.completed_at,
                });
            }
            const taken = [];
            try { for (const f of vault.getMarkdownFiles() || []) taken.push(String(f.basename || TaskRecipes._baseOf(f.path)).toLowerCase()); } catch (_e) {}
            let root = '';
            try { const ad = vault.adapter; if (ad && typeof ad.getBasePath === 'function') root = String(ad.getBasePath() || ''); } catch (_e) { root = ''; }
            let vaultName = '';
            try { vaultName = typeof vault.getName === 'function' ? String(vault.getName() || '') : ''; } catch (_e) { vaultName = ''; }
            const t = TaskRecipes._now();
            return {
                now: t.now,
                iso: t.iso,
                root,
                vaultName,
                task: {
                    path: file.path,
                    title: TaskRecipes._str(fm.title),
                    status: TE.taskState({ path: file.path, status: fm.status }),
                    project: linkText(fm.project),
                    project_slug: TaskRecipes._str(fm.project_slug),
                    blank: TD.isBlank(await read(file)),
                },
                notes,
                chain,
                projectNotes,
                subtasks,
                taken,
            };
        } catch (_e) {
            return null;
        }
    }

    static _notice(msg, ms) { try { new Notice(msg, ms); } catch (_e) {} }

    /**
     * Copy recipe `key` for the task at `taskPath` and say so. opts.prompt
     * as in render. Resolves { ok, text }. Never throws.
     */
    static async copy(app, taskPath, key, opts) {
        const r = TaskRecipes.RECIPES.find((x) => x.key === key);
        const label = r ? r.label : 'Recipe';
        let text = '';
        try {
            const data = await TaskRecipes.gather(app, taskPath);
            text = data ? TaskRecipes.render(key, TaskRecipes.facts(data), opts) : '';
        } catch (_e) { text = ''; }
        let ok = false;
        if (text) {
            try {
                const TD = TaskRecipes._cjs().TaskDocs;
                ok = !!(TD && typeof TD.copyText === 'function'
                    ? await TD.copyText(text)
                    : (typeof navigator !== 'undefined' && navigator.clipboard ? await navigator.clipboard.writeText(text).then(() => true, () => false) : false));
            } catch (_e) { ok = false; }
        }
        TaskRecipes._notice(ok ? label + ' copied (' + text.length + ' characters)' : 'Could not copy the ' + label + ' recipe', ok ? 2500 : 5000);
        return { ok, text };
    }

    static get RECENT_KEY() { return 'sauce-recipes-recent'; }
    static get RECENT_MAX() { return 3; }

    static _storage() {
        try { return typeof window !== 'undefined' ? window.localStorage || null : null; } catch (_e) { return null; }
    }

    /** The keys last copied from the menu on this device, newest first; unknown keys dropped. Never throws. */
    static readRecent(storage) {
        const S = storage !== undefined ? storage : TaskRecipes._storage();
        try {
            const v = JSON.parse((S && S.getItem(TaskRecipes.RECENT_KEY)) || '[]');
            const known = new Set(TaskRecipes.RECIPES.map((r) => r.key));
            return Array.isArray(v) ? Array.from(new Set(v)).filter((k) => known.has(k)).slice(0, TaskRecipes.RECENT_MAX) : [];
        } catch (_e) { return []; }
    }

    /** Put `key` at the front of the recent keys. Best effort; never throws. */
    static markRecent(key, storage) {
        const S = storage !== undefined ? storage : TaskRecipes._storage();
        try {
            const next = [key].concat(TaskRecipes.readRecent(S).filter((k) => k !== key)).slice(0, TaskRecipes.RECENT_MAX);
            if (S) S.setItem(TaskRecipes.RECENT_KEY, JSON.stringify(next));
        } catch (_e) {}
    }

    /**
     * The Copy for agent menu for the task at opts.taskPath, anchored to
     * opts.anchor: the recipes last used on this device under Recent, then
     * every recipe in RECIPES, in its section. Without MenuPopover it
     * copies Run. Returns what MenuPopover.open returns, or the copy promise.
     */
    static openMenu(opts) {
        const o = opts || {};
        const app = o.app || (typeof window !== 'undefined' ? window.app : null);
        const taskPath = String(o.taskPath || '');
        const MP = TaskRecipes._cjs().MenuPopover;
        if (!MP || typeof MP.open !== 'function') return TaskRecipes.copy(app, taskPath, 'run');
        const entries = [];
        const row = (r) => ({
            label: r.label,
            hint: r.hint,
            onSelect: async () => { const res = await TaskRecipes.copy(app, taskPath, r.key); if (res.ok) TaskRecipes.markRecent(r.key); },
        });
        const recent = TaskRecipes.readRecent().map((k) => TaskRecipes.RECIPES.find((r) => r.key === k));
        if (recent.length) entries.push({ section: 'Recent' }, ...recent.map(row));
        let section = null;
        for (const r of TaskRecipes.RECIPES) {
            if (r.section !== section) { section = r.section; entries.push({ section }); }
            entries.push(row(r));
        }
        try { return MP.open(entries, { anchor: o.anchor, title: TaskRecipes.TITLE, animate: true }); } catch (_e) { return null; }
    }
}
