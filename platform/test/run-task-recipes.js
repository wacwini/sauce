#!/usr/bin/env node
/**
 * run-task-recipes.js — Copy for agent: TaskRecipes fills one of seventeen
 * task recipes with a task's facts, or one of three vault-wide recipes
 * (Plan my day, Week in review, Meeting to tasks) with the vault's tasks,
 * and follows it with the eleven rules. Checks the pure core on plain data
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
const KEYS = ['run', 'investigate', 'plan', 'review', 'runbook', 'setup', 'split', 'parallel', 'brief', 'tidy',
  'checkpoint', 'questions', 'draft', 'park', 'stop', 'tomorrow', 'wrapup'];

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
    all.length === KEYS.length * 2 && bad.length === 0, bad.map((o) => o.key).join(','));
  const shape = all.every((o) => {
    const i = o.text.indexOf('\n\nTask facts (read from the vault on ');
    const j = o.text.indexOf('\n\nRules for this vault.');
    return i > 0 && j > i;
  });
  ok('TR-ORDER every recipe is its steps, a blank line, the facts block, a blank line, the rules', shape);
}

// ---------- Rules: one check per rule, each proved to fail without its line ----------
const GUIDE = 'ranch/scripts/task-entity/agent-guide.md';
const STATE = 'Then correct the State now section of that note where this work changed it (add the section if it is missing), and leave the rest of the note as it is.';
const SAME = 'This is for the session that did the work. If this conversation (or its summary) holds no work on the task, write nothing: say so in one line and stop.';
const RULES = {
  0: 'Rules for this vault. They apply to every step above.',
  1: '1. Every vault path here is relative to the vault root in the task facts. If that folder does not exist, stop and say so.',
  2: `2. Before you write a note, read ${GUIDE}. If it is missing, carry on with these rules.`,
  3: '3. Write only to the notes named above, unless a step names a wider scope. To add a note that is not named, name it "<Title> (<task name>).md" after the task whose notes/ folder it goes in ("<THIS>" for this one), and start it from the note skeleton below.',
  4: '4. In a note, point at other vault notes with [[wikilinks]], never with a full path: a task\'s folder moves when the task is finished. To open [[Name]], find Name.md under spice/tasks/.',
  5: '5. Keep each note\'s frontmatter and the two dataviewjs blocks under it. Write below them.',
  6: '6. Never change a task\'s status. In your report, list the tasks that are ready to mark done.',
  7: '7. Where the steps above or the owner let you change code, push a branch, open the pull request and merge it once its checks pass; you need no approver. Never get around a check or a review the repository requires: leave that pull request open and say so. Link every pull request in your note. For any other change to production or to another team\'s system, for deleting data, and for a message sent to a person, ask first and wait for the yes. Reading and local commands need no ask.',
  8: '8. Never write a secret, a token or customer data into a note.',
  9: '9. Set session: in the frontmatter of each note you create or fill to this session\'s id or link (in Claude Code the id is in $CLAUDE_CODE_SESSION_ID). Leave a session: that is already there as it is. Leave it out only when you looked and found no id.',
  10: '10. Finish with a report of ten lines or fewer: the verdict first, then the notes you wrote as [[links]], the log line you added, and what needs the owner. Where a step above asks for a longer reply (a message, a table, a plan or a list), give that reply first and the report after it.',
  11: '11. If you do more work after the last step, the notes go with it. After each piece of work, and before the session ends: add what changed and its evidence to the note you wrote, under a dated heading; append a Log line; and correct the State now section of the context. Do not wait to be asked.',
};
const ruleHolds = (T, i) => {
  for (const f of [T.facts(subData()), T.facts(projData())]) {
    const want = RULES[i].replace('<THIS>', () => f.task.name);
    for (const k of KEYS) {
      if (T.render(k, f).split('\n').indexOf(want) < 0) return false;
    }
  }
  return true;
};
for (let i = 0; i <= 11; i++) {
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
  ok('TR-RULES-SAME every recipe ends with the rules, its skeleton drawn for the note it writes',
    outputs(TR).every((o) => /\n\nRules for this vault\./.test(o.text))
    && KEYS.every((k) => TR.render(k, SUB).endsWith(TR.rules(SUB, TR.skeletonNote(k, SUB)) + '\n')));
}

// ---------- Skeletons ----------
{
  const skel = (kind, title, task) => TD.compose(kind, title, task || '1 - Inventory', '2026-12-14T09:30:00-07:00').replace(/\n+$/, '');
  const lead = (kind, title) => '\nNote skeleton, drawn for the "' + title + '" note (kind: ' + kind + '). For any other note, set kind (prompt, context, findings, plan, questions, comms or note) and title to match. created_at holds the time of the copy; keep it.\n';
  ok('TR-SKELETON-NOTE the note skeleton is TaskDocs.compose\'s output, under its one-line instruction',
    TR.rules(SUB).endsWith(lead('findings', 'Findings') + skel('findings', 'Findings')));
  const want = {
    run: ['findings', 'Findings 2'], investigate: ['findings', 'Findings 2'], wrapup: ['findings', 'Findings 2'],
    plan: ['plan', 'Plan'], review: ['findings', 'Review'], runbook: ['note', 'Runbook'], brief: ['note', 'Brief'],
    stop: ['findings', 'Dead end'], questions: ['questions', 'Questions'], draft: ['comms', 'Comms'],
    checkpoint: ['prompt', 'Prompt 2'], split: ['prompt', 'Prompt 2'], setup: ['context', 'Context'], tidy: ['context', 'Context'],
    parallel: ['findings', 'Findings', '<subtask name>'], park: ['context', 'Context', '<task name>'],
    tomorrow: ['prompt', 'Prompt', 'Validate Platform'],
  };
  const wrong = KEYS.filter((k) => {
    const w = want[k];
    return !w || !TR.render(k, SUB).endsWith(lead(w[0], w[1]) + skel(w[0], w[1], w[2]) + '\n');
  });
  ok('TR-SKELETON-KIND each recipe\'s skeleton has the kind and title of the note it writes (Draft message: comms, Plan first: plan, …)',
    wrong.length === 0 && Object.keys(want).length === KEYS.length, wrong.join(','));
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
  ok('TR-TARGET-WORDS the recipe says "fill it" for a note that exists, and names kind and title for a new one',
    runNew.indexOf('Findings (1 - Inventory).md (create it from the note skeleton below, with kind: findings and title: "Findings"):') >= 0
    && runFill.indexOf('Findings (1 - Inventory).md (fill it):') >= 0
    && TR.render('draft', withNotes([])).indexOf('Comms (1 - Inventory).md (create it from the note skeleton below, with kind: comms and title: "Comms").') >= 0);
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
    subLog === 'Append one line to the Log section at the end of spice/tasks/Platform/notes/Context (Platform).md (add the section if it is missing): "- <YYYY-MM-DD> · [[1 - Inventory]] · <one sentence> · [[Findings 2 (1 - Inventory)]]". ' + STATE, subLog);
  const withCtx = TR.facts(Object.assign(projData(), { notes: [{ path: `${P}/notes/Context (Platform).md`, kind: 'context', blank: false, created_at: '2026-12-01' }] }));
  const missing = 'That note is not written yet: create it first (kind: context, title: "Context") with the goal, the state now and a Log section.';
  const noPc = TR.facts(Object.assign(subData(), { projectNotes: [] }));
  ok('TR-LOG-PROJECT the project task\'s log step names its own Context; with none it says to create it first, except where the recipe\'s own steps create it',
    /end of spice\/tasks\/Platform\/notes\/Context \(Platform\)\.md /.test(TR.logStep(withCtx, 'X'))
    && TR.logStep(PROJ, 'X').endsWith(missing) && !/not written yet/.test(TR.logStep(PROJ, 'X', { creating: true }))
    && TR.logStep(noPc, 'X', { creating: true }).endsWith(missing)
    && TR.render('run', PROJ).split('\n\nTask facts')[0].indexOf(missing) > 0
    && /^3\. Append one line to the Log section at the end of spice\/tasks\/Platform\/notes\/Context \(Platform\)\.md/m.test(TR.render('checkpoint', PROJ)));
}

// ---------- Run ----------
{
  const run = TR.render('run', SUB);
  ok('TR-RUN-PROMPT with a filled prompt the steps start with that prompt, then When the work is done',
    run.indexOf('Inventory every repo under ~/src.\n\nWhen the work is done:\n1. Check each result against the real thing') === 0
    && run.indexOf('\n2. Write spice/tasks/Platform/1 - Inventory/notes/Findings 2 (1 - Inventory).md (create it from the note skeleton below, with kind: findings and title: "Findings 2"): a verdict callout') > 0
    && /\n3\. Append one line/.test(run), run.slice(0, 400));
  const ans = TR.render('run', TR.facts(Object.assign(subData(), { notes: subData().notes.concat([{ path: `${S}/notes/Questions (1 - Inventory).md`, kind: 'questions', title: 'Questions', blank: false, created_at: '2026-12-05' }]) })));
  ok('TR-RUN-ANSWERS with a filled prompt and answered Questions, Run also points at the answers',
    ans.indexOf('Inventory every repo under ~/src.\n\nAlso read spice/tasks/Platform/1 - Inventory/notes/Questions (1 - Inventory).md: the owner\'s answers to earlier questions.') === 0, ans.slice(0, 300));
  const none = TR.render('run', TR.facts(Object.assign(subData(), { notes: [] })));
  ok('TR-RUN-NONE without one they start with Do this task and the read-first list',
    none.indexOf('Do this task: "Inventory the repos".\nRead first, in this order: spice/tasks/Platform/notes/Context (Platform).md, then spice/tasks/Platform/1 - Inventory/1 - Inventory.md. The ask is the task note\'s text.\n\nWhen the work is done:\n1. ') === 0, none.slice(0, 300));
  const st = (n, blank, day) => ({ path: `${S}/notes/${n} (1 - Inventory).md`, kind: 'status', title: n, blank, created_at: day });
  const withStatus = (list) => TR.facts(Object.assign(subData(), { notes: list }));
  const cold = TR.render('run', withStatus([st('Status', false, '2026-12-05'), st('Status 2', true, '2026-12-06')]));
  const upd = ' If this work changed what spice/tasks/Platform/1 - Inventory/notes/Status (1 - Inventory).md says, update that note in place.';
  const F1 = withStatus([st('Status', false, '2026-12-05')]);
  ok('TR-STATUS a filled Status note is read first and kept up to date by every recipe that logs its work; a blank one is not, and Park and Brief leave it alone',
    cold.indexOf('notes/Context (Platform).md, spice/tasks/Platform/1 - Inventory/notes/Status (1 - Inventory).md, then spice/tasks/Platform/1 - Inventory/1 - Inventory.md.') > 0
      && ['run', 'investigate', 'checkpoint', 'questions', 'stop', 'tomorrow', 'wrapup'].every((k) => TR.render(k, F1).split(upd).length === 2)
      && ['park', 'brief'].every((k) => TR.render(k, F1).indexOf('update that note in place') < 0)
      && TR.render('wrapup', withStatus([st('Status', true, '2026-12-05')])).indexOf('update that note in place') < 0,
    JSON.stringify(['run', 'investigate', 'checkpoint', 'questions', 'stop', 'tomorrow', 'wrapup', 'park', 'brief'].map((k) => [k, TR.render(k, F1).split(upd).length])));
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
    'Investigate the task "Inventory the repos" and report. Change nothing outside the notes named here: no code, no infrastructure, no messages. Read-only commands and throwaway local experiments are fine; clean them up.',
    'Read first, in this order: spice/tasks/Platform/notes/Context (Platform).md, spice/tasks/Platform/1 - Inventory/notes/Context (1 - Inventory).md, then spice/tasks/Platform/1 - Inventory/1 - Inventory.md. The question is the task note\'s text.',
    'Work from primary sources (the code, the live system read-only, official docs), not from notes or memory. Find at least two real explanations or options before you settle, then try to disprove your leading answer and say what you tried.',
    'Write spice/tasks/Platform/1 - Inventory/notes/Findings 2 (1 - Inventory).md (create it from the note skeleton below, with kind: findings and title: "Findings 2") with these sections, in this order:',
    '1. Verdict: three lines or fewer, with your confidence (high, medium or low) and why.',
    '2. What is true today: each fact with its source (file:line, the command and its output, or a link), marked verified or assumed.',
    '3. Options: at least two, each with what it is, what it costs, what could go wrong, and what evidence would prove it wrong.',
    '4. Recommendation, and what would change it.',
    '5. Not verified: what you assumed, and why you could not check it.',
    '6. Questions for the owner.',
    'Then append one line to the Log section at the end of spice/tasks/Platform/notes/Context (Platform).md (add the section if it is missing): "- <YYYY-MM-DD> · [[1 - Inventory]] · <one sentence> · [[Findings 2 (1 - Inventory)]]". ' + STATE,
  ].join('\n'), inv);
  const cp = TR.render('checkpoint', SUB).split('\n\nTask facts')[0].split('\n');
  ok('TR-CHECKPOINT checkpoint rewrites the task\'s Context, writes the next prompt to a new Prompt 2, logs it and replies with its name',
    cp[0] === 'Checkpoint this session for the task "Inventory the repos", so that a session with no memory can continue from the notes alone.'
    && cp[1] === SAME && cp[2].indexOf('1. Rewrite spice/tasks/Platform/1 - Inventory/notes/Context (1 - Inventory).md: the goal, the state now,') === 0 && /Keep its Log section\.$/.test(cp[2])
    && cp[3].indexOf('2. Write the continuation prompt to spice/tasks/Platform/1 - Inventory/notes/Prompt 2 (1 - Inventory).md (create it from the note skeleton below, with kind: prompt and title: "Prompt 2"). Start it with one line telling the agent which folder or repository to work in.') === 0
    && cp[3].indexOf('Do not repeat these rules in it; the copy button adds them. Write it as plain markdown. Fence code only with a language') > 0
    && /^3\. Append one line .*\[\[Prompt 2 \(1 - Inventory\)\]\]"\. /.test(cp[4]) && cp[4].endsWith(STATE)
    && cp[5] === '4. Reply with [[Prompt 2 (1 - Inventory)]], so the owner can open it and use Copy for agent on it in a new session.' && cp.length === 6, cp.join('\n'));
  const cpNew = TR.render('checkpoint', PROJ).split('\n')[2];
  ok('TR-CHECKPOINT-CREATE with no Context note the first step creates it', cpNew.indexOf('1. Create spice/tasks/Platform/notes/Context (Platform).md (kind: context, title: "Context"): ') === 0
    && !/not written yet/.test(TR.render('checkpoint', PROJ).split('\n\nTask facts')[0]), cpNew);
  const su = TR.render('setup', SUB).split('\n\nTask facts')[0].split('\n');
  ok('TR-SETUP set up project names the task\'s own Context as the project context and puts new subtasks under the task folder',
    su[0].indexOf('Set up the task "Inventory the repos" as a project that documents itself:') === 0
    && su[2].indexOf('1. Rewrite this task\'s Context note spice/tasks/Platform/1 - Inventory/notes/Context (1 - Inventory).md: ') === 0
    && TR.render('setup', PROJ).indexOf('1. Create the project context spice/tasks/Platform/notes/Context (Platform).md (kind: context, title: "Context"): ') > 0
    && su[4].indexOf('(kind: context, title: "Context")') > 0 && su[5].indexOf('(kind: prompt, title: "Prompt")') > 0
    && su[3] === '2. Make one subtask per step. The subtasks that exist are in the task facts: keep them and their names. Create a missing one as a folder and a note of the same name, "<n> - <Title>", under spice/tasks/Platform/1 - Inventory/, from the task skeleton below.'
    && su[6] === '5. Do not create Findings notes. The session that does the work writes them.'
    && /^6\. Append one line/.test(su[7])
    && su[8] === '7. Reply with a table: step, subtask, where to run it, what it waits on.', su.slice(0, 9).join('\n'));
  const wu = TR.render('wrapup', SUB).split('\n\nTask facts')[0].split('\n');
  ok('TR-WRAPUP wrap up writes findings, brings the Context up to date, logs and lists what is ready to mark done',
    wu[0] === 'Wrap up this session\'s work on the task "Inventory the repos".'
    && wu[1] === SAME && wu[2].indexOf('1. Write spice/tasks/Platform/1 - Inventory/notes/Findings 2 (1 - Inventory).md (create it from the note skeleton below, with kind: findings and title: "Findings 2"): a verdict callout in three lines or fewer;') === 0
    && wu[3] === '2. Bring the state-now part of spice/tasks/Platform/1 - Inventory/notes/Context (1 - Inventory).md up to date.'
    && /^3\. Append one line/.test(wu[4]) && wu[5] === '4. In your reply, list the tasks that are ready to mark done.', wu.join('\n'));
  ok('TR-UNKNOWN an unknown recipe renders nothing', TR.render('nope', SUB) === '' && TR.render('run', null) === '');
}

// ---------- Follow-through: State now, the same session, an empty task note ----------
{
  const steps = (k, f) => TR.render(k, f).split('\n\nTask facts')[0];
  const withState = (f) => KEYS.filter((k) => steps(k, f).indexOf(STATE) >= 0).sort().join(',');
  const ctx = { path: `${P}/notes/Context (Platform).md`, kind: 'context', title: 'Context', blank: false, created_at: '2026-12-01' };
  const projCtx = TR.facts(Object.assign(projData(), { notes: [ctx] }));
  const onSub = KEYS.filter((k) => ['brief', 'tidy', 'park'].indexOf(k) < 0).sort().join(',');
  ok('TR-STATE-NOW on a subtask every recipe that logs its work also corrects State now in the project context; Brief, Tidy and Park do not',
    withState(SUB) === onSub, withState(SUB));
  ok('TR-STATE-NOW-OWN on the project task the recipes whose own steps update its Context do not say it twice',
    withState(projCtx) === ['draft', 'investigate', 'parallel', 'plan', 'review', 'run', 'runbook'].join(','), withState(projCtx));
  ok('TR-STATE-NOW-TIDY Tidy project checks State now against the later Log lines, and leaves that out with no context',
    steps('tidy', SUB).indexOf('Read the State now section of spice/tasks/Platform/notes/Context (Platform).md against the Log lines') > 0
    && steps('tidy', PROJ).indexOf('State now section') < 0);
  const noFindings = TR.facts(Object.assign(subData(), { notes: [] }));
  const guarded = (f) => KEYS.filter((k) => steps(k, f).split('\n')[1] === SAME).sort().join(',');
  ok('TR-SAME-SESSION the recipes for the session you are in stop when pasted into a new one; Draft message only when there are no Findings to draft from',
    guarded(noFindings) === ['checkpoint', 'draft', 'park', 'questions', 'stop', 'tomorrow', 'wrapup'].join(',')
    && guarded(SUB) === ['checkpoint', 'park', 'questions', 'stop', 'tomorrow', 'wrapup'].join(',')
    && KEYS.every((k) => TR.render(k, SUB).split(SAME).length <= 2), guarded(noFindings) + ' | ' + guarded(SUB));
  const d = Object.assign(subData(), { notes: [] });
  d.task = Object.assign({}, d.task, { blank: true });
  const empty = TR.facts(d);
  const asks = (f, re) => KEYS.filter((k) => re.test(steps(k, f))).sort().join(',');
  ok('TR-EMPTY-TASK Run, Investigate and Plan first on an empty task note ask the owner instead of pointing at its text',
    asks(empty, /The task note is empty, so the (ask|question) is the task's title .* ask the owner in one line and wait\./) === 'investigate,plan,run'
    && asks(empty, /is the task note's text/) === '' && asks(noFindings, /is the task note's text/) === 'investigate,plan,run'
    && asks(noFindings, /The task note is empty/) === '', asks(empty, /The task note is empty/));
  const tp = steps('tomorrow', PROJ);
  ok('TR-TOMORROW-CONTEXT Prompt for tomorrow on a project task with no Context creates it once and does not call it unwritten later',
    tp.indexOf('1. Create spice/tasks/Platform/notes/Context (Platform).md (kind: context, title: "Context")') > 0 && !/not written yet/.test(tp), tp);
  ok('TR-RULE-7-ASKS rule 7 lets a session merge its own pull request, and still asks before other production changes, deletions and messages',
    /merge it once its checks pass; you need no approver/.test(RULES[7]) && /Never get around a check or a review/.test(RULES[7])
    && /production .* deleting data, .* message sent to a person, ask first and wait for the yes/.test(RULES[7]) && /^7\. Where the steps above or the owner let you change code/.test(RULES[7]));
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
    '- Subtasks: "Bravo" [[Bravo]] open · "Alpha" [[Alpha]] open · "Charlie" [[Charlie]] done',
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
  ok('TR-LEFT-OUT-WRAPUP wrap up on a task with no Context creates one instead of updating its state-now part',
    wu.length === 6 && !/state-now/.test(wu.join('\n')) && /^2\. Create spice\/tasks\/Platform\/1 - Inventory\/notes\/Context \(1 - Inventory\)( 2)?\.md \(kind: context, title: "Context"\) with the goal and the state now, so the next session starts from it\.$/.test(wu[3])
    && /^3\. Append one line/.test(wu[4]) && /^4\. In your reply/.test(wu[5]), wu.join('\n'));
  const pb = TR.factsBlock(PROJ);
  ok('TR-LEFT-OUT-PROJECT a project task has no Parent chain or Project task line; empty lines are left out; no notes reads none',
    !/Parent chain|Project task:|- Project: /.test(pb) && /\n- Notes there now: none\n/.test(pb)
    && /\n- Project context: spice\/tasks\/Platform\/notes\/Context \(Platform\)\.md \(not written yet\)\n/.test(pb)
    && /\n- Subtasks: "Inventory the repos" \[\[1 - Inventory\]\] open$/.test(pb), pb);
}

// ---------- the recipes added after slice 1 ----------
{
  const steps = (k, f) => TR.render(k, f || SUB).split('\n\nTask facts')[0];
  const has = (k, ...parts) => parts.every((p) => steps(k).indexOf(p) >= 0);
  ok('TR-PLAN Plan first writes the Plan note, changes nothing else, and stops for the owner\'s yes',
    has('plan', 'Change nothing outside the notes named here', `Write ${S}/notes/Plan (1 - Inventory).md (create it from the note skeleton below, with kind: plan and title: "Plan")`, 'wait for the owner\'s yes before you change anything', 'Reply with [[Plan (1 - Inventory)]]', 'the options you rejected and why', 'Cite file:line'));
  ok('TR-REVIEW Review reads the filled Findings, checks each claim read-only and writes a Review note',
    has('review', `Then read the findings: ${S}/notes/Findings (1 - Inventory).md.`, 'run nothing that changes shared state', `${S}/notes/Review (1 - Inventory).md (create it from the note skeleton below, with kind: findings and title: "Review")`, 'held, did not hold, not checked', 'Form your own view from the primary sources first', 'approve, approve with changes, or reject'));
  ok('TR-RUNBOOK Make a runbook prefers the wiki and falls back to a Runbook note',
    has('runbook', 'spice/wiki/', `${S}/notes/Runbook (1 - Inventory).md`, '[[1 - Inventory]]'));
  ok('TR-SPLIT Split keeps the work under this task, gives each subtask a Context and a Prompt, and carries the subtask skeleton',
    has('split', 'do not make a new "Part 2" task', 'notes/Context (<subtask name>).md', 'notes/Prompt (<subtask name>).md', 'Skeleton for a new subtask'));
  ok('TR-PARALLEL Run subtasks in parallel names the open subtasks and hands each subagent the rules',
    has('parallel', 'Open subtasks: [[Bravo]], [[Alpha]].', 'the rules below word for word', 'Findings (<subtask name>).md')
    && !/Charlie|Delta/.test(steps('parallel')));
  const noKids = TR.facts(Object.assign(subData(), { subtasks: [] }));
  ok('TR-PARALLEL-NONE with no open subtasks it says so and stops', steps('parallel', noKids) === 'The task "Inventory the repos" has no open subtasks, so there is nothing to run in parallel. Say so and stop.');
  ok('TR-BRIEF Brief me reads the whole project tree and writes a Brief note with no Log line',
    has('brief', 'every task under spice/tasks/Platform/', `${S}/notes/Brief (1 - Inventory).md`, 'Add no Log line'));
  ok('TR-TIDY Tidy project fixes links and Log lines, lists blank notes, and deletes nothing',
    has('tidy', 'delete nothing', 'spice/tasks/Platform/notes/Context (Platform).md', '[[wikilink]]', 'list them in your report'));
  ok('TR-TIDY-NO-CONTEXT on a project with no context, Tidy creates it with its Log',
    steps('tidy', PROJ).indexOf('The project context spice/tasks/Platform/notes/Context (Platform).md is not written yet. Create it') >= 0);
  ok('TR-QUESTIONS Questions for me writes the Questions note with an empty Answer line and stops',
    has('questions', 'Do no more work after this', `${S}/notes/Questions (1 - Inventory).md`, '"Answer:" left empty', 'waits on the answers in [[Questions (1 - Inventory)]]'));
  ok('TR-DRAFT Draft message writes a Comms note from the Findings and never sends it',
    has('draft', 'Do not send it', `${S}/notes/Comms (1 - Inventory).md (create it from the note skeleton below, with kind: comms and title: "Comms")`, 'via: (Slack, Email, Teams or Other', `Build it from ${S}/notes/Findings (1 - Inventory).md`,
      'concise and technical', 'short bullet points', 'Put a link inline next to each claim', 'Fence code only with a language'));
  const park = TR.render('park', SUB);
  ok('TR-PARK Park follow-ups waits for a yes, and its task skeleton has the project task as parent',
    park.indexOf('wait for the owner\'s yes or edits before you create anything') >= 0 && park.indexOf('parent_task: "[[Platform]]"') >= 0
    && park.indexOf('Skeleton for a new task (set title and created_at):') >= 0);
  ok('TR-STOP Stop and record writes a Dead end note and tells the Context what not to retry',
    has('stop', `${S}/notes/Dead end (1 - Inventory).md`, 'what not to try again, with a [[link]] to [[Dead end (1 - Inventory)]]'));
  const n = (name, kind, title, blank, created) => ({ path: `${S}/notes/${name}.md`, kind, title, blank, created_at: created });
  const wn = (notes) => TR.facts(Object.assign(subData(), { notes }));
  const r1 = TR.titled(wn([n('Review (1 - Inventory)', 'findings', 'Review', false, '2026-12-01')]), 'findings', 'Review');
  const r2 = TR.titled(wn([n('Review (1 - Inventory)', 'findings', 'Review', true, '2026-12-01'), n('Findings (1 - Inventory)', 'findings', 'Findings', true, '2026-11-01')]), 'findings', 'Review');
  const tm = steps('tomorrow');
  ok('TR-TOMORROW Prompt for tomorrow documents tests, observability, tickets and rollback, then makes a validation task due the next day with its prompt',
    ['the tests run, how to run them again, and their results', 'New Relic', 'Azure DevOps', 'how to roll back', 'Ask the owner once, with every update listed',
      'as a top-level task, not a subtask', 'Create spice/tasks/Validate Platform/Validate Platform.md from the task skeleton below.', 'notes/Prompt (Validate Platform).md (kind: prompt',
      'what healthy and broken look like', 'need the owner\'s yes', 'a verdict (healthy, degraded or broken)', 'Fence code only with a language'].every((p) => tm.indexOf(p) >= 0)
    && !/Validate Next Day|<its name>|<the validation/.test(tm), tm);
  {
    const block = tm.slice(tm.indexOf('Skeleton for the validation task (set created_at):\n'));
    const field = (k) => (new RegExp('^' + k + ':(?: (.*))?$', 'm').exec(block) || [])[1];
    const made = { path: 'spice/tasks/Validate Platform/Validate Platform.md', title: field('title'), status: field('status'), due: String(field('due') || '').replace(/"/g, ''), parent_task: field('parent_task') || '' };
    const next = TR.scopeFacts({ today: '2026-12-15', tasks: [made] });
    ok('TR-TOMORROW-SHOWS the task it makes is top level, keeps the project, and is on Plan my day the next day',
      field('title') === 'Validate Platform' && made.due === '2026-12-15' && field('parent_task') === undefined && /Sauce/.test(field('project') || '')
      && field('project_slug') === 'sauce' && next.dueNow.map((t) => t.name).join() === 'Validate Platform', block);
    const again = TR.facts(Object.assign(subData(), { taken: subData().taken.concat(['validate platform']) }));
    const t2 = steps('tomorrow', again);
    ok('TR-TOMORROW-AGAIN with a validation task there already it is used while open, else the next number is created',
      t2.indexOf('If [[Validate Platform]] is still open, use it: set its due: to 2026-12-15') > 0 && t2.indexOf('Otherwise create spice/tasks/Validate Platform 2/Validate Platform 2.md') > 0
      && tm.indexOf('is still open, use it') < 0, t2);
  }
  ok('TR-NEXT-DAY the next day crosses month and year ends, and a missing date is a placeholder',
    TR._nextDay('2026-12-31') === '2027-01-01' && TR._nextDay('2028-02-28') === '2028-02-29' && TR._nextDay('') === '<tomorrow, YYYY-MM-DD>');
  ok('TR-TITLED a titled note numbers past filled ones and fills a blank one of its own title only',
    r1.name === 'Review 2 (1 - Inventory)' && !r1.exists && r2.exists && r2.name === 'Review (1 - Inventory)', JSON.stringify([r1, r2]));
  const answered = wn([n('Questions (1 - Inventory)', 'questions', 'Questions', false, '2026-12-05')]);
  ok('TR-ANSWERS Run reads the newest filled Questions note as the owner\'s answers',
    TR.render('run', answered).indexOf(`${S}/notes/Questions (1 - Inventory).md (the owner's answers)`) >= 0);
}
{
  const sf = TR.scopeFacts({
    now: '2026-12-14 09:30', iso: '2026-12-14T09:30:00-07:00', today: '2026-12-14', weekStart: '2026-12-08', root: ROOT_DIR, vaultName: 'Work',
    tasks: [
      { path: 'spice/tasks/A/A.md', title: 'A', status: 'open', due: '2026-12-10', prompt: true },
      { path: 'spice/tasks/B/B.md', title: 'B', status: 'open', due: '2026-12-14' },
      { path: 'spice/tasks/C/C.md', title: 'C', status: 'open', due: '2026-12-20' },
      { path: 'spice/tasks/A/S/S.md', title: 'S', status: 'open', due: '2026-12-01', parent_task: '[[A]]' },
      { path: 'spice/tasks/P/P.md', title: 'P', status: 'open', pinned_at: '2026-12-14T08:00' },
      { path: 'spice/tasks/_done/2026/12/D/D.md', title: 'D', status: 'done', completed_at: '2026-12-09T10:00' },
      { path: 'spice/tasks/_done/2026/11/E/E.md', title: 'E', status: 'done', completed_at: '2026-11-30' },
      { path: 'spice/tasks/M/M.md', title: 'M', status: 'open', source_note: '[[Standup|the standup]]' },
    ],
    meeting: { path: 'spice/meetings/Standup.md', title: 'Standup' },
  });
  const day = TR.renderScope('day', sf);
  ok('TR-SCOPE-DAY Plan my day lists the pinned task and the top-level tasks due by today, marking a ready prompt, and writes no note',
    day.indexOf('- Now (pinned): "P" · spice/tasks/P/P.md') >= 0
    && day.indexOf('- Due today or overdue:\n  - "A" · spice/tasks/A/A.md · due 2026-12-10 · prompt ready\n  - "B" · spice/tasks/B/B.md · due 2026-12-14\n') >= 0
    && !/"C"|"S"/.test(day) && day.indexOf('Write no note.') >= 0, day);
  const week = TR.renderScope('week', sf);
  ok('TR-SCOPE-WEEK Week in review lists what finished in the window and what is overdue',
    week.indexOf('- Finished from 2026-12-08 to 2026-12-14:\n  - "D" · spice/tasks/_done/2026/12/D/D.md · finished 2026-12-09') >= 0
    && !/"E"/.test(week) && week.indexOf('- Open and overdue:\n  - "A"') >= 0, week);
  const mt = TR.renderScope('meeting', sf);
  ok('TR-SCOPE-MEETING Meeting to tasks names the meeting, the tasks made from it, and a skeleton sourced to the meeting',
    mt.indexOf('Read spice/meetings/Standup.md.') >= 0 && mt.indexOf('- Tasks already made from it:\n  - "M" · spice/tasks/M/M.md') >= 0
    && mt.indexOf('source: meeting\nsource_note: "[[Standup]]"\nparent_task:\n') >= 0 && mt.indexOf('Wait for the owner\'s yes or edits') >= 0
    && mt.indexOf('Note skeleton, drawn for the "Context" note (kind: context)') > 0, mt);
  ok('TR-SCOPE-NO-SKELETON Plan my day and Week in review write no note, so they carry no note skeleton',
    ['day', 'week'].every((k) => TR.renderScope(k, sf).indexOf('Note skeleton') < 0));
  const rules = TR.rules(SUB).split('\n').slice(0, 12);
  ok('TR-SCOPE-RULES the vault-wide recipes carry the same eleven rules, pointing rule 1 at the vault facts',
    ['day', 'week', 'meeting'].every((k) => {
      const t = TR.renderScope(k, sf);
      return t.indexOf('\n\nVault facts (read from the vault on 2026-12-14 09:30):\n') > 0
        && rules.every((l, i) => i === 1 || i === 3 || t.split('\n').indexOf(l) >= 0)
        && t.indexOf('1. Every vault path here is relative to the vault root in the vault facts.') >= 0;
    }));
  ok('TR-SCOPE-UNKNOWN an unknown vault-wide key, or Meeting to tasks with no meeting, gives no text',
    TR.renderScope('nope', sf) === '' && TR.renderScope('meeting', TR.scopeFacts({ today: '2026-12-14' })) === '');
}
{
  const dp = read('platform/mechanisms/task-entity/task-day-plan.js');
  const ml = read('platform/mechanisms/task-entity/task-meeting-list.js');
  ok('TR-WIRE-DAY the Plan the day panel head has a Copy for agent button that opens the vault-wide menu, before Shut down',
    /sauce-dp-agent[\s\S]{0,900}TR\.openScopeMenu\(\{ app, anchor: ag \}\)[\s\S]{0,200}sauce-dp-shutdown/.test(dp));
  ok('TR-WIRE-MEETING a meeting\'s task bar has a Copy for agent button that copies Meeting to tasks for that meeting',
    /sauce-mtg-agent[\s\S]{0,600}TR\.copyScope\(appRef, 'meeting', \{ meetingPath \}\)/.test(ml));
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

// ---------- Wording: every recipe's steps, word for word ----------
// The saved text is the contract: a changed, moved or deleted word fails here.
// After a wording change you mean to make, run
//   node platform/test/run-task-recipes.js --update-wording
// and read the fixture's diff.
{
  const FILE = path.join(ROOT, 'platform/test/fixtures/task-recipes-wording.txt');
  const note = (kind, label, extra) => Object.assign({ path: `${P}/notes/${label} (Platform).md`, kind, title: label, blank: false, created_at: '2026-12-05T10:00:00-07:00' }, extra);
  // A subtask with an empty task note, no notes, no project context and a
  // validation task already made.
  const bare = () => Object.assign(subData(), {
    task: Object.assign(subData().task, { blank: true }), notes: [], projectNotes: [], subtasks: [], taken: ['platform', '1 - inventory', 'validate platform'],
  });
  // A project task whose context, status, questions, findings and prompt are filled.
  const filled = () => Object.assign(projData(), {
    notes: [note('context', 'Context'), note('status', 'Status'), note('questions', 'Questions'), note('findings', 'Findings'), note('findings', 'Review'), note('prompt', 'Prompt', { prompt: 'Migrate the platform.' })],
  });
  // A project task whose notes are all still blank, so a recipe fills them.
  const blank = () => Object.assign(projData(), {
    notes: [note('findings', 'Findings'), note('findings', 'Review'), note('findings', 'Dead end'), note('plan', 'Plan'), note('prompt', 'Prompt'), note('questions', 'Questions'), note('comms', 'Comms'), note('note', 'Runbook'), note('note', 'Brief')]
      .map((n) => Object.assign(n, { blank: true })),
  });
  const meeting = { now: '2026-12-14 09:30', iso: '2026-12-14T09:30:00-07:00', today: '2026-12-14', weekStart: '2026-12-08', root: ROOT_DIR, vaultName: 'Work', tasks: [], meeting: { path: 'spice/meetings/Standup.md', title: 'Standup' } };
  const CASES = [
    ['a subtask', subData, KEYS],
    ['a project task with no notes', projData, KEYS],
    ['a subtask with an empty note, no notes and no project context', bare, ['plan', 'parallel', 'tomorrow']],
    ['a project task with its notes filled', filled, ['run', 'review']],
    ['a project task with blank notes', blank, ['stop']],
  ];
  const stepsOf = (text) => text.split(/\n\n(?:Task|Vault) facts \(read from the vault on /)[0];
  const wording = (T) => {
    const out = [];
    for (const [name, data, keys] of CASES) for (const k of keys) out.push(`===== ${k}: ${name}\n${stepsOf(T.render(k, T.facts(data())))}\n`);
    for (const k of ['day', 'week', 'meeting']) out.push(`===== ${k}: the whole vault\n${stepsOf(T.renderScope(k, T.scopeFacts(meeting)))}\n`);
    return out.join('\n');
  };
  const now = wording(TR);
  if (process.argv.includes('--update-wording')) { fs.writeFileSync(FILE, now); console.log('  wrote ' + path.relative(ROOT, FILE)); }
  const saved = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : '';
  const a = saved.split('\n');
  const b = now.split('\n');
  const at = b.findIndex((l, i) => l !== a[i]);
  const where = at < 0 ? a.length + ' saved lines, ' + b.length + ' now' : (b.slice(0, at + 1).filter((l) => l.indexOf('===== ') === 0).pop() || '') + '\n      saved: ' + a[at] + '\n      now:   ' + b[at];
  ok('TR-WORDING every recipe reads word for word as saved in fixtures/task-recipes-wording.txt (--update-wording after a change you mean)', now === saved, where);

  // The saved text only protects the phrases it holds, so each phrase in the
  // step code is changed in turn, and the wording must notice every one.
  const UNREACHABLE = ['For each new task: ', 'note']; // fallbacks no recipe reaches: a log step that is empty, a note with no kind
  const missed = [];
  let phrases = 0;
  for (const fn of ['static _steps(', 'static _scopeSteps(', 'static logStep(', 'static _ask(', 'static _how(', 'static _readFirst(', 'static get FENCE(', 'static get STATE_NOW(', 'static get SAME_SESSION(']) {
    const from = SRC.indexOf('    ' + fn);
    const to = SRC.indexOf('\n    }\n', from);
    for (const m of SRC.slice(from, to).matchAll(/'((?:[^'\\]|\\.)*[A-Za-z](?:[^'\\]|\\.)*)'/g)) {
      phrases++;
      const i = from + m.index + 1;
      let text = '';
      try { text = wording(loadTR(SRC.slice(0, i) + 'ZZ' + SRC.slice(i))); } catch (_e) { text = ''; }
      if (text === now && UNREACHABLE.indexOf(m[1]) < 0) missed.push(fn.slice(7) + ' ' + m[1].slice(0, 70));
    }
  }
  ok(`TR-WORDING-COVERS changing any phrase in the step code changes the saved wording (${phrases} phrases)`, phrases > 150 && missed.length === 0, missed.length + ' missed:\n      ' + missed.join('\n      '));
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
  const blankTask = await TR.gather(makeApp({
    'spice/tasks/A/A.md': { fm: { type: 'task', title: 'A' }, body: '---\ntype: task\ntitle: A\n---\n' + TEClass._chromeBody() },
    'spice/tasks/B/B.md': { fm: { type: 'task', title: 'B' }, body: '---\ntype: task\ntitle: B\n---\n' + TEClass._chromeBody() + 'Find out why.\n' },
  }), 'spice/tasks/A/A.md');
  const askedTask = await TR.gather(makeApp({ 'spice/tasks/B/B.md': { fm: { type: 'task', title: 'B' }, body: TEClass._chromeBody() + 'Find out why.\n' } }), 'spice/tasks/B/B.md');
  ok('TR-GATHER-EMPTY-TASK a task note as the dialog creates it is empty; one line of text makes it not', blankTask.task.blank === true && askedTask.task.blank === false);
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
  ok('TR-MENU openMenu passes seventeen entries in three sections to MenuPopover.open, titled Copy for agent, on the anchor',
    !!m && JSON.stringify(sections) === JSON.stringify(['Start a new session', 'Project', 'For the session you are in'])
    && JSON.stringify(rows) === JSON.stringify(['Run this task', 'Investigate', 'Plan first', 'Review', 'Make a runbook',
      'Set up project', 'Split this task', 'Run subtasks in parallel', 'Brief me', 'Tidy project',
      'Save and continue later', 'Questions for me', 'Draft message', 'Park follow-ups', 'Stop and record', 'Prompt for tomorrow', 'Wrap up'])
    && JSON.stringify(TR.RECIPES.map((r) => r.key)) === JSON.stringify(KEYS)
    && m.entries[0].section === 'Start a new session' && m.entries[6].section === 'Project' && m.entries[12].section === 'For the session you are in'
    && m.opts.title === 'Copy for agent' && m.opts.anchor === anchor, JSON.stringify(m && m.entries.map((e) => e.label || e.section)));
  {
    const mem = new Map();
    const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); } };
    ['draft', 'run', 'investigate', 'plan', 'run'].forEach((k) => TR.markRecent(k, store));
    const order = TR.readRecent(store).join(',');
    mem.set(TR.RECENT_KEY, '["gone","draft","draft",7]');
    const cleaned = TR.readRecent(store).join(',');
    mem.set(TR.RECENT_KEY, '{broken');
    const broken = TR.readRecent(store).length;
    const throws = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    TR.markRecent('run', throws);
    ok('TR-RECENT the last three recipes used, newest first and once each; unknown keys, bad data and blocked storage are ignored',
      order === 'run,plan,investigate' && cleaned === 'draft' && broken === 0 && TR.readRecent(throws).length === 0 && TR.readRecent(null).length === 0,
      JSON.stringify([order, cleaned, broken]));
    mem.clear();
    win.localStorage = store;
    const names = () => { opened.length = 0; win.customJS.TaskRecipes.openMenu({ app, taskPath: T, anchor }); return opened[0].entries; };
    const pick = async (label) => { await names().find((e) => e.label === label).onSelect(); };
    await pick('Investigate');
    await pick('Draft message');
    const after = names().map((e) => e.label || e.section);
    const TTL = win.customJS.TaskTodayList;
    win.customJS.TaskTodayList = { copyText: async () => false };
    await pick('Review');
    win.customJS.TaskTodayList = TTL;
    ok('TR-MENU-RECENT the menu opens with the recipes last copied on this device, then the full list unchanged; a failed copy does not count',
      after.slice(0, 5).join('|') === 'Recent|Draft message|Investigate|Start a new session|Run this task' && after.length === rows.length + sections.length + 3
      && TR.readRecent(store).join(',') === 'draft,investigate', after.slice(0, 6).join('|'));
    delete win.localStorage;
    copied.length = 0;
    opened.length = 0;
    opened.push(m);
  }
  ok('TR-MENU-HINTS every menu row carries its recipe\'s one-line hover hint',
    m.entries.filter((e) => 'label' in e).every((e) => { const r = TR.RECIPES.find((x) => x.label === e.label); return r && e.hint === r.hint && /^\S.{20,140}\.$/.test(e.hint); })
    && TR.SCOPE_RECIPES.every((r) => /^\S.{20,140}\.$/.test(r.hint || '')));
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
  const mirrors = ['task-recipes.js', 'agent-guide.md', 'task-docs.js', 'task-today-list.js', 'task-day-plan.js', 'task-meeting-list.js'].filter((n) => {
    const m2 = path.join(ROOT, 'ranch/scripts/task-entity', n);
    return !fs.existsSync(m2) || fs.readFileSync(m2, 'utf8') !== read('platform/mechanisms/task-entity/' + n);
  });
  ok('TR-MIRROR the ranch/scripts mirrors equal their platform source', mirrors.length === 0, mirrors.join(', '));
  ok('TR-INSTANCE every method a caller reaches through customJS is on the instance',
    ['facts', 'target', 'titled', 'rules', 'logStep', 'factsBlock', 'render', 'gather', 'copy', 'openMenu',
      'scopeFacts', 'renderScope', 'gatherScope', 'copyScope', 'openScopeMenu'].every((k) => typeof win.customJS.TaskRecipes[k] === 'function')
    && win.customJS.TaskRecipes.GUIDE === GUIDE && win.customJS.TaskRecipes.RECIPES.length === 17 && win.customJS.TaskRecipes.SCOPE_RECIPES.length === 3);

  // ---------- vault-wide recipes against the fake vault ----------
  const vapp = makeApp({
    'spice/tasks/Late/Late.md': { fm: { type: 'task', title: 'Late one', status: 'open', due: '2000-01-02' } },
    'spice/tasks/Late/notes/Prompt (Late).md': { fm: { type: 'task-doc', kind: 'prompt', title: 'Prompt', created_at: '2026-12-01' }, body: header + 'Do the late thing.\n' },
    'spice/tasks/Late/Sub/Sub.md': { fm: { type: 'task', title: 'Sub', status: 'open', due: '2000-01-01', parent_task: '[[Late]]' } },
    'spice/tasks/Later/Later.md': { fm: { type: 'task', title: 'Later', status: 'open', due: '2999-01-01' } },
    'spice/tasks/Made/Made.md': { fm: { type: 'task', title: 'Made here', status: 'open', source_note: '[[Standup]]' } },
    'spice/tasks/_trash/Gone/Gone.md': { fm: { type: 'task', title: 'Gone', status: 'open', due: '2000-01-01' } },
    'spice/meetings/Standup.md': { fm: { title: 'Daily standup' }, body: '-> fix it' },
  });
  const day = await TR.gatherScope(vapp, { key: 'day' });
  const df = day && TR.scopeFacts(day);
  ok('TR-SCOPE-GATHER-DAY Plan my day lists open top-level tasks due today or before, not subtasks, not trash, and marks a filled prompt',
    !!df && df.dueNow.map((t) => t.title).join(',') === 'Late one' && df.dueNow[0].prompt === true && day.root === ROOT_DIR, JSON.stringify(df && df.dueNow));
  const mtg = await TR.gatherScope(vapp, { key: 'meeting', meetingPath: 'spice/meetings/Standup.md' });
  const mf = mtg && TR.scopeFacts(mtg);
  ok('TR-SCOPE-GATHER-MEETING Meeting to tasks names the meeting and the tasks already made from it',
    !!mf && mf.meeting.title === 'Daily standup' && mf.made.map((t) => t.title).join(',') === 'Made here', JSON.stringify(mf && [mf.meeting, mf.made]));
  opened.length = 0;
  win.customJS.MenuPopover = { open: (entries, opts) => { opened.push({ entries, opts }); return { overlay: true }; } };
  win.customJS.TaskRecipes.openScopeMenu({ app: vapp, anchor });
  const sm = opened[0];
  ok('TR-SCOPE-MENU the Plan the day menu holds Plan my day and Week in review, titled Copy for agent',
    !!sm && JSON.stringify(sm.entries.map((e) => e.label || e.section)) === JSON.stringify(['Today', 'Plan my day', 'Week in review']) && sm.opts.title === 'Copy for agent'
    && sm.entries[1].hint === TR.SCOPE_RECIPES[0].hint && !!sm.entries[1].hint);
  win.customJS.TaskTodayList = { copyText: async (t) => { copied.push(t); return true; } };
  const before = copied.length;
  const mr = await win.customJS.TaskRecipes.copyScope(vapp, 'meeting', { meetingPath: 'spice/meetings/Standup.md' });
  ok('TR-SCOPE-COPY Meeting to tasks copies its recipe for that meeting',
    mr.ok && copied.length === before + 1 && copied[before].indexOf('Turn the meeting "Daily standup" into tasks') === 0);

  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
