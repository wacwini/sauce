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
            { key: 'run', label: 'Run this task', section: 'Start a new session' },
            { key: 'investigate', label: 'Investigate', section: 'Start a new session' },
            { key: 'checkpoint', label: 'Checkpoint', section: 'For the session you are in' },
            { key: 'setup', label: 'Set up project', section: 'For the session you are in' },
            { key: 'wrapup', label: 'Wrap up', section: 'For the session you are in' },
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
     *   task: { path, title, status, project, project_slug },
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

    static _how(t) { return t && t.exists ? 'fill it' : 'create it from the skeleton below'; }

    /**
     * The step that appends one line to the Log section of the project
     * context. On the project task that is its own Context note; when that
     * does not exist the step is '' unless opts.creating (the recipe creates
     * it). Pure.
     */
    static logStep(facts, noteName, opts) {
        const f = facts || {};
        const pc = f.projectContext || {};
        if (f.isProject && !pc.exists && !(opts && opts.creating)) return '';
        return 'Append one line to the Log section at the end of ' + pc.path
            + ' (add the section if it is missing): "- <YYYY-MM-DD> · [[' + f.task.name + ']] · <one sentence> · [[' + noteName + ']]".';
    }

    /** The skeleton a new note starts from: TaskDocs.compose's output. */
    static _noteSkeleton(f) {
        const TD = TaskRecipes._cjs().TaskDocs;
        if (!TD || typeof TD.compose !== 'function') return '';
        return TD.compose('findings', 'Findings', f.task.name, f.iso);
    }

    /** The skeleton a new subtask starts from: what the task dialog writes. */
    static _taskSkeleton(f) {
        const cjs = TaskRecipes._cjs();
        const TE = cjs.TaskEntity;
        const TDlg = cjs.TaskDialog;
        if (!TE || !TDlg || typeof TE.composeNote !== 'function' || typeof TDlg.renderNote !== 'function') return '';
        const project = f.task.project ? { name: f.task.project, slug: f.task.project_slug } : null;
        const note = TE.composeNote({ title: '', parent_task: '[[' + f.task.name + ']]', project, links: [], now: f.iso });
        return TDlg.renderNote(note.frontmatter, note.body).replace(/\n+$/, '');
    }

    /** The rules every recipe ends with. Pure. */
    static rules(facts) {
        const f = facts || {};
        const lines = [
            'Rules for this vault. They apply to every step above.',
            '1. Every vault path here is relative to the vault root in the task facts. If that folder does not exist, stop and say so.',
            '2. Before you write a note, read ' + TaskRecipes.GUIDE + '. If it is missing, carry on with these rules.',
            '3. Write only to the notes named above. To add a note that is not named, name it "<Title> (' + f.task.name + ').md" and start it from the skeleton below.',
            '4. In a note, point at other vault notes with [[wikilinks]], never with a full path: a task\'s folder moves when the task is finished. To open [[Name]], find Name.md under spice/tasks/.',
            '5. Keep each note\'s frontmatter and the two dataviewjs blocks under it. Write below them.',
            '6. Never change a task\'s status. In your report, list the tasks that are ready to mark done.',
            '7. Nothing here approves a push, a pull request, a merge, a change to production or to another team\'s system, or a message sent to a person. Ask first. Reading and local commands need no ask.',
            '8. Never write a secret, a token or customer data into a note.',
            '9. Set session: in the frontmatter of each note you write to this session\'s id or link.',
            '10. Finish with a report of ten lines or fewer: the verdict first, then the notes you wrote, the log line you added, and what needs the owner.',
        ];
        const skeleton = TaskRecipes._noteSkeleton(f);
        if (skeleton) lines.push('', 'Skeleton for a new note (set kind and title; created_at is the time you write it):', skeleton.replace(/\n+$/, ''));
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
        if (f.subtasks.length) out.push('- Subtasks: ' + f.subtasks.map((s) => '"' + s.title + '" ' + s.status).join(' · '));
        if (f.task.project) out.push('- Project: ' + f.task.project);
        return out.join('\n');
    }

    /** "a", "a, then b", "a, b, then c". */
    static _inOrder(items) {
        if (items.length < 2) return items.join('');
        return items.slice(0, -1).join(', ') + ', then ' + items[items.length - 1];
    }

    /**
     * What to read first: the project context (when it exists and is not
     * this task's own), this task's Context note (when filled), the task note.
     */
    static _readFirst(f) {
        const out = [];
        if (!f.isProject && f.projectContext.exists) out.push(f.projectContext.path);
        if (f.ownContext && !f.ownContext.blank) out.push(f.ownContext.path);
        out.push(f.task.path);
        return TaskRecipes._inOrder(out);
    }

    static _numbered(steps) { return steps.filter(Boolean).map((s, i) => (i + 1) + '. ' + s); }

    /** The newest filled prompt note: { name, text }, or null. */
    static _currentPrompt(f) {
        const filled = f.notes.filter((n) => n.kind === 'prompt' && !n.blank && n.prompt.trim());
        filled.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || (b.mtime - a.mtime));
        return filled[0] ? { name: filled[0].name, text: filled[0].prompt } : null;
    }

    static _steps(key, f, o) {
        const quote = '"' + f.task.title + '"';
        const findings = TaskRecipes.target(f, 'findings');
        const context = TaskRecipes.target(f, 'context');
        if (key === 'run') {
            const prompt = o.prompt && String(o.prompt.text || '').trim() ? o.prompt : TaskRecipes._currentPrompt(f);
            const head = prompt
                ? [String(prompt.text).replace(/\s+$/, '')]
                : ['Do this task: ' + quote + '.', 'Read first, in this order: ' + TaskRecipes._readFirst(f) + '. The ask is the task note\'s text.'];
            return head.concat(['', 'When the work is done:'], TaskRecipes._numbered([
                'Write what you did and what you found to ' + findings.path + ' (' + TaskRecipes._how(findings) + ').',
                TaskRecipes.logStep(f, findings.name),
            ]));
        }
        if (key === 'investigate') {
            const log = TaskRecipes.logStep(f, findings.name);
            return [
                'Investigate the task ' + quote + ' and report. Change nothing outside the notes named here: no code, no infrastructure, no messages.',
                'Read first, in this order: ' + TaskRecipes._readFirst(f) + '. The question is the task note\'s text.',
                'Write ' + findings.path + ' (' + TaskRecipes._how(findings) + ') with these sections, in this order:',
                '1. Verdict: three lines or fewer.',
                '2. What is true today: each fact with how you checked it.',
                '3. Options: for each one, what it is, what it costs and what could go wrong.',
                '4. Recommendation.',
                '5. Not verified: what you assumed, and why you could not check it.',
                '6. Questions for the owner.',
            ].concat(log ? ['Then: ' + log] : []);
        }
        if (key === 'checkpoint') {
            const prompt = TaskRecipes.target(f, 'prompt');
            return ['Checkpoint this session for the task ' + quote + ', so that a session with no memory can continue from the notes alone.'].concat(TaskRecipes._numbered([
                (context.exists ? 'Rewrite ' : 'Create ') + context.path + ': the goal, the state now, the decisions made and why, what is verified and what is assumed, where things live (repositories, branches, links) and the open questions. Keep its Log section.',
                'Write the continuation prompt to ' + prompt.path + ' (' + TaskRecipes._how(prompt) + '). Start it with how to use it: the folder to start the session in, and the tool. Then what to read first (as [[wikilinks]]), where the work stands, the next steps in order, and what done looks like. Do not paste the context into the prompt; point at the Context note. Do not repeat these rules in it; the copy button adds them.',
                TaskRecipes.logStep(f, prompt.name, { creating: true }),
                'Reply with the name of the prompt note, so the owner can copy it into a new session.',
            ]));
        }
        if (key === 'setup') {
            const out = [
                'Set up the task ' + quote + ' as a project that documents itself: one subtask per step, each with its own Context and Prompt, and one project context that every session reads.',
                'The plan comes from the task note, the notes listed in the task facts and what this session already knows. If that is not enough to plan from, say what is missing and stop.',
            ].concat(TaskRecipes._numbered([
                (context.exists ? 'Rewrite ' : 'Create ') + 'the project context ' + context.path + ': the goal, the state now, the decisions, the constraints, where things live, the steps in order (one line each, as [[links]] to the subtasks), and a Log section at the end.',
                'Make one subtask per step. The subtasks that exist are in the task facts: keep them and their names. Create a missing one as a folder and a note of the same name, "<n> - <Title>", under ' + f.task.folder + '/, from the task skeleton below.',
                'In each subtask, write notes/Context (<subtask name>).md: only what that step needs beyond the project context. Link the project context; do not restate it.',
                'In each subtask, write notes/Prompt (<subtask name>).md for a session with no memory: how to use it (the folder to start the session in, and the tool), what to read first, what to do, and what done looks like. Do not repeat these rules in it; the copy button adds them.',
                'Do not create Findings notes. The session that does the work writes them.',
                'Reply with a table: step, subtask, where to run it, what it waits on.',
            ]));
            const skeleton = TaskRecipes._taskSkeleton(f);
            return skeleton ? out.concat(['', 'Skeleton for a new subtask (set title and created_at):', skeleton]) : out;
        }
        if (key === 'wrapup') {
            return ['Wrap up this session\'s work on the task ' + quote + '.'].concat(TaskRecipes._numbered([
                'Write ' + findings.path + ' (' + TaskRecipes._how(findings) + '): the verdict in three lines or fewer, what you changed (with links to pull requests and commits), what you learned, the evidence, what in the Context notes is now wrong, and the next steps.',
                f.ownContext ? 'Bring the state-now part of ' + f.ownContext.path + ' up to date.' : '',
                TaskRecipes.logStep(f, findings.name),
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
        return steps.join('\n') + '\n\n' + TaskRecipes.factsBlock(f) + '\n\n' + TaskRecipes.rules(f) + '\n';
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

    /**
     * The Copy for agent menu for the task at opts.taskPath, anchored to
     * opts.anchor: five recipes in two sections. Without MenuPopover it
     * copies Run. Returns what MenuPopover.open returns, or the copy promise.
     */
    static openMenu(opts) {
        const o = opts || {};
        const app = o.app || (typeof window !== 'undefined' ? window.app : null);
        const taskPath = String(o.taskPath || '');
        const MP = TaskRecipes._cjs().MenuPopover;
        if (!MP || typeof MP.open !== 'function') return TaskRecipes.copy(app, taskPath, 'run');
        const entries = [];
        let section = null;
        for (const r of TaskRecipes.RECIPES) {
            if (r.section !== section) { section = r.section; entries.push({ section }); }
            entries.push({ label: r.label, onSelect: () => { TaskRecipes.copy(app, taskPath, r.key); } });
        }
        try { return MP.open(entries, { anchor: o.anchor, title: TaskRecipes.TITLE, animate: true }); } catch (_e) { return null; }
    }
}
