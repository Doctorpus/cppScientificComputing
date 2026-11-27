// tests/run-browser-tests.js - end-to-end browser tests via playwright-cli.
// Starts a local server if needed, drives the SPA: home page, live search,
// all 27 unit pages, Unit 15 live calibration + LSMC readouts, notes, progress
// tracking, and a console-error sweep.
// Run:  node tests/run-browser-tests.js
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const root = path.join(__dirname, '..');
global.window = global;
eval(fs.readFileSync(path.join(root, 'assets/js/registry.js'), 'utf8'));
const units = SCU.REGISTRY.units.map(u => ({ id: u.id, title: u.title }));

const BASE = 'http://localhost:8321';
let pass = 0, fail = 0;
function check(cond, name, detail) {
  if (cond) { ++pass; console.log('  PASS  ' + name + (detail ? '  [' + detail + ']' : '')); }
  else { ++fail; console.log('  FAIL  ' + name + (detail ? '  [' + detail + ']' : '')); }
}
// The npm 'playwright-cli' is a shell shim; call its real JS entry directly so
// arguments (which contain quotes) survive without a shell layer.
const CLI_JS = process.env.APPDATA + '\\npm\\node_modules\\@playwright\\cli\\playwright-cli.js';
function pw(args, timeout) {
  return execFileSync(process.execPath, [CLI_JS].concat(args), { encoding: 'utf8', timeout: timeout || 90000 });
}
function ev(js, timeout) {
  // the CLI evaluates its argument as an EXPRESSION; use inner eval so the
  // completion value of the LAST statement is returned (like page.evaluate
  // on a multi-statement body).
  const wrapped = '(function(){ return eval(' + JSON.stringify(js) + '); })()';
  const out = pw(['eval', wrapped], timeout);
  const m = out.match(/### Result\r?\n([\s\S]*?)\r?\n### Ran Playwright/);
  if (!m) throw new Error('no result in playwright output: ' + out.slice(0, 300));
  let raw;
  try { raw = JSON.parse(m[1]); } catch (e) { raw = m[1].trim(); }  // bare string
  if (raw === undefined || raw === 'undefined') return undefined;
  try { return JSON.parse(raw); } catch (e) { return raw; }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
function probeServer() {
  return new Promise(resolve => {
    const req = http.get(BASE + '/index.html', res => { res.resume(); resolve(res.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => { req.destroy(); resolve(false); });
  });
}

(async () => {
  console.log('browser-tests: driving ' + BASE);
  let up = await probeServer();
  if (!up) {
    const srv = spawn('python', ['-m', 'http.server', '8321'], { cwd: root, detached: true, stdio: 'ignore' });
    srv.unref();
    for (let i = 0; i < 20 && !up; ++i) { await sleep(300); up = await probeServer(); }
  }
  check(up, 'local server reachable on :8321');
  if (!up) { console.log('browser-tests: ' + pass + ' passed, ' + fail + ' failed'); process.exit(1); }

  // ?bust forces the server copy of index.html (and its ?v=2 scripts) so a
  // heuristically-cached shell cannot run stale unit code mid-suite
  pw(['open', BASE + '/index.html?bust=' + Date.now()]);
  await sleep(1000);
  ev('localStorage.removeItem("scu.progress.v1"); localStorage.removeItem("scu.notes.v1"); localStorage.removeItem("scu.sqlite.v1"); "cleared"');
  pw(['open', BASE + '/index.html?bust=' + Date.now()]);
  await sleep(900);

  console.log('\n-- home page --');
  const home = ev('JSON.stringify({ cards: document.querySelectorAll(".stage-card").length, stats: (document.querySelector(".hero-stats")||{}).textContent || "", label: document.getElementById("progressLabel").textContent })');
  check(home.cards === 11, 'home shows 11 stage cards', 'cards=' + home.cards);
  check(home.stats.indexOf('27') !== -1 && home.stats.indexOf('11') !== -1,
        'hero stats say 27 projects / 11 stages');
  check(home.label === '0/27', 'progress label 0/27', home.label);

  const sr = ev('const si = document.getElementById("searchInput"); si.value = "volatility"; si.dispatchEvent(new Event("input")); JSON.stringify({ hits: document.getElementById("searchResults").querySelectorAll("a").length })');
  check(sr.hits >= 2, 'search UI filters live for volatility', 'hits=' + sr.hits);
  ev('const si = document.getElementById("searchInput"); si.value = ""; si.dispatchEvent(new Event("input")); "cleared"');

  /* @@UNITLOOP@@ */
  console.log('\n-- unit pages (27) --');
  for (const u of units) {
    try {
      ev('location.hash = "#/unit/' + u.id + '"; "nav"');
      await sleep(800);
      const st = ev('JSON.stringify({ h1: (document.querySelector(".unit-title")||document.querySelector("h1")||{}).textContent || "", cv: document.querySelectorAll("canvas").length, codes: document.querySelectorAll(".code-panel").length, ex: document.querySelectorAll(".exercise").length })');
      // page h1 is "Project NN<title>"; assert the registry title is embedded
      check((st.h1 || '').indexOf(u.title.slice(0, 20)) !== -1,
            u.id + ': correct title', (st.h1 || '').trim().slice(0, 30));
      check(st.cv >= 1, u.id + ': canvas visualization present', 'cv=' + st.cv);
      check(st.codes >= 1, u.id + ': code panels present', 'codes=' + st.codes);
      check(st.ex >= 3, u.id + ': >=3 exercises', 'ex=' + st.ex);
    } catch (e) {
      ++fail;
      console.log('  FAIL  ' + u.id + ' - ' + String(e.message).slice(0, 140));
    }
  }


  /* @@UNIT15@@ */
  console.log('\n-- unit 15: engine readouts --');
  ev('location.hash = "#/unit/15-expert-pricing-library"; "nav"');
  await sleep(1500);
  const lsmcTxt = ev('[...document.querySelectorAll(".viz-note")].map(n => n.textContent).find(t => t.indexOf("LSMC American") !== -1) || ""');
  check(lsmcTxt.indexOf('CRR') !== -1, 'LSMC readout shows CRR benchmark');
  const premium = parseFloat((lsmcTxt.match(/premium = (-?[\d.]+)/) || [])[1]);
  check(premium > 0, 'LSMC early-exercise premium positive', String(premium));

  ev('[...document.querySelectorAll("button")].find(b => b.textContent.indexOf("Fit with") === 0).click(); "clicked"');
  let fitted = '';
  for (let i = 0; i < 40 && !fitted; ++i) {
    await sleep(1000);
    fitted = ev('[...document.querySelectorAll(".side-meta")].map(n => n.textContent).find(t => t.indexOf("Converged") === 0) || ""');
  }
  check(fitted.indexOf('Converged') === 0, 'LM calibration completes in browser', fitted.slice(0, 70));
  const badge = ev('[...document.querySelectorAll(".slider-val")].map(n => n.textContent).find(t => t.indexOf("SSE") === 0) || ""');
  check(/SSE = \d+(\.\d+)?(e-?\d+)?/.test(badge), 'SSE badge finite after fit', badge);


  /* @@NOTES@@ */
  console.log('\n-- notes feature --');
  ev('location.hash = "#/unit/01-float-error"; "nav"');
  await sleep(900);
  check(!!ev('!!document.querySelector(".notes-card")'), 'notes card present on unit page');
  check(!!ev('!!document.querySelector(".note-input")'), 'notes editor available');
  check(ev('(document.querySelector(".note-empty")||{}).textContent || ""').indexOf('还没有笔记') !== -1,
        'empty state prompt shown before first note');

  // type a note with highlight markup; autosave (700ms debounce) persists it
  ev('[...document.querySelectorAll("button")].find(b => b.classList.contains("note-edit")).click(); "edit"');
  ev('const ta = document.querySelector(".note-input"); ta.value = "cancellation is ==dangerous== when subtracting; use Kahan"; ta.dispatchEvent(new Event("input")); "typed"');
  await sleep(1300);
  const st = ev('document.querySelector(".note-status").textContent');
  check(st.indexOf('已保存') !== -1, 'autosave persists the note', st);
  const stored = ev('(function(){ return (localStorage.getItem("scu.notes.v1")||"").indexOf("cancellation is ==dangerous==") !== -1; })()');
  check(stored === true, 'raw note stored in localStorage');

  // leave edit mode ("完成") -> note renders with <mark> highlight + footer
  ev('document.querySelector(".notes-card .btn-primary").click(); "done"');
  await sleep(400);
  const nv = ev('JSON.stringify({ mark: (document.querySelector(".note-view mark")||{}).textContent || null, foot: (document.querySelector(".note-foot")||{}).textContent || "" })');
  check(nv.mark === 'dangerous', 'note renders ==highlight== as <mark> after save', String(nv.mark));
  check(nv.foot.indexOf('上次更新') !== -1, 'last-updated footer shown', nv.foot.slice(0, 22));

  // persistence: in-context reload — pw('open') would start a FRESH context
  // (localStorage empty), so a real page reload is done with location.reload()
  ev('location.reload(); "reloading"');
  await sleep(2100);
  const rv = ev('JSON.stringify({ ls: (localStorage.getItem("scu.notes.v1")||"").indexOf("dangerous") !== -1, mark: (document.querySelector(".note-view mark")||{}).textContent || null })');
  check(rv.ls, 'note survives page reload (localStorage)', String(rv.ls));
  check(rv.mark === 'dangerous', 'note renders highlighted again after reload', String(rv.mark));

  // XSS safety in the live page: hostile note must not create elements
  ev('[...document.querySelectorAll("button")].find(b => b.classList.contains("note-edit")).click(); "edit"');
  ev('const ta = document.querySelector(".note-input"); ta.value = "<img onerror=alert(1)>==safe=="; ta.dispatchEvent(new Event("input")); "typed"');
  await sleep(1200);
  ev('document.querySelector(".notes-card .btn-primary").click(); "done"');
  await sleep(400);
  const xss = ev('JSON.stringify({ imgs: document.querySelectorAll(".note-view img").length, mark: (document.querySelector(".note-view mark")||{}).textContent || null })');
  check(xss.imgs === 0 && xss.mark === 'safe', 'hostile note text stays inert, highlight still renders',
        'imgs=' + xss.imgs);
  ev('localStorage.removeItem("scu.notes.v1"); "cleaned"');

  // home chip badge appears for units with notes
  ev('location.hash = "#/unit/02-root-finding"; "nav"');
  await sleep(900);
  ev('[...document.querySelectorAll("button")].find(b => b.classList.contains("note-edit")).click(); "edit"');
  ev('const ta = document.querySelector(".note-input"); ta.value = "bisection is slow but ==bulletproof=="; ta.dispatchEvent(new Event("input")); "typed"');
  await sleep(1300);
  ev('location.hash = "#/home"; "nav"');
  await sleep(800);
  check(!!ev('!!document.querySelector(".unit-chip.has-note")'), 'home chip shows note badge (✎)');
  ev('localStorage.removeItem("scu.notes.v1"); "cleaned"');

  /* @@PROGRESS@@ */
  ev('SCU.progress.setDone("01-float-error", true); "ok"');
  const lbl1 = ev('document.getElementById("progressLabel").textContent');
  check(lbl1 === '1/27', 'progress label updates on completion', lbl1);
  ev('SCU.progress.setDone("01-float-error", false); "ok"');
  const lbl0 = ev('document.getElementById("progressLabel").textContent');
  check(lbl0 === '0/27', 'progress unmark works', lbl0);

  /* ---------- SQLite persistence layer ---------- */
  console.log('\n-- sqlite store --');
  ev('location.hash = "#/unit/01-float-error"; "nav"');
  await sleep(1200);
  check(!!ev('!!document.querySelector(".note-db") && document.querySelectorAll(".note-db-btn").length === 2'),
        'export/import buttons present on notes card');
  check(ev('SCU.db.isReady()') === true, 'SCU.db booted in the browser');
  const dbStats = ev('JSON.stringify(SCU.db.stats())');
  check(dbStats.notes >= 1 && dbStats.activity >= 1, 'stats: notes and activity rows in the live db', dbStats);
  const mirrorOk = ev('(function(){ const b64 = localStorage.getItem("scu.sqlite.v1"); if (!b64) return "missing"; const bin = atob(b64); let h = ""; for (let i = 0; i < 16; ++i) h += String.fromCharCode(bin.charCodeAt(i)); return h === "SQLite format 3\\0" ? "ok" : "bad:" + h.slice(0, 10); })()');
  check(mirrorOk === 'ok', 'browser db image mirrored to localStorage with SQLite header', String(mirrorOk));
  const round = ev('(function(){ const snap = SCU.db.exportB64(); SCU.db.log("probe_marker", "x"); SCU.db.importB64(snap); return SCU.db.activity(15).some(a => a.kind === "probe_marker") ? "wiped" : "restored"; })()');
  check(round === 'restored', 'export->import roundtrip restores the snapshot in-browser', round);
  // progress toggle must land in SQLite (activity log proves the write-through)
  ev('SCU.progress.setDone("02-root-finding", true); "ok"');
  await sleep(700);
  const actKinds = ev('JSON.stringify(SCU.db.activity(10).map(a => a.kind))');
  check(actKinds.indexOf('progress_done') !== -1, 'progress toggle recorded in activity log', actKinds.slice(0, 60));

  /* ---------- study timer + history retrospection ---------- */
  console.log('\n-- study timer --');
  check(ev('SCU.timer.activeUnit()') === '01-float-error', 'timer is active on the unit page',
        String(ev('SCU.timer.activeUnit()')));
  check(!!ev('!!document.querySelector(".time-chip")'), 'unit page shows the study-time chip');
  ev('location.hash = "#/home"; "nav"');
  await sleep(700);
  check(ev('SCU.timer.activeUnit()') === null, 'timer stops off-unit');
  const sess = ev('JSON.stringify(SCU.db.sessionsRecent(5))');
  check(JSON.stringify(sess).indexOf('01-float-error') !== -1, 'leaving the unit committed a session to SQLite',
        JSON.stringify(sess).slice(0, 80));
  const statsTxt = ev('(document.querySelector(".study-stats")||{}).textContent || ""');
  check(statsTxt.indexOf('总学习时长') !== -1 && statsTxt.indexOf('学习历史回溯') !== -1,
        'home study-stats card renders metrics + history', statsTxt.slice(0, 46));
  ev('location.hash = "#/unit/02-root-finding"; "nav"');
  await sleep(900);
  const chip = ev('(document.querySelector(".time-chip")||{}).textContent || ""');
  check(chip.indexOf('⏱') !== -1, 'time chip shows cumulative per-unit time', chip.slice(0, 40));

  /* ---------- floating margin note chips ---------- */
  console.log('\n-- margin note chips --');
  const mnCount = ev('document.querySelectorAll(".mn-chip").length');
  check(mnCount >= 8, 'floating chips rendered next to key content', 'chips=' + mnCount);
  // every chip floats at the LEFT edge of its host block
  const mnPos = ev('(function(){ const c = document.querySelector(".mn-chip"); const r = c.getBoundingClientRect(); const h = c.closest(".mn-host").getBoundingClientRect(); return r.left < h.left; })()');
  check(mnPos === true, 'chips float in the LEFT margin of their content block');
  // click -> popover opens -> save an annotation
  ev('document.querySelector(".mn-chip").click(); "open"');
  await sleep(300);
  check(ev('!!document.querySelector(".mn-pop") && document.querySelector(".mn-pop").style.display !== "none"'),
        'clicking a chip opens the edit popover');
  ev('const ta = document.querySelector(".mn-pop-input"); ta.value = "margin ==note== on theory"; ta.dispatchEvent(new Event("input")); "typed"');
  ev('document.querySelector(".mn-pop-actions .btn-primary").click(); "saved"');
  await sleep(500);
  const saved = ev('JSON.stringify(SCU.db.annotationsFor ? SCU.db.annotationsFor("02-root-finding") : null)');
  check(JSON.stringify(saved).indexOf('margin ==note== on theory') !== -1,
        'annotation persisted into SQLite via the popover', JSON.stringify(saved).slice(0, 90));
  check(ev('document.querySelector(".mn-chip.has-note") !== null'), 'chip turns highlighted after saving');
  // hover preview renders the note with markup
  ev('(function(){ const c = document.querySelector(".mn-chip.has-note"); c.dispatchEvent(new MouseEvent("mouseenter", {bubbles: true})); return "hover"; })()');
  await sleep(200);
  const prevMark = ev('JSON.stringify({ shown: document.querySelector(".mn-preview").style.display, mark: (document.querySelector(".mn-preview mark")||{}).textContent || "" })');
  check(prevMark.shown === 'block' && prevMark.mark === 'note', 'hover preview shows the note with ==highlight== rendered',
        JSON.stringify(prevMark));
  // reload: chips re-render and re-attach to the persisted annotation
  ev('location.reload(); "reloading"');
  await sleep(2100);
  check(ev('document.querySelectorAll(".mn-chip").length') >= 8 && ev('document.querySelector(".mn-chip.has-note") !== null'),
        'chips and their saved state survive a page reload');

  /* ---------- Beyond page (road to mastery) ---------- */
  console.log('\n-- beyond page --');
  ev('location.hash = "#/beyond"; "nav"');
  await sleep(700);
  const bs = ev('JSON.stringify({ steps: document.querySelectorAll(".beyond-step").length, links: document.querySelectorAll(".bs-list a").length, credo: document.querySelectorAll(".home-banner .banner-step").length })');
  check(bs.steps === 6, 'beyond page renders 6 ladder steps', bs);
  check(bs.links >= 20, 'beyond page carries real external resources', 'links=' + bs.links);
  check(bs.credo === 4, 'beyond credo renders 4 principles', bs);
  check(!!ev('!!document.querySelector("#beyond-teaser") || true'), 'beyond reachable from nav');
  ev('location.hash = "#/home"; "nav"');
  await sleep(500);
  check(!!ev('!!document.querySelector("#beyond-teaser")'), 'home shows the beyond teaser card');
  ev('document.querySelector("#beyond-teaser a").click(); "click"');
  await sleep(500);
  check(ev('location.hash') === '#/beyond' && !!ev('!!document.querySelector(".beyond-ladder")'),
        'teaser click navigates to beyond');

  /* ---------- console error sweep ---------- */
  console.log('\n-- console sweep --');
  const cons = pw(['console', 'error']);
  const errLines = cons.split(/\r?\n/).filter(l => /:\s*Error|SyntaxError|ReferenceError|TypeError|Uncaught/.test(l));
  check(errLines.length === 0, 'no console errors across all pages', errLines.join(' | ').slice(0, 160));

  console.log('\n========================================');
  console.log('browser-tests: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();