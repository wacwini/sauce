/**
 * run-deploy — the consumer-vault deployer (scripts/autoloop/deploy.js). Zero-dep.
 */
'use strict';
const path = require('path');
const { cmpVersion, deployPlan, verifyDeploy, pollTap, brewFailure, latestTag } =
  require(path.resolve(__dirname, '..', '..', 'scripts', 'autoloop', 'deploy.js'));

let pass = 0, fail = 0; const failures = [];
function ok(label, cond, detail) {
  if (cond) { console.log(`  ok  ${label}`); pass++; }
  else { console.log(`  FAIL  ${label}${detail ? ' — ' + detail : ''}`); failures.push(label); fail++; }
}

// ---- deploy (DP-*) ----
ok('DP-1 cmpVersion orders patch/minor/major + tolerates v-prefix',
  cmpVersion('0.145.1', '0.145.0') === 1 && cmpVersion('0.145.0', '0.146.0') === -1 && cmpVersion('v0.145.1', '0.145.1') === 0);
ok('DP-2 all vaults behind shipped → deploy all three at once',
  (p => p.action === 'deploy' && p.target === '0.146.0' && p.vaults.length === 3
    && p.vaults.includes('ero-sauce') && p.vaults.includes('accuris-sauce') && p.vaults.includes('headspace-sauce'))(
    deployPlan({ shippedVersion: '0.146.0', vaults: [{ name: 'ero-sauce', version: '0.145.1' }, { name: 'accuris-sauce', version: '0.145.1' }, { name: 'headspace-sauce', version: '0.145.1' }] })));
ok('DP-3 only the behind vaults are deployed (mixed current/behind)',
  (p => p.action === 'deploy' && p.target === '0.146.0' && p.vaults.length === 2
    && p.vaults.includes('accuris-sauce') && p.vaults.includes('headspace-sauce') && !p.vaults.includes('ero-sauce'))(
    deployPlan({ shippedVersion: '0.146.0', vaults: [{ name: 'ero-sauce', version: '0.146.0' }, { name: 'accuris-sauce', version: '0.145.1' }, { name: 'headspace-sauce', version: '0.145.1' }] })));
ok('DP-4 all current → no action',
  deployPlan({ shippedVersion: '0.146.0', vaults: [{ name: 'ero-sauce', version: '0.146.0' }, { name: 'accuris-sauce', version: '0.146.0' }, { name: 'headspace-sauce', version: '0.146.0' }] }).action === 'none');
ok('DP-5 a single behind vault is deployed alone',
  (p => p.action === 'deploy' && p.vaults.length === 1 && p.vaults[0] === 'headspace-sauce')(
    deployPlan({ shippedVersion: '0.147.0', vaults: [{ name: 'ero-sauce', version: '0.147.0' }, { name: 'accuris-sauce', version: '0.147.0' }, { name: 'headspace-sauce', version: '0.146.0' }] })));
ok('DP-6 a vault with no installed version reads as behind and is included',
  (p => p.action === 'deploy' && p.vaults.length === 1 && p.vaults[0] === 'accuris-sauce')(
    deployPlan({ shippedVersion: '0.146.0', vaults: [{ name: 'ero-sauce', version: '0.146.0' }, { name: 'accuris-sauce', version: '' }, { name: 'headspace-sauce', version: '0.146.0' }] })));
ok('DP-7 fresh (all empty) → deploy all three to the shipped target',
  (p => p.action === 'deploy' && p.target === '0.146.0' && p.vaults.length === 3)(
    deployPlan({ shippedVersion: '0.146.0', vaults: [{ name: 'ero-sauce', version: '' }, { name: 'accuris-sauce', version: '' }, { name: 'headspace-sauce', version: '' }] })));
ok('DP-8 no shipped version → no action (fail-safe)',
  deployPlan({ shippedVersion: '', vaults: [{ name: 'ero-sauce', version: '0.145.1' }] }).action === 'none');
ok('DP-9 verifyDeploy ok only when installed matches target',
  verifyDeploy({ target: '0.146.0', installed: '0.146.0' }).ok === true && verifyDeploy({ target: '0.146.0', installed: '0.145.1' }).ok === false && verifyDeploy({ target: '0.146.0', installed: '' }).ok === false);
ok('DP-10 cmpVersion is numeric not lexical (0.9.0 < 0.10.0); unequal length compares + treats trailing zero as equal',
  cmpVersion('0.9.0', '0.10.0') === -1 && cmpVersion('0.145', '0.145.1') === -1 && cmpVersion('0.146.1', '0.146') === 1 && cmpVersion('0.146.0', '0.146') === 0);

{
  // A failed `brew update` used to skip `brew upgrade sauce` (one try block),
  // leaving the bottle behind a tag that was already on the tap.
  const brewError = (stderr) => Object.assign(new Error('Command failed: brew update'), { stderr, stdout: '' });
  let bottle = '0.307.1';
  const calls = [];
  const out = pollTap({
    exec: (args) => {
      calls.push(args.join(' '));
      if (args[0] === 'update') throw brewError('==> Updating Homebrew...\nError: Another `brew update` process is already running.\n');
      bottle = '0.307.2';
    },
    bottleVersion: () => bottle,
  });
  ok('DP-11 a failed brew update still runs brew upgrade sauce',
    calls.join(',') === 'update,upgrade sauce' && bottle === '0.307.2', calls.join(','));
  ok('DP-12 the report names the new bottle and why the update failed',
    out.includes('bottle 0.307.2') && out.includes('Another `brew update` process is already running'), out);

  const failed = pollTap({
    exec: (args) => { if (args[0] === 'upgrade') throw brewError('Warning: noise\nError: sauce: SHA256 mismatch\nsome trailing hint\n'); },
    bottleVersion: () => '0.307.1',
  });
  ok('DP-13 a failed upgrade reports brew\'s own error line, not "Command failed"',
    failed === 'brew upgrade failed: Error: sauce: SHA256 mismatch', failed);
  ok('DP-14 a poll that changes nothing says the bottle did not move',
    pollTap({ exec: () => {}, bottleVersion: () => '0.307.1' }) === 'polled tap → bottle still 0.307.1');
  ok('DP-15 brewFailure falls back to the last output line, then the message',
    brewFailure({ stderr: '', stdout: 'a\nb\n' }) === 'b' && brewFailure(new Error('spawnSync brew ENOENT')) === 'spawnSync brew ENOENT');
}

{
  // The bottle sits inside Homebrew's own repo (/opt/homebrew) without being a
  // repo itself, so a bare `git tag` there answered with Homebrew's version.
  const fs = require('fs');
  const { execFileSync } = require('child_process');
  const root = fs.mkdtempSync(path.join(require('os').tmpdir(), 'sauce-deploy-tag-'));
  const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { stdio: 'pipe' });
  try {
    git('init', '-q');
    git('commit', '-q', '--allow-empty', '-m', 'x');
    git('tag', '7.0.25');
    const nested = path.join(root, 'Cellar', 'sauce', 'libexec');
    fs.mkdirSync(nested, { recursive: true });
    ok('DP-16 a folder inside another repo has no sauce tag', latestTag(nested) === '', latestTag(nested));
    ok('DP-17 a clone with no v-tag has no sauce tag', latestTag(root) === '', latestTag(root));
    git('tag', 'v0.99.0');
    git('tag', 'v0.346.0');
    ok('DP-18 a clone answers with its highest v-tag, without the v', latestTag(root) === '0.346.0', latestTag(root));
    ok('DP-19 a folder that is in no repo has no sauce tag', latestTag(path.join(root, 'absent')) === '');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

console.log('');
console.log(`Tests: ${pass}/${pass + fail}`);
if (fail > 0) { console.log('Failures:'); for (const f of failures) console.log(`  ${f}`); process.exit(1); }
process.exit(0);
