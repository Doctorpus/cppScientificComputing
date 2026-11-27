// tests/logic-tests.js - structural & functional tests for the static site.
// Registry integrity, keyword search, C++ highlighter, cpp/ project layout.
// Run:  node tests/logic-tests.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
global.window = global;               // browser-style globals for classic scripts

let pass = 0, fail = 0;
function check(cond, name, detail) {
  if (cond) { ++pass; console.log('  PASS  ' + name + (detail ? '  [' + detail + ']' : '')); }
  else { ++fail; console.log('  FAIL  ' + name + (detail ? '  [' + detail + ']' : '')); }
}
function section(t) { console.log('\n' + t); }

eval(fs.readFileSync(path.join(root, 'assets/js/registry.js'), 'utf8'));
eval(fs.readFileSync(path.join(root, 'assets/js/highlight.js'), 'utf8'));

section('1. Registry integrity (11 stages / 27 units)');
{
  const R = SCU.REGISTRY;
  check(R.stages.length === 11, '11 stages', R.stages.length);
  check(R.units.length === 27, '27 units', R.units.length);
  const ids = R.units.map(u => u.id);
  check(new Set(ids).size === 27, 'unit ids unique');
  check(R.units.every(u => R.stages.some(s => s.id === u.stage)), 'every unit references an existing stage');
  check(R.units.every(u => u.title && u.blurb && u.tags && u.keywords && u.level && u.minutes), 'every unit has full metadata');
  check(R.units.every(u => u.keywords.length >= 3), 'every unit has >=3 search keywords');
  check(R.units.every(u => u.tags.some(t => t === 'Finance' || t === 'AI' || t === 'Core')), 'every unit tagged Finance/AI/Core');
  check(R.stages.every(s => R.units.some(u => u.stage === s.id)), 'no empty stages');
  const missing = R.units.filter(u => !fs.existsSync(path.join(root, 'assets/js/units', u.file + '.js')));
  check(missing.length === 0, 'every unit has a page module on disk', missing.map(u => u.id).join(',') || 'all present');
}

section('1b. Registry lookup helpers');
{
  check(SCU.unitById('15-expert-pricing-library').num === '15', 'unitById finds unit 15');
  check(SCU.unitById('25-grand-capstone').num === '25', 'unitById finds unit 25');
  check(SCU.unitById('26-verification-debugging').num === '26', 'unitById finds unit 26');
  check(SCU.unitById('27-field-wisdom').num === '27', 'unitById finds unit 27');
  check(SCU.stageById('s8').name.includes('Expert'), 'stageById finds stage 8');
  check(SCU.stageById('s9').name.includes('Inference'), 'stageById finds stage 9');
  check(SCU.stageById('s11').name.includes('Verification'), 'stageById finds stage 11');
  check(SCU.unitsOfStage('s8').length === 1, 'stage 8 has exactly 1 unit');
  check(SCU.unitsOfStage('s9').length === 4, 'stage 9 has 4 units (16-19)');
  check(SCU.unitsOfStage('s10').length === 6, 'stage 10 has 6 units (20-25)');
  check(SCU.unitsOfStage('s11').length === 2, 'stage 11 has 2 units (26-27)');
  check(!SCU.unitById('nope'), 'unitById returns falsy for unknown id');
}

section('2. Keyword search');
{
  const hits = q => SCU.searchUnits(q).map(u => u.id);
  check(hits('Heston').includes('15-expert-pricing-library'), 'Heston finds unit 15', hits('Heston').join(','));
  check(hits('OpenMP').includes('13-parallel'), 'OpenMP finds unit 13');
  check(hits('Kalman').includes('17-kalman-particle'), 'Kalman finds unit 17');
  check(hits('multigrid').includes('23-adi-multigrid'), 'multigrid finds unit 23');
  check(hits('CVA').includes('24-xva-counterparty'), 'CVA finds unit 24');
  check(hits('shrinking').includes('26-verification-debugging'), 'shrinking finds unit 26');
  check(hits('ULP').includes('26-verification-debugging'), 'ULP finds unit 26');
  check(hits('Kahan').includes('27-field-wisdom'), 'Kahan finds unit 27');
  check(hits('cache invalidation').includes('27-field-wisdom'), 'cache invalidation finds unit 27');
  check(hits('volatility').length >= 2, 'volatility hits multiple units', hits('volatility').join(','));
  check(hits('zzz-no-such-keyword').length === 0, 'no hits for garbage query');
}

section('3. C++ syntax highlighter');
{
  const out = SCU.highlight('int main() {\n  double x = 1.5; // pi\n  return 0;\n}', 'cpp');
  check(typeof out === 'string' && out.includes('span'), 'produces highlighted spans');
  const evil = SCU.highlight('</scr' + 'ipt><img onerror=alert(1)>', 'cpp');
  // Security property: angle brackets must be escaped so no raw script/img tag
  // can appear; escaped *text* like "onerror=" is inert and fine.
  check(!/<(script|img)/.test(evil) && evil.includes('&lt;'),
        'escapes HTML before highlighting', evil.slice(0, 50));
}

section('4. cpp/ reference projects (27, uniform structure)');
{
  const dirs = fs.readdirSync(path.join(root, 'cpp')).sort();
  check(dirs.length === 27, '27 cpp project directories', dirs.length);
  const broken = dirs.filter(d => !fs.existsSync(path.join(root, 'cpp', d, 'CMakeLists.txt')) || !fs.existsSync(path.join(root, 'cpp', d, 'src')) || !fs.existsSync(path.join(root, 'cpp', d, 'include')) || !fs.existsSync(path.join(root, 'cpp', d, 'tests')));
  check(broken.length === 0, 'every project has CMakeLists.txt + include/ + src/ + tests/', broken.join(',') || 'all uniform');
  const mains = dirs.filter(d => !fs.existsSync(path.join(root, 'cpp', d, 'src', 'main.cpp')));
  check(mains.length === 0, 'every project has src/main.cpp', mains.join(',') || 'all present');
}

section('5. Learner notes API (storage + safe highlight rendering)');
{
  // minimal localStorage stub for the node environment
  let store = {};
  global.localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  // load the SQLite layer FIRST (same order as index.html), then notes on top
  eval(fs.readFileSync(path.join(root, 'assets/js/store.js'), 'utf8'));
  eval(fs.readFileSync(path.join(root, 'assets/js/notes.js'), 'utf8'));
  check(typeof SCU.notes === 'object' && typeof SCU.notes.set === 'function', 'SCU.notes API exposed');

  SCU.notes.set('unit-x', 'first ==idea== here');
  check(SCU.notes.get('unit-x') === 'first ==idea== here', 'notes round-trip through localStorage');
  check(SCU.notes.has('unit-x') && SCU.notes.updated('unit-x') > 0, 'has/updated report state');
  check(SCU.notes.count() === 1, 'count reflects stored units', SCU.notes.count());

  SCU.notes.set('unit-x', '');
  check(!SCU.notes.has('unit-x'), 'empty note removes the entry');

  // rendering: escape FIRST, then markup — hostile input must stay inert
  const evil = SCU.notes.html('</scr' + 'ipt><img onerror=alert(1)>==x==');
  check(!/<(script|img)/.test(evil) && evil.includes('&lt;'), 'notes rendering escapes HTML before markup',
        evil.slice(0, 60));
  check(evil.includes('<mark>x</mark>'), '==highlight== becomes <mark> even in hostile input');

  const fmt = SCU.notes.html('plain ==重点== and **bold** and `code`');
  check(fmt.includes('<mark>重点</mark>') && fmt.includes('<b>bold</b>') && fmt.includes('<code>code</code>'),
        'inline markup: highlight / bold / code');
  const paras = SCU.notes.html('para one\n\npara two\nline wrap');
  check(paras === '<p>para one</p><p>para two<br>line wrap</p>', 'paragraphs on blank lines, <br> on single newlines',
        paras);
}

(async () => {
section('6. SQLite store (SCU.db): boot queue, mirror, restore, export/import');
{
  const initSqlJs = require(path.join(root, 'assets/vendor/sql-wasm.js'));

  // a write BEFORE boot must survive: notes.set queues a SQLite op
  SCU.notes.set('unit-q', 'queued ==before== boot');
  check(!SCU.db.isReady(), 'db not ready before boot (write buffered)');

  await SCU.db.boot({ initSqlJs, locateFile: f => path.join(root, 'assets/vendor', f) });
  check(SCU.db.isReady(), 'db boots against the vendored sql.js');
  const st = SCU.db.stats();
  check(st && st.notes >= 1 && st.activity >= 1, 'stats: notes and activity rows exist', JSON.stringify(st));
  check(SCU.db.getNote('unit-q') !== null && SCU.db.getNote('unit-q').text === 'queued ==before== boot',
        'pre-boot note write replayed into SQLite');

  SCU.db.setDone('unit-x', true);
  check(SCU.db.getDone('unit-x') === true, 'progress written to and read from SQLite');

  // the whole DB image is mirrored to localStorage as base64
  const mirror = global.localStorage.getItem('scu.sqlite.v1');
  check(!!mirror, 'sqlite image mirrored to localStorage');
  check(Buffer.from(mirror, 'base64').slice(0, 16).toString('binary') === 'SQLite format 3\0',
        'mirror decodes to a real SQLite file header');

  // export -> mutate -> import roundtrip restores the snapshot
  const b64 = SCU.db.exportB64();
  SCU.db.setNote('unit-tmp', 'will be wiped', Date.now());
  check(SCU.db.getNote('unit-tmp') !== null, 'temp row written after export');
  SCU.db.importB64(b64);
  check(SCU.db.getNote('unit-tmp') === null, 'importB64 restores the exported snapshot');
  check(SCU.db.getNote('unit-q') !== null, 'imported db retains earlier notes');

  // hostile imports are rejected
  let rejected = false;
  try { SCU.db.importB64(Buffer.from('definitely not sqlite').toString('base64')); } catch (e) { rejected = true; }
  check(rejected, 'non-sqlite import rejected');

  // the activity log records everything
  const acts = SCU.db.activity(30).map(a => a.kind);
  check(acts.includes('note_save') && acts.includes('progress_done') && acts.includes('db_import'),
        'activity log records note_save / progress_done / db_import',
        acts.slice(0, 5).join(','));

  // ---- study sessions: commit, aggregate per unit, per day, recent history ----
  const t0 = Date.now();
  SCU.db.commitTime('unit-x', t0 - 60000, t0, 60);
  SCU.db.commitTime('unit-y', t0 - 120000, t0 - 60000, 90);
  check(SCU.db.commitTime('unit-z', t0, t0, 0) === undefined &&
        SCU.db.sessionsRecent(10).every(s => s.seconds > 0),
        'zero-duration sessions are rejected');
  const perUnit = SCU.db.timeByUnit();
  check(perUnit['unit-x'] === 60 && perUnit['unit-y'] === 90,
        'timeByUnit aggregates seconds per unit', JSON.stringify(perUnit));
  check(SCU.db.totalSeconds() >= 150, 'totalSeconds sums all sessions');
  const days = SCU.db.dayTotals(7);
  check(days.length === 7 && days[6].seconds >= 150 && days.slice(0, 6).every(d => d.seconds === 0),
        'dayTotals buckets sessions into local days (today only)', JSON.stringify(days.map(d => d.seconds)));
  const recent = SCU.db.sessionsRecent(2);
  check(recent.length === 2 && recent[0].unit === 'unit-y' && recent[1].unit === 'unit-x',
        'sessionsRecent returns newest-first history', recent.map(s => s.unit).join(','));
  const st2 = SCU.db.stats();
  check(st2.sessions >= 2 && st2.studySeconds >= 150,
        'stats exposes sessions count and total study seconds', JSON.stringify(st2));

  // ---- margin annotations: per-(unit, anchor) floating note storage ----
  SCU.db.setAnnotation('unit-x', 'h:theory', 'first ==margin== note', 1000);
  check(SCU.db.getAnnotation('unit-x', 'h:theory') !== null &&
        SCU.db.getAnnotation('unit-x', 'h:theory').text === 'first ==margin== note',
        'annotation written and read back');
  SCU.db.setAnnotation('unit-x', 'law-3', 'second note', 2000);
  SCU.db.setAnnotation('unit-y', 'h:theory', 'other unit, same anchor', 3000);
  const amap = SCU.db.annotationsFor('unit-x');
  check(amap['h:theory'] && amap['law-3'] && !amap['h:theory'].text.includes('other unit'),
        'annotationsFor scopes by unit and returns the anchor map');
  SCU.db.setAnnotation('unit-x', 'h:theory', 'updated text', 4000);
  check(SCU.db.getAnnotation('unit-x', 'h:theory').text === 'updated text',
        'annotation upsert overwrites the same anchor');
  SCU.db.delAnnotation('unit-x', 'law-3');
  check(SCU.db.getAnnotation('unit-x', 'law-3') === null, 'annotation delete works');
  const acts2 = SCU.db.activity(20).map(a => a.kind);
  check(acts2.includes('anno_save') && acts2.includes('anno_delete'),
        'annotation writes land in the activity log');
}

  console.log('\n========================================');
  console.log('logic-tests: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.log('  FATAL ' + (e && e.message));
  console.log('logic-tests: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(1);
});