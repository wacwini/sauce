#!/usr/bin/env node
/**
 * run-task-recipes.js — Copy for agent: TaskRecipes fills one of five prompt
 * recipes (run, investigate, checkpoint, setup, wrapup) with a task's facts
 * and follows it with the ten rules. Checks the pure core on plain data
 * (paths, rules, skeletons, targets, blank notes, the project task, left-out
 * lines), gather against a fake vault, and the menu. Every rule check is
 * proved against a copy of task-recipes.js with that rule's line removed.
 * Spec: Docs/superpowers/specs/2026-12-14-task-recipes-design.md.
 * Zero-dep; exit 0 iff all pass.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const results = [];
const ok = (n, c, d) => { results.push([n, !!c]); console.log(`  ${c ? 'PASS' : 'FAIL'} — ${n}${c || d == null ? '' : ' — ' + d}`); };

const SRC = read('platform/mechanisms/task-entity/task-recipes.js');
const notices = [];
function NoticeStub(msg) { notices.push(String(msg)); }
const win = { customJS: {}, moment: null };
const loadTR = (src) => new Function('window', 'Notice', `${src}\nreturn TaskRecipes;`)(win, NoticeStub);
const TEClass = new Function(`${read('platform/mechanisms/task-entity/task-entity.js')}\nreturn TaskEntity;`)();
const TDocsClass = new Function('window', 'Notice', `${read('platform/mechanisms/task-entity/task-docs.js')}\nreturn TaskDocs;`)(win, NoticeStub);
const TDlgClass = new Function('window', 'Notice', 'document', 'globalThis', `${read('platform/mechanisms/task-entity/task-dialog.js')}\nreturn TaskDialog;`)(win, NoticeStub, { body: {} }, { customJS: win.customJS });
win.customJS.TaskEntity = new TEClass();
win.customJS.TaskDocs = new TDocsClass();
win.customJS.TaskDialog = new TDlgClass();
const TR = loadTR(SRC);
win.customJS.TaskRecipes = new TR();
const TD = TDocsClass;
const KEYS = ['run', 'investigate', 'checkpoint', 'setup', 'wrapup'];

// ---------- plain data: a subtask of a project task, and the project task ----------

const ROOT_DIR = '/Users/someone/Vaults/Work';
const P = 'spice/tasks/Platform';
const S = `${P}/1 - Inventory`;
const subData = () => ({
  now: '2026-12-14 09:30',
  iso: '2026-12-14T09:30:00-07:00',
  root: ROOT_DIR,
  vaultName: 'Work',
  task: { path: `${S}/1 - Inventory.md`, title: 'Inventory the repos', status: 'open', project: 'Sauce', project_slug: 'sauce' },
  notes: [
    { path: `${S}/notes/Prompt (1 - Inventory).md`, kind: 'prompt', title: 'Prompt', blank: false, created_at: '2026-12-02T10:00:00-07:00', prompt: 'Inventory every repo under ~/src.' },
    { path: `${S}/notes/Findings (1 - Inventory).md`, kind: 'findings', title: 'Findings', blank: false, created_at: '2026-12-03T10:00:00-07:00' },
    { path: `${S}/notes/Context (1 - Inventory).md`, kind: 'context', title: 'Context', blank: false, created_at: '2026-12-01T10:00:00-07:00' },
  ],
  chain: [{ path: `${P}/Platform.md`, title: 'Platform migration' }],
  projectNotes: [{ path: `${P}/notes/Context (Platform).md`, kind: 'context', created_at: '2026-12-01T09:00:00-07:00' }],
  subtasks: [
    { path: `${S}/Alpha/Alpha.md`, title: 'Alpha', status: 'open', sibling_rank: 2 },
    { path: `${S}/Bravo/Bravo.md`, title: 'Bravo', status: 'open', sibling_rank: 1 },
    { path: `${S}/Charlie/Charlie.md`, title: 'Charlie', status: 'done', completed_at: '2026-12-10' },
    { path: `${S}/Delta/Delta.md`, title: 'Delta', status: 'deleted' },
  ],
  taken: ['platform', '1 - inventory', 'prompt (1 - inventory)', 'findings (1 - inventory)', 'context (1 - inventory)', 'context (platform)', 'alpha', 'bravo', 'charlie', 'delta'],
});
const projData = () => ({
  now: '2026-12-14 09:30',
  iso: '2026-12-14T09:30:00-07:00',
  root: ROOT_DIR,
  vaultName: 'Work',
  task: { path: `${P}/Platform.md`, title: 'Platform migration', status: 'open', project: '', project_slug: '' },
  notes: [],
  chain: [],
  projectNotes: [],
  subtasks: [{ path: `${P}/1 - Inventory/1 - Inventory.md`, title: 'Inventory the repos', status: 'open' }],
  taken: ['platform', '1 - inventory'],
});
const SUB = TR.facts(subData());
const PROJ = TR.facts(projData());
const outputs = (T) => {
  const out = [];
  for (const f of [T.facts(subData()), T.facts(projData())]) for (const k of KEYS) out.push({ key: k, text: T.render(k, f) });
  return out;
};

// ---------- Paths ----------
{
  const all = outputs(TR);
  const bad = all.filter((o) => {
    const lines = o.text.split('\n').filter((l) => l.indexOf(ROOT_DIR) >= 0);
    return o.text.split(ROOT_DIR).length !== 2 || lines.length !== 1 || lines[0] !== '- Vault root on this machine: ' + ROOT_DIR;
  });
  ok('TR-PATHS in every recipe the vault root appears once, on the facts block\'s root line, and no other line holds it',
    all.length === 10 && bad.length === 0, bad.map((o) => o.key).join(','));
  const shape = all.every((o) => {
    const i = o.text.indexOf('\n\nTask facts (read from the vault on ');
    const j = o.text.indexOf('\n\nRules for this vault.');
    return i > 0 && j > i;
  });
  ok('TR-ORDER every recipe is its steps, a blank line, the facts block, a blank line, the rules', shape);
}

// ---------- Rules: one check per rule, each proved to fail without its line ----------
const GUIDE = 'ranch/scripts/task-entity/agent-guide.md';
const RULES = {
  0: 'Rules for this vault. They apply to every step above.',
  1: '1. Every vault path here is relative to the vault root in the task facts. If that folder does not exist, stop and say so.',
  2: `2. Before you write a note, read ${GUIDE}. If it is missing, carry on with these rules.`,
  3: '3. Write only to the notes named above. To add a note that is not named, name it "<Title> (<task name>).md" and start it from the skeleton below.',
  4: '4. In a note, point at other vault notes with [[wikilinks]], never with a full path: a task\'s folder moves when the task is finished. To open [[Name]], find Name.md under spice/tasks/.',
  5: '5. Keep each note\'s frontmatter and the two dataviewjs blocks under it. Write below them.',
  6: '6. Never change a task\'s status. In your report, list the tasks that are ready to mark done.',
  7: '7. Nothing here approves a push, a pull request, a merge, a change to production or to another team\'s system, or a message sent to a person. Ask first. Reading and local commands need no ask.',
  8: '8. Never write a secret, a token or customer data into a note.',
  9: '9. Set session: in the frontmatter of each note you write to this session\'s id or link.',
  10: '10. Finish with a report of ten lines or fewer: the verdict first, then the notes you wrote, the log line you added, and what needs the owner.',
};
const ruleHolds = (T, i) => {
  for (const f of [T.facts(subData()), T.facts(projData())]) {
    const want = RULES[i].replace('<task name>', f.task.name);
    for (const k of KEYS) {
      if (T.render(k, f).split('\n').indexOf(want) < 0) return false;
    }
  }
  return true;
};
for (let i = 0; i <= 10; i++) {
  const label = i === 0 ? 'the rules heading' : `rule ${i}`;
  ok(`TR-RULE-${i} every recipe carries ${label}, word for word`, ruleHolds(TR, i));
  const lines = SRC.split('\n');
  const needle = "'" + RULES[i].slice(0, 12);
  const at = lines.map((l, n) => (l.trim().indexOf(needle) === 0 ? n : -1)).filter((n) => n >= 0);
  let mutantFails = false;
  if (at.length === 1) {
    lines.splice(at[0], 1);
    try { mutantFails = !ruleHolds(loadTR(lines.join('\n')), i); } catch (_e) { mutantFails = false; }
  }
  ok(`TR-RULE-${i}-MUTANT the check for ${label} fails when that line is taken out of rules()`, at.length === 1 && mutantFails, `lines found: ${at.length}`);
}
{
  const plain = TR.rules(SUB);
  ok('TR-RULES-SAME the same rules text follows every recipe',
    outputs(TR).every((o) => /\n\nRules for this vault\./.test(o.text))
    && KEYS.every((k) => TR.render(k, SUB).endsWith(plain + '\n')));
}

// ---------- Skeletons ----------
{
  const skel = TD.compose('findings', 'Findings', '1 - Inventory', '2026-12-14T09:30:00-07:00').replace(/\n+$/, '');
  ok('TR-SKELETON-NOTE the note skeleton is TaskDocs.compose\'s output, under its one-line instruction',
    TR.rules(SUB).endsWith('\nSkeleton for a new note (set kind and title; created_at is the time you write it):\n' + skel));
  const text = TR.render('setup', SUB);
  const head = 'Skeleton for a new subtask (set title and created_at):\n';
  const start = text.indexOf(head);
  const body = start >= 0 ? text.slice(start + head.length, text.indexOf('\n\nTask facts')) : '';
  const fm = {};
  const m = /^---\n([\s\S]*?)\n---\n/.exec(body);
  if (m) {
    for (const line of m[1].split('\n')) {
      const kv = /^(\w+):(?: (.*))?$/.exec(line);
      if (!kv) continue;
      const v = kv[2] == null ? '' : kv[2];
      fm[kv[1]] = /^["[]/.test(v) ? JSON.parse(v) : v;
    }
  }
  const parsed = TEClass.parseNote(fm);
  ok('TR-SKELETON-TASK the subtask skeleton parses with TaskEntity.parseNote as an open task whose parent is this task, in its project',
    !!m && fm.type === 'task' && parsed.status === 'open' && parsed.parent_task === '1 - Inventory' && fm.project === '[[Sauce]]' && fm.project_slug === 'sauce'
    && /TaskChromeBar/.test(body) && /TaskNoteView/.test(body), JSON.stringify([fm, parsed.parent_task]));
}

// ---------- Targets ----------
{
  const withNotes = (notes, taken) => TR.facts(Object.assign(subData(), { notes, taken: taken || [] }));
  const n = (name, kind, blank, created) => ({ path: `${S}/notes/${name}.md`, kind, title: name, blank, created_at: created });
  const blankPrompt = TR.target(withNotes([n('Prompt (1 - Inventory)', 'prompt', true, '2026-12-02'), n('Later', 'prompt', true, '2026-12-05')]), 'prompt');
  ok('TR-TARGET-BLANK a blank Prompt is filled, the oldest first', blankPrompt.exists && blankPrompt.name === 'Prompt (1 - Inventory)');
  const one = TR.target(withNotes([n('Prompt (1 - Inventory)', 'prompt', false, '2026-12-02')]), 'prompt');
  const two = TR.target(withNotes([n('Prompt (1 - Inventory)', 'prompt', false, '2026-12-02'), n('Prompt 2 (1 - Inventory)', 'prompt', false, '2026-12-03')]), 'prompt');
  ok('TR-TARGET-NEXT a filled Prompt gives Prompt 2 (<Task>), and two give Prompt 3',
    !one.exists && one.path === `${S}/notes/Prompt 2 (1 - Inventory).md` && one.name === 'Prompt 2 (1 - Inventory)' && one.title === 'Prompt 2'
    && two.path === `${S}/notes/Prompt 3 (1 - Inventory).md`, JSON.stringify([one, two]));
  const first = TR.target(withNotes([]), 'findings');
  const clash = TR.target(withNotes([], ['findings (1 - inventory)', 'findings (1 - inventory) 2']), 'findings');
  ok('TR-TARGET-TAKEN the first note of a kind is <Label> (<Task>); a name taken elsewhere in the vault gets " 2", " 3"',
    first.path === `${S}/notes/Findings (1 - Inventory).md` && clash.path === `${S}/notes/Findings (1 - Inventory) 3.md`, JSON.stringify([first, clash]));
  const ctx = TR.target(withNotes([n('Context (1 - Inventory)', 'context', false, '2026-12-01'), n('Context old', 'context', false, '2026-11-01')]), 'context');
  const noCtx = TR.target(withNotes([]), 'context');
  ok('TR-TARGET-CONTEXT Context never gets a second note: the first by created_at, filled or not; else a new one',
    ctx.exists && ctx.name === 'Context old' && !noCtx.exists && noCtx.path === `${S}/notes/Context (1 - Inventory).md`);
  const runNew = TR.render('run', withNotes([]));
  const runFill = TR.render('run', withNotes([n('Findings (1 - Inventory)', 'findings', true, '2026-12-01')]));
  ok('TR-TARGET-WORDS the recipe says "fill it" for a note that exists and "create it from the skeleton below" for a new one',
    /Findings \(1 - Inventory\)\.md \(create it from the skeleton below\)\./.test(runNew) && /Findings \(1 - Inventory\)\.md \(fill it\)\./.test(runFill));
}

// ---------- Blank ----------
{
  const header = TD.compose('prompt', 'Prompt', 'T', '2026-12-14');
  const headings = header + '## Goal\n\n## State now\n\n### Log\n';
  const callouts = header + '> [!abstract] Verdict\n>\n> [!info]- Evidence\n\n<!-- fill me -->\n';
  ok('TR-BLANK a header-only note, a headings-only skeleton and an empty-callout skeleton are blank',
    TD.isBlank(header) && TD.isBlank(headings) && TD.isBlank(callouts) && TD.isBlank('') && TD.isBlank(null));
  ok('TR-BLANK-TEXT one line of text is not blank, in a callout or not',
    !TD.isBlank(header + 'Look at the dir.\n') && !TD.isBlank(callouts + '> It works.\n') && !TD.isBlank(headings + '- one\n'));
  ok('TR-BLANK-COMMENTS comments are read left to right: two comments are blank; text left outside a comment, nested or overlapping, is not',
    TD.isBlank(header + '<!-- a --><!-- b\n c -->\n') && TD.isBlank(header + '<!-- a <!-- b -->\n')
    && !TD.isBlank(header + '<!-<!-- x -->-\n') && !TD.isBlank(header + '<!-- a <!-- b --> c -->\n'));
  ok('TR-BLANK-UNCLOSED an unclosed <!-- and what follows count as text, so the note is not blank',
    !TD.isBlank(header + '<!-- never closed\n') && !TD.isBlank(header + '<!-- a -->\n<!--\n'));
  ok('TR-BLANK-INSTANCE the class reaches isBlank and copyText from its customJS instance',
    win.customJS.TaskDocs.isBlank(header) === true && typeof win.customJS.TaskDocs.copyText === 'function'
    && typeof win.customJS.TaskDocs.forClaude === 'undefined' && typeof TD.claudeContext === 'undefined');
}

// ---------- Project task, log step ----------
{
  const subLog = TR.logStep(SUB, 'Findings 2 (1 - Inventory)');
  ok('TR-LOG-SUBTASK a subtask\'s log step names the project task\'s Context note',
    subLog === 'Append one line to the Log section at the end of spice/tasks/Platform/notes/Context (Platform).md (add the section if it is missing): "- <YYYY-MM-DD> · [[1 - Inventory]] · <one sentence> · [[Findings 2 (1 - Inventory)]]".', subLog);
  const withCtx = TR.facts(Object.assign(projData(), { notes: [{ path: `${P}/notes/Context (Platform).md`, kind: 'context', blank: false, created_at: '2026-12-01' }] }));
  ok('TR-LOG-PROJECT the project task\'s log step names its own Context; with none the step is left out, except where the recipe creates it',
    /end of spice\/tasks\/Platform\/notes\/Context \(Platform\)\.md /.test(TR.logStep(withCtx, 'X'))
    && TR.logStep(PROJ, 'X') === '' && /Context \(Platform\)\.md/.test(TR.logStep(PROJ, 'X', { creating: true }))
    && !/Log section/.test(TR.render('run', PROJ).split('\n\nTask facts')[0])
    && !/Log section/.test(TR.render('investigate', PROJ).split('\n\nTask facts')[0])
    && /^3\. Append one line to the Log section at the end of spice\/tasks\/Platform\/notes\/Context \(Platform\)\.md/m.test(TR.render('checkpoint', PROJ)));
}

// ---------- Run ----------
{
  const run = TR.render('run', SUB);
  ok('TR-RUN-PROMPT with a filled prompt the steps start with that prompt, then When the work is done',
    run.indexOf('Inventory every repo under ~/src.\n\nWhen the work is done:\n1. Write what you did and what you found to spice/tasks/Platform/1 - Inventory/notes/Findings 2 (1 - Inventory).md (create it from the skeleton below).\n2. Append one line') === 0, run.slice(0, 300));
  const none = TR.render('run', TR.facts(Object.assign(subData(), { notes: [] })));
  ok('TR-RUN-NONE without one they start with Do this task and the read-first list',
    none.indexOf('Do this task: "Inventory the repos".\nRead first, in this order: spice/tasks/Platform/notes/Context (Platform).md, then spice/tasks/Platform/1 - Inventory/1 - Inventory.md. The ask is the task note\'s text.\n\nWhen the work is done:\n1. ') === 0, none.slice(0, 300));
  const clicked = TR.render('run', SUB, { prompt: { name: 'Other', text: 'Use this one.\n\n' } });
  const blankPrompt = TR.render('run', TR.facts(Object.assign(subData(), { notes: [{ path: `${S}/notes/P.md`, kind: 'prompt', blank: true, created_at: '1', prompt: '' }] })));
  const pr = (name, created, text) => ({ path: `${S}/notes/${name}.md`, kind: 'prompt', blank: false, created_at: created, prompt: text });
  const newest = TR.render('run', TR.facts(Object.assign(subData(), { notes: [pr('Undated', '', 'Old.'), pr('A', '2026-12-02', 'First.'), pr('B', '2026-12-05', 'Second.'), pr('C', '2026-12-03', 'Middle.')] })));
  ok('TR-RUN-NEWEST Run uses the newest filled prompt by created_at; one with no created_at counts as oldest', newest.indexOf('Second.\n\n') === 0, newest.slice(0, 40));
  ok('TR-RUN-CLICKED the prompt whose header card was clicked wins; a blank prompt note is not a prompt',
    clicked.indexOf('Use this one.\n\nWhen the work is done:') === 0 && blankPrompt.indexOf('Do this task:') === 0);
}

// ---------- Recipe wording ----------
{
  const inv = TR.render('investigate', SUB).split('\n\nTask facts')[0];
  ok('TR-INVESTIGATE the investigate steps, word for word', inv === [
    'Investigate the task "Inventory the repos" and report. Change nothing outside the notes named here: no code, no infrastructure, no messages.',
    'Read first, in this order: spice/tasks/Platform/notes/Context (Platform).md, spice/tasks/Platform/1 - Inventory/notes/Context (1 - Inventory).md, then spice/tasks/Platform/1 - Inventory/1 - Inventory.md. The question is the task note\'s text.',
    'Write spice/tasks/Platform/1 - Inventory/notes/Findings 2 (1 - Inventory).md (create it from the skeleton below) with these sections, in this order:',
    '1. Verdict: three lines or fewer.',
    '2. What is true today: each fact with how you checked it.',
    '3. Options: for each one, what it is, what it costs and what could go wrong.',
    '4. Recommendation.',
    '5. Not verified: what you assumed, and why you could not check it.',
    '6. Questions for the owner.',
    'Then: Append one line to the Log section at the end of spice/tasks/Platform/notes/Context (Platform).md (add the section if it is missing): "- <YYYY-MM-DD> · [[1 - Inventory]] · <one sentence> · [[Findings 2 (1 - Inventory)]]".',
  ].join('\n'), inv);
  const cp = TR.render('checkpoint', SUB).split('\n\nTask facts')[0].split('\n');
  ok('TR-CHECKPOINT checkpoint rewrites the task\'s Context, writes the next prompt to a new Prompt 2, logs it and replies with its name',
    cp[0] === 'Checkpoint this session for the task "Inventory the repos", so that a session with no memory can continue from the notes alone.'
    && cp[1].indexOf('1. Rewrite spice/tasks/Platform/1 - Inventory/notes/Context (1 - Inventory).md: the goal, the state now,') === 0 && /Keep its Log section\.$/.test(cp[1])
    && cp[2].indexOf('2. Write the continuation prompt to spice/tasks/Platform/1 - Inventory/notes/Prompt 2 (1 - Inventory).md (create it from the skeleton below). Start it with how to use it:') === 0
    && /Do not repeat these rules in it; the copy button adds them\.$/.test(cp[2])
    && /^3\. Append one line .*\[\[Prompt 2 \(1 - Inventory\)\]\]"\.$/.test(cp[3])
    && cp[4] === '4. Reply with the name of the prompt note, so the owner can copy it into a new session.' && cp.length === 5, cp.join('\n'));
  const cpNew = TR.render('checkpoint', PROJ).split('\n')[1];
  ok('TR-CHECKPOINT-CREATE with no Context note the first step creates it', cpNew.indexOf('1. Create spice/tasks/Platform/notes/Context (Platform).md: ') === 0, cpNew);
  const su = TR.render('setup', SUB).split('\n\nTask facts')[0].split('\n');
  ok('TR-SETUP set up project names the task\'s own Context as the project context and puts new subtasks under the task folder',
    su[0].indexOf('Set up the task "Inventory the repos" as a project that documents itself:') === 0
    && su[2].indexOf('1. Rewrite the project context spice/tasks/Platform/1 - Inventory/notes/Context (1 - Inventory).md: ') === 0
    && su[3] === '2. Make one subtask per step. The subtasks that exist are in the task facts: keep them and their names. Create a missing one as a folder and a note of the same name, "<n> - <Title>", under spice/tasks/Platform/1 - Inventory/, from the task skeleton below.'
    && su[6] === '5. Do not create Findings notes. The session that does the work writes them.'
    && su[7] === '6. Reply with a table: step, subtask, where to run it, what it waits on.', su.slice(0, 8).join('\n'));
  const wu = TR.render('wrapup', SUB).split('\n\nTask facts')[0].split('\n');
  ok('TR-WRAPUP wrap up writes findings, brings the Context up to date, logs and lists what is ready to mark done',
    wu[0] === 'Wrap up this session\'s work on the task "Inventory the repos".'
    && wu[1].indexOf('1. Write spice/tasks/Platform/1 - Inventory/notes/Findings 2 (1 - Inventory).md (create it from the skeleton below): the verdict in three lines or fewer,') === 0
    && wu[2] === '2. Bring the state-now part of spice/tasks/Platform/1 - Inventory/notes/Context (1 - Inventory).md up to date.'
    && /^3\. Append one line/.test(wu[3]) && wu[4] === '4. In your reply, list the tasks that are ready to mark done.', wu.join('\n'));
  ok('TR-UNKNOWN an unknown recipe renders nothing', TR.render('nope', SUB) === '' && TR.render('run', null) === '');
}

// ---------- Facts block ----------
{
  const block = TR.factsBlock(SUB);
  ok('TR-FACTS the facts block, line for line', block === [
    'Task facts (read from the vault on 2026-12-14 09:30):',
    `- Vault root on this machine: ${ROOT_DIR}`,
    '- Task: "Inventory the repos" · spice/tasks/Platform/1 - Inventory/1 - Inventory.md · open',
    '- Notes folder: spice/tasks/Platform/1 - Inventory/notes/',
    '- Notes there now: "Prompt (1 - Inventory)" prompt, filled · "Findings (1 - Inventory)" findings, filled · "Context (1 - Inventory)" context, filled',
    '- Parent chain: Platform migration › Inventory the repos',
    '- Project task: "Platform migration" · spice/tasks/Platform/Platform.md',
    '- Project context: spice/tasks/Platform/notes/Context (Platform).md (exists)',
    '- Subtasks: "Bravo" open · "Alpha" open · "Charlie" done',
    '- Project: Sauce',
  ].join('\n'), block);
  const TNV = new Function('window', `${read('platform/mechanisms/task-entity/task-note-view.js')}\nreturn TaskNoteView;`)(win);
  const kids = subData().subtasks.concat([{ path: `${S}/Echo/Echo.md`, title: 'Echo', status: 'done', completed_at: '2026-12-12' }, { path: `${S}/Fox/Fox.md`, title: 'Fox', status: 'open' }]);
  const cardOrder = TNV._orderedChildren('k', new Map([['k', kids]])).map((t) => t.title).join(',');
  const ours = TR.facts(Object.assign(subData(), { subtasks: kids })).subtasks.map((t) => t.title).join(',');
  ok('TR-FACTS-ORDER subtasks list in the task card\'s order (TaskNoteView._orderedChildren)', cardOrder === ours, `${cardOrder} vs ${ours}`);
}

// ---------- No root, left out ----------
{
  const noRoot = TR.facts(Object.assign(subData(), { root: '' }));
  const all = KEYS.map((k) => TR.render(k, noRoot));
  ok('TR-NO-ROOT a blank vault root gives the not-known line and no absolute path',
    all.every((t) => t.split('\n')[t.split('\n').indexOf('') + 2] === '- Vault root: not known on this device. The vault is named "Work". Find it, and stop if you cannot.'
      || t.indexOf('\n- Vault root: not known on this device. The vault is named "Work". Find it, and stop if you cannot.\n') > 0)
    && all.every((t) => !/(^|[\s(])\/(Users|home)\//m.test(t) && t.indexOf('Vault root on this machine') < 0));
  const noCtx = TR.facts(Object.assign(subData(), { notes: [] }));
  const wu = TR.render('wrapup', noCtx).split('\n\nTask facts')[0].split('\n');
  ok('TR-LEFT-OUT-WRAPUP wrap up on a task with no Context has no state-now step, and the steps renumber',
    wu.length === 4 && !/state-now/.test(wu.join('\n')) && /^2\. Append one line/.test(wu[2]) && /^3\. In your reply/.test(wu[3]), wu.join('\n'));
  const pb = TR.factsBlock(PROJ);
  ok('TR-LEFT-OUT-PROJECT a project task has no Parent chain or Project task line; empty lines are left out; no notes reads none',
    !/Parent chain|Project task:|- Project: /.test(pb) && /\n- Notes there now: none\n/.test(pb)
    && /\n- Project context: spice\/tasks\/Platform\/notes\/Context \(Platform\)\.md \(not written yet\)\n/.test(pb)
    && /\n- Subtasks: "Inventory the repos" open$/.test(pb), pb);
}

// ---------- gather against a fake vault ----------

function makeApp(seed, opts) {
  const o = opts || {};
  const files = new Map();
  const folders = new Map();
  const dirOf = (p) => p.slice(0, p.lastIndexOf('/'));
  const addFolder = (d) => { for (let x = d; x; x = x.lastIndexOf('/') < 0 ? '' : dirOf(x)) if (!folders.has(x)) folders.set(x, { path: x, children: [] }); };
  for (const [p, v] of Object.entries(seed)) {
    addFolder(dirOf(p));
    files.set(p, { path: p, basename: p.split('/').pop().replace(/\.md$/, ''), extension: 'md', _fm: v.fm || null, _body: v.body || '', stat: { mtime: v.mtime || 1 } });
  }
  for (const f of folders.values()) f.children = [];
  for (const f of folders.values()) { const d = folders.get(dirOf(f.path)); if (d && d !== f) d.children.push(f); }
  for (const f of files.values()) { const d = folders.get(dirOf(f.path)); if (d) d.children.push(f); }
  return {
    vault: {
      adapter: o.noBase ? {} : { getBasePath: () => ROOT_DIR },
      getName: () => 'Work',
      getAbstractFileByPath: (p) => files.get(p) || folders.get(p) || null,
      getMarkdownFiles: () => Array.from(files.values()),
      cachedRead: async (f) => f._body,
    },
    metadataCache: { getFileCache: (f) => (f && f._fm ? { frontmatter: f._fm } : null) },
  };
}

(async () => {
  const D = 'spice/tasks/_done/2026/12/Platform';
  const header = TD.compose('prompt', 'Prompt', 'x', '2026-12-01');
  const app = makeApp({
    [`${D}/Platform.md`]: { fm: { type: 'task', title: 'Platform migration', status: 'done', project: '[[Sauce]]' } },
    [`${D}/notes/Context (Platform).md`]: { fm: { type: 'task-doc', kind: 'context', created_at: '2026-12-01T09:00:00-07:00' }, body: header + 'Goal: move.\n' },
    [`${D}/1 - Inventory/1 - Inventory.md`]: { fm: { type: 'task', title: 'Inventory the repos', status: 'done', project: '[[Sauce]]', project_slug: 'sauce' } },
    [`${D}/1 - Inventory/notes/Prompt (1 - Inventory).md`]: { fm: { type: 'task-doc', kind: 'prompt', title: 'Prompt', created_at: '2026-12-02' }, body: header + 'Inventory every repo.\n' },
    [`${D}/1 - Inventory/notes/Prompt 2 (1 - Inventory).md`]: { fm: { type: 'task-doc', kind: 'prompt', title: 'Prompt 2', created_at: '2026-12-03' }, body: header },
    [`${D}/1 - Inventory/notes/Loose.md`]: { fm: null, body: 'stray' },
    [`${D}/1 - Inventory/Alpha/Alpha.md`]: { fm: { type: 'task', title: 'Alpha', status: 'open' } },
    'spice/tasks/Elsewhere/Elsewhere.md': { fm: { type: 'task', title: 'Elsewhere' } },
    'spice/tasks/Flat.md': { fm: { type: 'task', title: 'Flat' } },
  });
  const data = await TR.gather(app, `${D}/1 - Inventory/1 - Inventory.md`);
  const f = data && TR.facts(data);
  ok('TR-GATHER-DONE a task under _done/YYYY/MM/ keeps its real path, and its project task is the top of the folder chain there',
    !!f && f.task.path === `${D}/1 - Inventory/1 - Inventory.md` && f.task.status === 'done' && f.projectTask.path === `${D}/Platform.md`
    && f.projectContext.path === `${D}/notes/Context (Platform).md` && f.projectContext.exists && f.task.project === 'Sauce', JSON.stringify(f && [f.task, f.projectTask, f.projectContext]));
  ok('TR-GATHER-NOTES only type: task-doc notes count; blank and prompt text are read from the note',
    !!f && f.notes.length === 2 && f.notes.find((n) => n.name === 'Prompt 2 (1 - Inventory)').blank === true
    && f.notes.find((n) => n.name === 'Prompt (1 - Inventory)').prompt === 'Inventory every repo.'
    && TR.target(f, 'prompt').name === 'Prompt 2 (1 - Inventory)', JSON.stringify(f && f.notes));
  ok('TR-GATHER-REST the root, vault name, subtasks and taken names come from the vault',
    !!data && data.root === ROOT_DIR && data.vaultName === 'Work' && data.subtasks.length === 1 && data.subtasks[0].title === 'Alpha'
    && data.taken.indexOf('elsewhere') >= 0 && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(data.now));
  const mobile = await TR.gather(makeApp({ 'spice/tasks/A/A.md': { fm: { type: 'task', title: 'A' } } }, { noBase: true }), 'spice/tasks/A/A.md');
  ok('TR-GATHER-NO-BASE an adapter without getBasePath gives a blank root', !!mobile && mobile.root === '' && TR.facts(mobile).isProject);
  ok('TR-GATHER-NONE a missing or flat task gives null',
    (await TR.gather(app, 'spice/tasks/Nope/Nope.md')) === null && (await TR.gather(app, 'spice/tasks/Flat.md')) === null);

  // ---------- the menu ----------
  const copied = [];
  win.customJS.TaskTodayList = { copyText: async (t) => { copied.push(t); return true; } };
  const opened = [];
  win.customJS.MenuPopover = { open: (entries, opts) => { opened.push({ entries, opts }); return { overlay: true }; } };
  const anchor = { id: 'btn' };
  const T = `${D}/1 - Inventory/1 - Inventory.md`;
  win.customJS.TaskRecipes.openMenu({ app, taskPath: T, anchor });
  const m = opened[0];
  const sections = m ? m.entries.filter((e) => 'section' in e && !('label' in e)).map((e) => e.section) : [];
  const rows = m ? m.entries.filter((e) => 'label' in e).map((e) => e.label) : [];
  ok('TR-MENU openMenu passes five entries in two sections to MenuPopover.open, titled Copy for agent, on the anchor',
    !!m && JSON.stringify(sections) === JSON.stringify(['Start a new session', 'For the session you are in'])
    && JSON.stringify(rows) === JSON.stringify(['Run this task', 'Investigate', 'Checkpoint', 'Set up project', 'Wrap up'])
    && m.entries[0].section === 'Start a new session' && m.entries[3].section === 'For the session you are in'
    && m.opts.title === 'Copy for agent' && m.opts.anchor === anchor, JSON.stringify(m && m.entries.map((e) => e.label || e.section)));
  notices.length = 0;
  m.entries.find((e) => e.label === 'Wrap up').onSelect();
  await new Promise((r) => setTimeout(r, 20));
  ok('TR-MENU-COPY choosing an entry copies that recipe and says how long it is',
    copied.length === 1 && copied[0].indexOf('Wrap up this session\'s work on the task "Inventory the repos".') === 0
    && notices[0] === 'Wrap up copied (' + copied[0].length + ' characters)', notices.join(' | '));
  delete win.customJS.MenuPopover;
  notices.length = 0;
  const res = await win.customJS.TaskRecipes.openMenu({ app, taskPath: T, anchor });
  ok('TR-MENU-FALLBACK without MenuPopover it copies Run', !!res && res.ok && copied.length === 2 && copied[1].indexOf('Inventory every repo.\n\nWhen the work is done:') === 0
    && notices[0] === 'Run this task copied (' + copied[1].length + ' characters)');
  win.customJS.TaskTodayList = { copyText: async () => false };
  notices.length = 0;
  await win.customJS.TaskRecipes.copy(app, T, 'investigate');
  ok('TR-MENU-FAIL a failed copy says which recipe could not be copied', notices[0] === 'Could not copy the Investigate recipe');

  // ---------- shipping ----------
  const manifest = JSON.parse(read('platform/mechanisms/task-entity/manifest.json'));
  const dest = (src) => ((manifest.files.find((x) => x.source === src) || {}).dest || '').replace('{{scripts_path}}', 'ranch/scripts');
  ok('TR-MANIFEST the class ships and loads, and the agent guide installs at TaskRecipes.GUIDE',
    manifest.customjs_classes.includes('TaskRecipes') && dest('task-recipes.js') === 'ranch/scripts/task-entity/task-recipes.js'
    && dest('agent-guide.md') === TR.GUIDE && TR.GUIDE === GUIDE && fs.existsSync(path.join(ROOT, 'platform/mechanisms/task-entity/agent-guide.md')));
  const row = (manifest.claude_surface || []).map((s) => s.row || {}).find((r) => r.path === 'spice/tasks/<Task>/notes/');
  ok('TR-MANIFEST-AGENTS the vault CLAUDE.md notes row says session: on any note a session writes, wikilinks, and the guide\'s path',
    !!row && /session: \(its session URL or id\) on any note it writes/.test(row.purpose) && /\[\[wikilinks\]\]/.test(row.purpose) && row.purpose.indexOf(TR.GUIDE) >= 0, row && row.purpose);
  const guide = read('platform/mechanisms/task-entity/agent-guide.md');
  ok('TR-GUIDE the guide covers Context, Prompt, Findings, Log, Names, Subtasks, Links and Style, and holds no installer token',
    ['## Context', '## Prompt', '## Findings', '## Log', '## Names', '## Subtasks', '## Links', '## Style'].every((h) => guide.indexOf('\n' + h + '\n') >= 0)
    && !/\{\{/.test(guide) && guide.indexOf('- <YYYY-MM-DD> · [[<task name>]] · <one sentence> · [[<note name>]]') >= 0);
  const mirrors = ['task-recipes.js', 'agent-guide.md', 'task-docs.js', 'task-today-list.js'].filter((n) => {
    const m2 = path.join(ROOT, 'ranch/scripts/task-entity', n);
    return !fs.existsSync(m2) || fs.readFileSync(m2, 'utf8') !== read('platform/mechanisms/task-entity/' + n);
  });
  ok('TR-MIRROR the ranch/scripts mirrors equal their platform source', mirrors.length === 0, mirrors.join(', '));
  ok('TR-INSTANCE every method a caller reaches through customJS is on the instance',
    ['facts', 'target', 'rules', 'logStep', 'factsBlock', 'render', 'gather', 'copy', 'openMenu'].every((k) => typeof win.customJS.TaskRecipes[k] === 'function')
    && win.customJS.TaskRecipes.GUIDE === GUIDE && win.customJS.TaskRecipes.RECIPES.length === 5);

  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
