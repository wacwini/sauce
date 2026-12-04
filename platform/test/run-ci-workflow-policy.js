#!/usr/bin/env node
"use strict";

// CI workflow policy: a wedged self-hosted job cannot hold a pool for the 6h
// default, and no workflow triggers with base-repo privileges on fork-supplied
// input, which on a persistent self-hosted runner in a public repo would bypass
// the fork-PR approval gate. Which runner a job uses is not checked here:
// wac.lab's fleet file lists every job's labels, and wac.lab.actions'
// actionlint helper refuses GitHub-hosted labels. The mutation fixtures at the
// bottom prove each rule still bites.
//
// Regex rather than a YAML parser -- harnesses are zero-dependency. The parser
// assumes the two-space indentation every workflow here uses.

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");
const WORKFLOW_DIR = path.join(ROOT, ".github/workflows");

const MAX_TIMEOUT_MINUTES = 60;

const FORBIDDEN_TRIGGERS = /(^|[\s\[,])(pull_request_target|workflow_run)\s*(:|,|\]|$)/;

let passed = 0;
let failed = 0;

function check(condition, name, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}`);
    return;
  }
  failed += 1;
  console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
}

function workflowFiles() {
  return fs
    .readdirSync(WORKFLOW_DIR)
    .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    .sort();
}

function stripComment(line) {
  return line.replace(/\s+#.*$/, "").replace(/^\s*#.*$/, "");
}

function indentOf(line) {
  return /^( *)/.exec(line)[1].length;
}

function unquote(value) {
  return String(value).trim().replace(/^['"]|['"]$/g, "");
}

function scalarValue(line) {
  const match = /^\s*[A-Za-z0-9_-]+:\s*(.*)$/.exec(stripComment(line));
  return match ? unquote(match[1]) : "";
}

function parseJobs(source) {
  const lines = String(source).split("\n");
  const jobsAt = lines.findIndex((line) => /^jobs:\s*$/.test(stripComment(line)));
  if (jobsAt < 0) return [];
  const jobs = [];
  let current = null;
  for (let i = jobsAt + 1; i < lines.length; i += 1) {
    const line = stripComment(lines[i]);
    if (line.trim() === "") continue;
    if (indentOf(line) === 0) break;
    const header = /^  ([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (header) {
      current = { id: header[1], line: i + 1, start: i, end: lines.length };
      if (jobs.length) jobs[jobs.length - 1].end = i;
      jobs.push(current);
    }
  }
  return jobs.map((job) => describeJob(lines, job));
}

function describeJob(lines, job) {
  const out = { id: job.id, line: job.line, runsOn: false, uses: false, timeout: null };
  for (let i = job.start + 1; i < job.end; i += 1) {
    const line = stripComment(lines[i]);
    if (line.trim() === "" || indentOf(line) !== 4) continue;
    const key = /^\s*([A-Za-z0-9_-]+):/.exec(line);
    if (!key) continue;
    if (key[1] === "runs-on") out.runsOn = true;
    if (key[1] === "uses") out.uses = true;
    if (key[1] === "timeout-minutes") out.timeout = { value: scalarValue(lines[i]), line: i + 1 };
  }
  return out;
}

function auditWorkflow(source) {
  const findings = [];
  const add = (rule, line, detail) => findings.push({ rule, line, detail });

  String(source)
    .split("\n")
    .forEach((line, index) => {
      const code = stripComment(line);
      if (FORBIDDEN_TRIGGERS.test(code)) add("forbidden-trigger", index + 1, code.trim());
    });

  const jobs = parseJobs(source);
  if (jobs.length === 0) add("no-jobs", 0, "no jobs parsed");

  for (const job of jobs) {
    const where = `job ${job.id}`;
    if (job.runsOn === job.uses) {
      add("runs-on-xor-uses", job.line, `${where} must declare exactly one of runs-on / uses`);
      continue;
    }
    if (job.uses) continue;

    if (!job.timeout) {
      add("missing-timeout", job.line, `${where} has no timeout-minutes (the default is 360)`);
    } else {
      const minutes = Number(job.timeout.value);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_TIMEOUT_MINUTES) {
        add("bad-timeout", job.timeout.line, `${where} timeout-minutes ${job.timeout.value} is not an integer in 1..${MAX_TIMEOUT_MINUTES}`);
      }
    }
  }
  return { jobs, findings };
}

console.log("\n--- CI workflow policy: bounded timeouts, no privileged fork triggers ---");

const files = workflowFiles();
check(files.length > 0, "workflow directory is non-empty", WORKFLOW_DIR);

let jobCount = 0;
for (const file of files) {
  const source = fs.readFileSync(path.join(WORKFLOW_DIR, file), "utf8");
  const { jobs, findings } = auditWorkflow(source);
  jobCount += jobs.length;
  check(jobs.length > 0, `${file} declares at least one job`);
  check(
    findings.length === 0,
    `${file}: all ${jobs.length} job(s) have bounded timeouts and no privileged fork trigger`,
    findings.map((f) => `line ${f.line} [${f.rule}] ${f.detail}`).join("; ")
  );
}
check(jobCount >= 7, `parsed every job across the workflows (${jobCount})`);

console.log("\n--- mutation fixtures: each rule still bites ---");

const BASE = `name: fixture
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
jobs:
  build:
    strategy:
      matrix:
        include:
          - platform: linux
            runner: sauce
          - platform: macos
            runner: [self-hosted, macOS, ARM64]
    runs-on: \${{ matrix.runner }}
    timeout-minutes: 30
    steps:
      - run: echo ok
  lint:
    uses: willfell/wac.lab.actions/.github/workflows/actionlint.yml@v1.41.0
    with:
      runner: sauce
  mac:
    runs-on:
      - self-hosted
      - macOS
    timeout-minutes: 10
    steps:
      - run: echo ok
`;

const baseline = auditWorkflow(BASE);
check(
  baseline.findings.length === 0 && baseline.jobs.length === 3,
  "baseline fixture is clean",
  JSON.stringify(baseline.findings)
);

const MUTATIONS = [
  ["job with neither runs-on nor uses", "runs-on-xor-uses", (s) => s.replace("    runs-on:\n      - self-hosted\n      - macOS\n", "")],
  ["missing timeout", "missing-timeout", (s) => s.replace("    timeout-minutes: 10\n", "")],
  ["unbounded timeout", "bad-timeout", (s) => s.replace("timeout-minutes: 10", "timeout-minutes: 360")],
  ["expression timeout", "bad-timeout", (s) => s.replace("timeout-minutes: 10", "timeout-minutes: \${{ inputs.t }}")],
  ["pull_request_target trigger", "forbidden-trigger", (s) => s.replace("  pull_request:\n", "  pull_request_target:\n")],
  ["workflow_run trigger", "forbidden-trigger", (s) => s.replace("  push:\n", "  workflow_run:\n")],
  ["flow-list pull_request_target", "forbidden-trigger", (s) => s.replace("on:\n  push:\n    branches: [main]\n  pull_request:\n    branches: [main]\n", "on: [push, pull_request_target]\n")],
];

if (baseline.findings.length !== 0) {
  check(false, "mutation fixtures require a clean baseline", "repair the policy parser first");
} else {
  for (const [name, rule, mutate] of MUTATIONS) {
    const mutated = mutate(BASE);
    check(mutated !== BASE, `fixture applies: ${name}`);
    const { findings } = auditWorkflow(mutated);
    check(
      findings.some((f) => f.rule === rule),
      `${name} -> ${rule}`,
      findings.length ? findings.map((f) => f.rule).join(", ") : "no findings"
    );
  }
}

console.log(`\n${failed === 0 ? "PASS" : "FAIL"} — ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
