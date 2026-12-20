/*
 * اختبار شامل حرف-بحرف لتطبيق «دفتر حساباتي» (نسخة الويب)
 * ---------------------------------------------------------
 * التشغيل:
 *   node web/tests/e2e.js
 *   (أو حدّد مسار Chrome عبر متغير البيئة CHROME، وعنوان التطبيق عبر APP_URL)
 *
 * المتطلبات: Node 22+ (fetch/WebSocket مدمجان)، Chrome/Chromium، والخادم يعمل على http://localhost:5500
 * (python web/serve.py 5500)
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const WEB = path.resolve(__dirname, '..');
const ROOT = path.resolve(WEB, '..');
const CHROME = process.env.CHROME || 'C:/Users/admin/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe';
const PORT = 9341;
const APP_URL = process.env.APP_URL || 'http://localhost:5500/';
const PROFILE = path.join(os.tmpdir(), 'daftar-e2e-profile');
const DL = path.join(os.tmpdir(), 'daftar-e2e-downloads');
const SHOTS = path.join(os.tmpdir(), 'daftar-e2e-shots');

for (const d of [PROFILE, DL, SHOTS]) fs.rmSync(d, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

/* ================= tiny assertion framework ================= */
const R = { pass: 0, fail: 0, fails: [], sec: '', secPass: 0, secFail: 0 };
function section(title) {
  if (R.sec) console.log('   ↳ ' + R.sec + ': ' + R.secPass + ' ✓ / ' + R.secFail + ' ✗');
  R.sec = title; R.secPass = 0; R.secFail = 0;
  console.log('\n■ ' + title);
}
function ok(cond, name, detail) {
  if (cond) { R.pass++; R.secPass++; }
  else { R.fail++; R.secFail++; R.fails.push('[' + R.sec + '] ' + name + (detail !== undefined ? '  →  ' + detail : '')); }
}
function eq(name, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { R.pass++; R.secPass++; }
  else { R.fail++; R.secFail++; R.fails.push('[' + R.sec + '] ' + name + '\n      expected: ' + e + '\n      actual:   ' + a); }
}
function includes(name, haystack, needle) {
  ok(typeof haystack === 'string' && haystack.includes(needle), name, 'expected to include ' + JSON.stringify(needle) + ' in ' + JSON.stringify(haystack));
}

/* ================= helpers ================= */
const wait = ms => new Promise(r => setTimeout(r, ms));
const ICONS_SETTINGS_HEAD = 'M19.14 12.94c.';
function readKotlin() {
  return fs.readdirSync(ROOT).filter(f => f.endsWith('.kt')).map(f => ({ file: f, src: fs.readFileSync(path.join(ROOT, f), 'utf8') }));
}
function latestDownload(ext) {
  const files = fs.readdirSync(DL).filter(f => f.endsWith(ext)).map(f => ({ f, t: fs.statSync(path.join(DL, f)).mtimeMs })).sort((a, b) => b.t - a.t);
  return files.length ? path.join(DL, files[0].f) : null;
}
async function waitFile(ext, ms = 2500) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const p = latestDownload(ext);
    if (p) return p;
    await wait(120);
  }
  return null;
}

/* ================= STATIC CHECKS (no browser) ================= */
function staticChecks() {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.webmanifest'), 'utf8'));

  section('A. فحوصات ثابتة: تغطية النصوص حرف-بحرف مقابل Kotlin + سلامة البنية');

  /* A1. كل نص عربي في ملفات Kotlin يجب أن يكون موجوداً حرفياً في نسخة الويب */
  /* نصوص حُذفت من الويب بطلب صريح من المستخدم (العملة الافتراضية وقسم حول التطبيق) */
  const REMOVED_BY_REQUEST = new Set(['نص', 'المظهر والعملة', 'العملة الافتراضية', 'تظهر بجانب جميع المبالغ', 'ر.ي (YER)', 'حول التطبيق', 'الإصدار 1.0.0', 'تطبيق محلي آمن']);
  const missing = [], seen = new Set();
  for (const { file, src } of readKotlin()) {
    const re = /"((?:[^"\\]|\\.)*)"/g;
    let m;
    while ((m = re.exec(src))) {
      const raw = m[1];
      if (!/[\u0600-\u06FF]/.test(raw)) continue;
      const parts = raw
        .replace(/\$\{[^}]*\}/g, '\u0000')
        .replace(/\$[A-Za-z_][A-Za-z0-9_]*/g, '\u0000')
        .split('\u0000');
      for (let part of parts) {
        part = part.trim();
        if (part.length < 2) continue;
        if (seen.has(part)) continue;
        seen.add(part);
        if (REMOVED_BY_REQUEST.has(part)) continue;
        if (!html.includes(part)) missing.push(file + ': "' + part + '"  (من "' + raw + '")');
      }
    }
  }
  ok(missing.length === 0, 'كل النصوص العربية في Kotlin موجودة حرفياً في index.html (' + seen.size + ' نص)', missing.join('\n      '));

  /* A2. كل data-act في الواجهة له معالج في act() */
  const script = (html.match(/<script>([\s\S]*)<\/script>/) || ['', ''])[1];
  const acts = new Set();
  let m;
  const reAct1 = /data-act="([a-z-]+)"/g;
  while ((m = reAct1.exec(html))) acts.add(m[1]);
  const reAct2 = /act:\s*'([a-z-]+)'/g;
  while ((m = reAct2.exec(html))) acts.add(m[1]);
  const unhandled = [...acts].filter(a => !new RegExp("case '" + a + "':").test(script));
  ok(unhandled.length === 0, 'كل الأوامر (data-act) لها معالج: ' + acts.size + ' أمر', unhandled.join(', '));

  /* A3. كل data-bind له فرع في setBind */
  const scopes = new Set();
  const reBind = /bind:\s*'([a-z]+)\./g;
  while ((m = reBind.exec(html))) scopes.add(m[1]);
  const reBindLit = /data-bind="([a-z]+)\./g;
  while ((m = reBindLit.exec(html))) scopes.add(m[1]);
  const setBindSrc = script.slice(script.indexOf('function setBind'), script.indexOf('/* ================= Navigation'));
  const badScopes = [...scopes].filter(s => !setBindSrc.includes("scope === '" + s + "'"));
  ok(badScopes.length === 0, 'كل حقول الإدخال (data-bind) مرتبطة: ' + [...scopes].join(', '), badScopes.join(', '));

  /* A4. لا توجد عناصر id مكررة في القالب الثابت */
  const ids = [];
  const reId = /\sid="([a-zA-Z0-9_-]+)"/g;
  while ((m = reId.exec(html))) ids.push(m[1]);
  const dupIds = ids.filter((x, i) => ids.indexOf(x) !== i);
  ok(dupIds.length === 0, 'لا توجد معرفات (id) مكررة في HTML', dupIds.join(', '));

  /* A5. ملفات PWA موجودة ومتصلة */
  ok(html.includes('rel="manifest" href="manifest.webmanifest"'), 'index.html يربط manifest');
  ok(html.includes("register('./sw.js')"), 'index.html يسجّل sw.js');
  ok(fs.existsSync(path.join(WEB, 'sw.js')), 'sw.js موجود');
  ok(fs.existsSync(path.join(WEB, 'serve.py')), 'serve.py موجود');
  eq('manifest name', manifest.name, 'دفتر حساباتي');
  eq('manifest short_name', manifest.short_name, 'دفتر حساباتي');
  eq('manifest lang', manifest.lang, 'ar');
  eq('manifest dir', manifest.dir, 'rtl');
  eq('manifest display', manifest.display, 'standalone');
  eq('manifest start_url', manifest.start_url, './');
  eq('manifest theme_color', manifest.theme_color, '#F7F7F9');
  eq('manifest background_color', manifest.background_color, '#F7F7F9');
  eq('manifest icons count', manifest.icons.length, 3);
  const purposes = manifest.icons.map(i => i.purpose).sort();
  eq('manifest icon purposes', purposes, ['any', 'any', 'maskable']);
  for (const ic of manifest.icons) {
    const p = path.join(WEB, ic.src);
    if (!fs.existsSync(p)) { ok(false, 'أيقونة موجودة: ' + ic.src); continue; }
    const buf = fs.readFileSync(p);
    const sig = buf.slice(0, 8).toString('hex');
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    const size = parseInt(ic.sizes, 10);
    ok(sig === '89504e470d0a1a0a' && w === size && h === size, 'أيقونة PNG سليمة ' + ic.src + ' (' + w + '×' + h + ')', 'sig=' + sig + ' ' + w + 'x' + h);
  }
  /* SW: يخزن الأصول الأساسية ويعالج fetch و notificationclick و periodicsync */
  for (const key of ["'./index.html'", 'manifest.webmanifest', "addEventListener('fetch'", "addEventListener('notificationclick'", "addEventListener('periodicsync'", "'daily-reminder'"]) {
    includes('sw.js يحتوي ' + key, sw, key);
  }

  /* A6. لا توجد مكتبات خارجية غير الخط */
  const ext = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map(x => x[1]);
  ok(ext.every(u => u.startsWith('https://fonts.googleapis.com') || u.startsWith('https://fonts.gstatic.com')), 'لا اعتماديات خارجية سوى خط Google Fonts', ext.join(', '));

  /* A7. لا توجد بيانات تجريبية في الحالة الابتدائية */
  ok(/var state = \{\s*people: \[\],\s*notes: \[\],/.test(script), 'الحالة الابتدائية فارغة (people/notes = [])');
  ok(script.includes('seed: 2'), 'النسخة المحفوظة تحمل وسم إزالة البيانات التجريبية (seed: 2)');
  ok(script.includes('function stripLegacyDemo'), 'دالة إزالة البيانات التجريبية القديمة موجودة');
  ok(/\.bb-ind\{/.test(html) && /@keyframes bbSheen/.test(html) && /@keyframes bbIn/.test(html), 'الشريط السفلي الجديد يحتوي مؤشر منزلق وتأثيرات حركة');

  /* A8. الميزات الجديدة: ترحيب، بصمة، نسخ يومي، منطقة آمنة، إزالة العملة/حول التطبيق */
  ok(/id="welcome-host"/.test(html) && /function showWelcome/.test(script) && /@keyframes wSpin/.test(html), 'شاشة الترحيب موجودة ببنيتها وحركاتها');
  ok(/fingerprint:/.test(script) && /function bioEnroll/.test(script) && /function bioVerify/.test(script) && /\.bio-btn\{/.test(html), 'قفل البصمة (WebAuthn + جسر أندرويد) موجود');
  ok(/showDirectoryPicker/.test(script) && /function runAutoBackup/.test(script) && /daftar-backup-/.test(script), 'النسخ اليومي التلقائي إلى مجلد موجود');
  ok(/\.page\{[^}]*padding-top:env\(safe-area-inset-top\)/.test(html), 'الصفحات تحترم المنطقة الآمنة العلوية (شريط الحالة)');
  ok(/function androidBridge/.test(script) && /syncData/.test(script) && /saveBackupNow/.test(script) && /authenticateBiometric/.test(script), 'جسر تطبيق أندرويد (مزامنة، نسخ احتياطي، بصمة) موجود');
  ok(!/العملة الافتراضية|حول التطبيق|تطبيق محلي آمن|الإصدار 1\.0\.0/.test(html), 'لا وجود للعملة الافتراضية أو قسم حول التطبيق في الواجهة');
  ok(html.includes("@font-face") && !/fonts\.googleapis\.com/.test(html), 'الخطوط محلية (بدون اعتماد على الإنترنت)');
  for (const f of ['IBMPlexSansArabic-Regular.ttf', 'IBMPlexSansArabic-Medium.ttf', 'IBMPlexSansArabic-SemiBold.ttf', 'IBMPlexSansArabic-Bold.ttf']) {
    ok(fs.existsSync(path.join(WEB, 'fonts', f)), 'خط محلي موجود: ' + f);
  }
  includes('sw.js يخزن الخطوط', sw, 'IBMPlexSansArabic-Regular.ttf');
  const darkBlock = (html.match(/:root\[data-theme="dark"\]\{([\s\S]*?)\}/) || ['', ''])[1];
  const lightBlock = (html.match(/:root\{([\s\S]*?)\}/) || ['', ''])[1];
  const dAmt = (darkBlock.match(/--field-amount:([^;]+);/) || [])[1];
  const dNote = (darkBlock.match(/--field-note:([^;]+);/) || [])[1];
  const lAmt = (lightBlock.match(/--field-amount:([^;]+);/) || [])[1];
  const lNote = (lightBlock.match(/--field-note:([^;]+);/) || [])[1];
  ok(!!dAmt && !!dNote && dAmt !== dNote, 'الوضع الداكن: لون المبلغ مختلف عن لون الملاحظة', dAmt + ' / ' + dNote);
  ok(!!lAmt && !!lNote && lAmt !== lNote, 'الوضع الفاتح: لون المبلغ مختلف عن لون الملاحظة', lAmt + ' / ' + lNote);
}

/* ================= BROWSER ================= */
(async () => {
  staticChecks();

  const proc = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE,
    '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--window-size=430,900', 'about:blank'
  ], { stdio: 'ignore' });

  const waitForTarget = async () => {
    for (let i = 0; i < 80; i++) {
      try {
        const r = await fetch('http://127.0.0.1:' + PORT + '/json/list');
        const l = await r.json();
        const t = l.find(x => x.type === 'page');
        if (t) return t;
      } catch (e) {}
      await wait(200);
    }
    throw new Error('no chrome target');
  };

  const target = await waitForTarget();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let msgId = 0; const pending = new Map(); const logs = [];
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method === 'Runtime.consoleAPICalled' && (msg.params.type === 'error' || msg.params.type === 'warning')) {
      logs.push('[console.' + msg.params.type + '] ' + msg.params.args.map(a => a.value ?? a.description).join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('[EXCEPTION] ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    }
  };
  const send = (method, params = {}) => new Promise(res => { const i = ++msgId; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('WebAuthn.enable').catch(e => console.log('webauthn enable err', e));
  await send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } }).catch(e => console.log('webauthn va err', e));
  await send('Browser.grantPermissions', { origin: new URL(APP_URL).origin, permissions: ['notifications', 'clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(e => console.log('grant err', e));
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL }).catch(e => console.log('dl err', e));
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await send('Page.bringToFront').catch(() => {});

  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) return 'EVAL_ERR: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64'));
  };
  const txt = async (sel) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); return e ? e.textContent.trim() : null;})()`);
  const count = async (sel) => ev(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const attr = async (sel, name) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); return e ? e.getAttribute(${JSON.stringify(name)}) : null;})()`);
  const val = async (sel) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); return e ? e.value : null;})()`);
  const style = async (sel, prop) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); return e ? getComputedStyle(e)[${JSON.stringify(prop)}] : null;})()`);
  const click = async (sel) => {
    const r = await ev(`(function(){var el=document.querySelector(${JSON.stringify(sel)}); if(!el) return 'NOT_FOUND'; el.click(); return 'ok';})()`);
    ok(r === 'ok', 'click ' + sel, r);
    return r;
  };
  const type = async (sel, value) => {
    const r = await ev(`(function(){var el=document.querySelector(${JSON.stringify(sel)}); if(!el) return 'NOT_FOUND'; el.focus(); el.value=${JSON.stringify(value)}; el.dispatchEvent(new Event('input',{bubbles:true})); return 'ok';})()`);
    ok(r === 'ok', 'type ' + sel + ' = ' + JSON.stringify(value), r);
    return r;
  };
  const waitReady = async () => {
    for (let i = 0; i < 40; i++) {
      const st = await ev(`(function(){ if (document.querySelector('#welcome-host.on')) return 'welcome'; if (document.querySelector('#lock-host.on')) return 'lock'; if (document.querySelector('#stage .page')) return 'app'; return ''; })()`);
      if (st) return st;
      await wait(100);
    }
    return '';
  };
  const reload = async () => { await send('Page.reload'); await wait(350); return waitReady(); };
  const getDoc = () => ev(`new Promise(function(res){ var r=indexedDB.open('daftar-db',1); r.onsuccess=function(){ var db=r.result; var tx=db.transaction('kv','readonly'); var g=tx.objectStore('kv').get('state'); g.onsuccess=function(){ res(g.result); }; }; r.onerror=function(){ res(null); }; })`);
  const names = () => ev(`[].map.call(document.querySelectorAll('[data-act="open-person"] .t-title.ellipsis'), function(e){return e.textContent.trim();})`);
  const amounts = () => ev(`[].map.call(document.querySelectorAll('[data-act="open-person"] .t-title.num'), function(e){return e.textContent.trim();})`);
  const subs = () => ev(`[].map.call(document.querySelectorAll('[data-act="open-person"] .t-bodys'), function(e){return e.textContent.trim();})`);
  const pid = (name) => ev(`(function(){var els=[].slice.call(document.querySelectorAll('[data-act="open-person"]')); for (var i=0;i<els.length;i++){ if (els[i].querySelector('.t-title.ellipsis').textContent.trim()===${JSON.stringify(name)}) return els[i].dataset.id; } return null; })()`);
  const txsInfo = () => ev(`[].map.call(document.querySelectorAll('[data-act="edit-tx"]'), function(b){ var c=b.closest('.card'); var amt=c.querySelector('.t-title.num'); return { amount:amt.textContent.trim(), color:getComputedStyle(amt).color, sub:c.querySelector('.t-bodys').textContent.trim(), note:c.querySelector('p.t-body')?c.querySelector('p.t-body').textContent.trim():'' }; })`);
  const notesInfo = () => ev(`[].map.call(document.querySelectorAll('[data-act="delete-note"]'), function(b){ var c=b.closest('.card'); var pill=c.querySelector('.pill'); return { label:pill.textContent.trim(), date:c.querySelector('.t-bodys.num').textContent.trim(), text:c.querySelector('.t-body').textContent.trim(), bg:getComputedStyle(pill).backgroundColor }; })`);
  const barInfo = () => ev(`(function(){ var bar=document.querySelector('.bottom-bar'); if(!bar) return null; return { children:[].map.call(bar.children,function(c){return c.className;}), items:[].map.call(bar.querySelectorAll('.bar-item'), function(b){ return { label:b.querySelector('.t-labels').textContent.trim(), selected:b.classList.contains('selected'), icons:b.querySelectorAll('.ic svg').length, spans:b.querySelectorAll('span').length }; }) }; })()`);
  const summary = () => ev(`(function(){ var s=document.querySelector('.summary-card'); if(!s) return null; return { title:s.querySelector('.t-title').textContent.trim(), badge:s.querySelector('.pill').textContent.trim(), badgeBg:getComputedStyle(s.querySelector('.pill')).backgroundColor, amount:s.querySelector('.t-display').textContent.trim(), stats:[].map.call(s.querySelectorAll('.stat-box'), function(b){ return { label:b.querySelector('.t-labels').textContent.trim(), amount:b.querySelector('.t-title.num').textContent.trim() }; }) }; })()`);
  const modal = () => ev(`(function(){ var m=document.querySelector('.modal-card'); if(!m) return null; var w=document.createTreeWalker(m, NodeFilter.SHOW_TEXT); var out=[], n; while((n=w.nextNode())){ var t=n.nodeValue.replace(/\\s+/g,' ').trim(); if(t) out.push(t); } var h=m.querySelector('.t-hm'); return { title:h.textContent.trim(), sub:h.nextElementSibling.textContent.trim(), text:out.join(' ') }; })()`);
  const spaced = (sel) => ev(`(function(){ var root=document.querySelector(${JSON.stringify(sel)}); if(!root) return null; var w=document.createTreeWalker(root, NodeFilter.SHOW_TEXT); var out=[], n; while((n=w.nextNode())){ var t=n.nodeValue.replace(/\\s+/g,' ').trim(); if(t) out.push(t); } return out.join(' '); })()`);
  const overlayOpen = () => ev(`!!document.querySelector('.overlay-open, .scrim .modal-card')`);
  const errMsg = () => ev(`(function(){ var e=document.querySelector('.modal-card p[style*="primary"]'); return e ? e.textContent.trim() : null; })()`);
  const toast = () => txt('.toast-pill span:last-child');
  const closeExtraTargets = async () => {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const l = await r.json();
      for (const t of l) if (t.type === 'page' && t.id !== target.id) await fetch('http://127.0.0.1:' + PORT + '/json/close/' + t.id).catch(() => {});
    } catch (e) {}
  };
  const waitGone = async (sel, ms = 1500) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (!(await ev(`!!document.querySelector(${JSON.stringify(sel)})`))) return true; await wait(80); }
    return false;
  };

  /* ============================================================
     B. أول تشغيل: البيانات الابتدائية والواجهة حرف-بحرف
     ============================================================ */
  /* التطبيق يبدأ فارغاً — نزرع بيانات الاختبار (بنفس بنية النسخة القديمة + وسم seed:2) قبل فتحه */
  await send('Page.navigate', { url: new URL('tests/seed.html', APP_URL).href });
  for (let i = 0; i < 40; i++) { if (await ev('window.__seeded === true')) break; await wait(100); }
  await send('Page.navigate', { url: APP_URL });
  await wait(400); await waitReady(); await wait(500);

  section('B. أول تشغيل — البيانات الابتدائية والواجهة حرف-بحرف');
  eq('عنوان الصفحة', await ev('document.title'), 'دفتر حساباتي');
  eq('اتجاه الصفحة', await ev('document.documentElement.dir'), 'rtl');
  eq('لغة الصفحة', await ev('document.documentElement.lang'), 'ar');
  eq('اسم العلامة', await txt('.top-header .t-hl'), 'دفتر حساباتي');
  eq('عدد أيقونات الهيدر', await count('.top-header .cib'), 2);
  eq('وصف زر الملاحظات', await attr('.top-header .cib[data-tab="1"]', 'aria-label'), 'الملاحظات');
  eq('وصف زر الإعدادات', await attr('.top-header .cib[data-tab="2"]', 'aria-label'), 'الإعدادات');

  eq('بطاقة الملخص', await summary(), {
    title: 'إجمالي الحسابات', badge: 'صافي لك', badgeBg: 'rgb(33, 134, 91)', amount: '3,450 ر.ي',
    stats: [{ label: 'عندي له', amount: '4,350 ر.ي' }, { label: 'عنده لي', amount: '900 ر.ي' }]
  });

  eq('زر الإضافة الرئيسي', await txt('[data-act="add-account"]'), 'إضافة صفحة حساب جديدة');
  eq('عنوان القائمة', await txt('.list-header .t-hm'), 'صفحات الأشخاص');
  eq('عدّاد القائمة', await txt('.list-header .t-bodys'), '4 حسابات');
  eq('زر الترتيب', await txt('.sort-btn'), 'الأعلى');
  eq('ترتيب الحسابات تنازلياً بالاسم', await names(), ['سارة المنصور', 'أحمد العتيبي', 'نورة القحطاني', 'خالد الدوسري']);
  eq('ترتيب الحسابات تنازلياً بالمبلغ', await amounts(), ['2,100 ر.ي', '1,250 ر.ي', '1,000 ر.ي', '900 ر.ي']);
  eq('أوصاف الحسابات', await subs(), ['صافي الحساب: عندي له', 'صافي الحساب: عندي له', 'صافي الحساب: عندي له', 'صافي الحساب: عنده لي']);
  eq('لون مبلغ حساب دائن', await style('[data-id="1"] .t-title.num', 'color'), 'rgb(33, 134, 91)');
  eq('لون مبلغ حساب مدين', await style('[data-id="3"] .t-title.num', 'color'), 'rgb(215, 38, 56)');
  eq('أحرف الصور الرمزية', await ev(`[].map.call(document.querySelectorAll('.avatar'), function(e){return e.textContent;})`), ['س', 'أ', 'ن', 'خ']);
  eq('خلفية صورة حساب مدين', await style('[data-id="3"] .avatar', 'backgroundColor'), 'rgb(255, 237, 235)');
  eq('خلفية صورة حساب دائن', await style('[data-id="1"] .avatar', 'backgroundColor'), 'rgb(231, 245, 238)');
  eq('عنوان بطاقة أحمد', await txt('[data-id="1"] .t-title.ellipsis'), 'أحمد العتيبي');
  eq('وصف بطاقة أحمد', await txt('[data-id="1"] .t-bodys'), 'صافي الحساب: عندي له');
  eq('عدد حقول الإدخال السريع', await count('[data-bind$=".amount"]'), 4);
  eq('نص إرشادي للمبلغ', await attr('[data-bind="card.1.amount"]', 'placeholder'), 'المبلغ (ر.ي)');
  eq('نص إرشادي للملاحظة', await attr('[data-bind="card.1.note"]', 'placeholder'), 'الملاحظة (في إيش المبلغ؟)');
  const quickFields = await ev(`(function(){ var a=document.querySelector('[data-bind="card.1.amount"]').closest('.field'); var n=document.querySelector('[data-bind="card.1.note"]').closest('.field'); return { abg:getComputedStyle(a).backgroundColor, nbg:getComputedStyle(n).backgroundColor, ab:getComputedStyle(a).borderTopColor, nb:getComputedStyle(n).borderTopColor, ah:parseInt(getComputedStyle(a).minHeight), nh:parseInt(getComputedStyle(n).minHeight) }; })()`);
  eq('لون خلفية مربع المبلغ في بطاقة الحساب', quickFields.abg, 'rgb(231, 244, 236)');
  eq('لون خلفية مربع الملاحظة في بطاقة الحساب', quickFields.nbg, 'rgb(255, 240, 220)');
  ok(quickFields.abg !== quickFields.nbg, 'لون المبلغ مختلف عن لون الملاحظة في الرئيسية');
  eq('لون حد مربع المبلغ في الرئيسية', quickFields.ab, 'rgb(169, 214, 188)');
  eq('لون حد مربع الملاحظة في الرئيسية', quickFields.nb, 'rgb(239, 203, 154)');
  eq('حجم مربع المبلغ في الرئيسية', quickFields.ah, 52);
  eq('حجم مربع الملاحظة في الرئيسية', quickFields.nh, 46);
  eq('زر عندي له في البطاقة', await txt('[data-act="add-tx-quick"][data-id="1"][data-pos="1"]'), 'عندي له');
  eq('زر عنده لي في البطاقة', await txt('[data-act="add-tx-quick"][data-id="1"][data-pos="0"]'), 'عنده لي');
  eq('وصف زر حذف الحساب', await attr('[data-act="delete-person-prompt"][data-id="1"]', 'aria-label'), 'حذف صفحة أحمد العتيبي');

  /* الشريط السفلي: شريط عائم زجاجي مع مؤشر منزلق */
  eq('الشريط السفلي — البنية والعناصر', await barInfo(), {
    children: ['bb-row'],
    items: [
      { label: 'الرئيسية', selected: true, icons: 1, spans: 3 },
      { label: 'الملاحظات', selected: false, icons: 1, spans: 3 },
      { label: 'الإعدادات', selected: false, icons: 1, spans: 3 }
    ]
  });
  eq('ارتفاع الشريط', await style('.bb-row', 'height'), '64px');
  eq('لون تبويب مختار', await style('.bar-item.selected', 'color'), 'rgb(215, 38, 56)');
  eq('لون تبويب غير مختار', await style('.bar-item:not(.selected)', 'color'), 'rgb(93, 94, 96)');
  ok(await ev(`(function(){ var r=document.querySelector('.bb-row'); var s=getComputedStyle(r); return parseFloat(s.borderTopLeftRadius) >= 20 && s.borderTopStyle === 'solid'; })()`), 'الشريط عائم بحواف دائرية وحد مرئي');
  ok(await ev(`(function(){ var b=document.querySelector('.bar-item.selected .bb-ic'); return !!b && b.querySelectorAll('svg').length === 1; })()`), 'أيقونة التبويب المختار داخل حاوية bb-ic');
  eq('مؤشر الشريط موجود', await count('.bottom-bar .bb-ind'), 1);
  eq('مؤشر الشريط عند التبويب الأول', await ev(`document.querySelector('.bb-ind').style.getPropertyValue('--i')`), '0');
  eq('أيقونات التبويبات: المختار ممتلئ وغير المختار مفرّغ', await ev(`[].map.call(document.querySelectorAll('.bar-item .ic path'), function(p){ return p.getAttribute('d').slice(0,14); })`), ['M10 20v-6h4v6h', 'M15 2H5c-1.1 0', ICONS_SETTINGS_HEAD]);

  /* تفاعل الضغط على الشريط السفلي */
  await ev(`(function(){var b=document.querySelector('.bar-item[data-tab="1"]'); b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); return 1;})()`);
  ok(await ev(`document.querySelector('.bar-item[data-tab="1"]').classList.contains('pressing')`), 'عنصر الشريط يضغط (pressing) عند pointerdown');
  await ev(`window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))`);
  ok(await ev(`!document.querySelector('.bar-item.pressing')`), 'يعود لحالته عند pointerup');
  eq('لا توجد عناصر إضافية في الشريط', await count('.bottom-bar .bar-item, .bottom-bar button'), 3);
  await shot('bar-home');

  /* ============================================================
     C. التنقل: الصفحات، الرجوع، التبويبات، Escape
     ============================================================ */
  section('C. التنقل والرجوع (المتصفح + زر الرجوع + Escape)');

  await click('[data-act="open-person"][data-id="1"]');
  await wait(500);
  eq('فتح صفحة الشخص', await txt('.detail-header .t-hm'), 'أحمد العتيبي');
  eq('وصف الشخص', await txt('.detail-header .t-bodys'), 'صديق العمل — حساب شخصي');
  eq('لا يوجد شريط سفلي في صفحة الشخص', await count('.bottom-bar'), 0);
  eq('عنوان ملخص الشخص', await txt('.summary-card .t-title'), 'إجمالي حساب الشخص');
  eq('شارة ملخص الشخص', await txt('.summary-card .pill'), 'صافي لك');
  eq('مبلغ ملخص الشخص', await txt('.summary-card .t-display'), '1,250 ر.ي');
  eq('إجماليات الشخص', await ev(`[].map.call(document.querySelectorAll('.person-page .card.grow'), function(c){return c.querySelector('.t-labels').textContent.trim()+'='+c.querySelector('.t-hm').textContent.trim();})`), ['إجمالي عندي له=1,750 ر.ي', 'إجمالي عنده لي=500 ر.ي']);
  ok(!(await ev(`!!document.querySelector('[data-act=\"settle\"]')`)), 'زر التسوية حُذف نهائياً من صفحة الشخص');
  eq('وصف زر العودة', await attr('[data-act="back"]', 'aria-label'), 'العودة للرئيسية');
  eq('وصف زر التصدير', await attr('[data-act="export-prompt"]', 'aria-label'), 'تصدير كشف حساب الشخص');
  eq('وصف زر التعديل', await attr('[data-act="edit-person"]', 'aria-label'), 'تعديل اسم الحساب');
  eq('سجل الحركات', await txt('.list-header .t-hm'), 'سجل الحركات');
  eq('عداد الحركات', await txt('.list-header .t-bodys'), '3 حركات');
  eq('حركات أحمد', await txsInfo(), [
    { amount: '+ 1,000 ر.ي', color: 'rgb(33, 134, 91)', sub: 'عندي له • 15 ديسمبر 2026', note: 'سلفة لتجديد عقد الإيجار' },
    { amount: '- 500 ر.ي', color: 'rgb(215, 38, 56)', sub: 'عنده لي • 10 ديسمبر 2026', note: 'دفع قيمة فواتير مشتركة' },
    { amount: '+ 750 ر.ي', color: 'rgb(33, 134, 91)', sub: 'عندي له • 02 ديسمبر 2026', note: 'حجز تذاكر السفر' }
  ]);
  eq('حقول الإدخال في صفحة الشخص', await ev(`[].map.call(document.querySelectorAll('#pane-person .field'), function(f){ return f.querySelector('input').placeholder; })`), ['0.00', 'مثال: سلفة نقدية، تسديد جزء...']);
  eq('لاحقة العملة في حقل المبلغ', await txt('#pane-person .field .trailing'), 'ر.ي');

  /* رجوع المتصفح */
  await ev('history.back()'); await wait(550);
  eq('رجوع المتصفح يعيد الرئيسية', await count('.main-page'), 1);
  eq('بطاقات الرئيسية بعد الرجوع', await count('[data-act="open-person"]'), 4);

  /* زر الرجوع داخل الصفحة */
  await click('[data-act="open-person"][data-id="1"]'); await wait(450);
  await click('[data-act="back"]'); await wait(550);
  eq('زر الرجوع يعيد الرئيسية', await count('.main-page'), 1);

  /* Escape: نافذة منبثقة ثم صفحة ثم تبويب */
  await click('[data-act="open-person"][data-id="1"]'); await wait(450);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await wait(550);
  eq('Escape في صفحة الشخص يعود للرئيسية', await count('.main-page'), 1);
  await click('[data-act="add-account"]'); await wait(300);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await wait(350);
  ok(await waitGone('.modal-card'), 'Escape يغلق النافذة المنبثقة');

  /* تبويبات + رجوع المتصفح */
  await click('.bar-item[data-tab="1"]'); await wait(80);
  eq('المؤشر ينتقل إلى التبويب الثاني', await ev(`document.querySelector('.bb-ind').style.getPropertyValue('--i')`), '1');
  ok(await ev(`document.querySelector('.bb-ind').classList.contains('sheen')`), 'تأثير لمعان يعمل عند تغيير التبويب');
  ok(await ev(`(function(){ var t=getComputedStyle(document.querySelector('.bb-ind')).transform; return t && t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)'; })()`), 'المؤشر يتحرك فعلياً (transform) بعد التبديل');
  await wait(500);
  eq('تبويب الملاحظات مفعّل', await ev(`document.querySelector('.bar-item.selected .t-labels').textContent`), 'الملاحظات');
  eq('أيقونة التبويب المختار ممتلئة', await ev(`document.querySelector('.bar-item.selected .ic path').getAttribute('d').slice(0,14)`), 'M15 2H5c-1.1 0');
  eq('أيقونة التبويب السابق عادت مفرّغة', await ev(`document.querySelector('.bar-item[data-tab="0"] .ic path').getAttribute('d').slice(0,14)`), 'M12 5.69l5 4.5');
  eq('عدد عناصر الشريط بعد التبديل (لم يُعد بناؤه)', await count('.bottom-bar .bar-item'), 3);
  await click('.bar-item[data-tab="2"]'); await wait(500);
  eq('المؤشر ينتقل إلى التبويب الثالث', await ev(`document.querySelector('.bb-ind').style.getPropertyValue('--i')`), '2');
  eq('تبويب الإعدادات مفعّل', await ev(`document.querySelector('.bar-item.selected .t-labels').textContent`), 'الإعدادات');
  await shot('bar-settings');
  await ev('history.back()'); await wait(550);
  eq('رجوع من الإعدادات إلى الملاحظات', await ev(`document.querySelector('.bar-item.selected .t-labels').textContent`), 'الملاحظات');
  await ev('history.back()'); await wait(550);
  eq('رجوع من الملاحظات إلى الرئيسية', await ev(`document.querySelector('.bar-item.selected .t-labels').textContent`), 'الرئيسية');
  await click('.bar-item[data-tab="2"]'); await wait(500);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await wait(550);
  eq('Escape في تبويب يعيد للرئيسية', await ev(`document.querySelector('.bar-item.selected .t-labels').textContent`), 'الرئيسية');

  /* رجوع المتصفح والنافذة مفتوحة: يغلق النافذة فقط */
  await click('[data-act="open-person"][data-id="1"]'); await wait(450);
  await click('[data-act="export-prompt"]'); await wait(350);
  ok(await ev(`!!document.querySelector('.modal-card')`), 'نافذة التصدير مفتوحة');
  await ev('history.back()'); await wait(500);
  ok(await waitGone('.modal-card'), 'رجوع المتصفح يغلق النافذة المنبثقة أولاً');
  eq('يبقى في صفحة الشخص', await txt('.detail-header .t-hm'), 'أحمد العتيبي');
  await ev('history.back()'); await wait(550);
  eq('ثم رجوع آخر يعيد الرئيسية', await count('.main-page'), 1);

  /* ============================================================
     D. إضافة حساب جديد
     ============================================================ */
  section('D. إضافة حساب جديد — نصوص، تحقق، حفظ');

  await click('[data-act="add-account"]'); await wait(350);
  eq('نافذة إضافة حساب', await modal(), { title: 'إضافة حساب جديد', sub: 'أنشئ صفحة مستقلة لتسجيل الحركات مع هذا الشخص.', text: 'إضافة حساب جديد أنشئ صفحة مستقلة لتسجيل الحركات مع هذا الشخص. اسم الشخص ملاحظات (اختياري) إلغاء إنشاء الصفحة' });
  eq('حقل اسم الشخص', await attr('[data-bind="acc.name"]', 'placeholder'), 'مثال: محمد العبدالله');
  eq('حقل ملاحظات الحساب', await attr('[data-bind="acc.note"]', 'placeholder'), 'رقم الهاتف أو وصف مختصر للحساب...');
  eq('وسم حقل الاسم', await ev(`document.querySelector('[data-bind="acc.name"]').closest('.col').querySelector('.t-label').textContent`), 'اسم الشخص');
  eq('وسم حقل الملاحظات', await ev(`document.querySelector('[data-bind="acc.note"]').closest('.col').querySelector('.t-label').textContent`), 'ملاحظات (اختياري)');
  eq('زر إلغاء', await txt('.modal-card [data-act="close-overlay"]:not(.cib)'), 'إلغاء');
  eq('زر إنشاء الصفحة', await txt('.modal-card [data-act="save-account"]'), 'إنشاء الصفحة');
  eq('وصف زر إغلاق النافذة', await attr('.modal-card .cib', 'aria-label'), 'إغلاق');

  /* اسم فارغ / مسافات فقط لا ينشئ حساباً */
  await click('[data-act="save-account"]'); await wait(250);
  ok(await ev(`!!document.querySelector('.modal-card')`), 'اسم فارغ: النافذة تبقى مفتوحة');
  await type('[data-bind="acc.name"]', '   ');
  await click('[data-act="save-account"]'); await wait(250);
  ok(await ev(`!!document.querySelector('.modal-card')`), 'اسم مسافات فقط: لا يُنشأ حساب');
  eq('لم يتغير عدد الحسابات', await count('[data-act="open-person"]'), 4);

  /* إنشاء فعلي مع قصّ المسافات */
  await type('[data-bind="acc.name"]', '  محمد العبدالله  ');
  await type('[data-bind="acc.note"]', '   ');
  await click('[data-act="save-account"]'); await wait(500);
  ok(await waitGone('.modal-card'), 'النافذة تُغلق بعد الإنشاء');
  eq('عدد الحسابات 5', await count('[data-act="open-person"]'), 5);
  eq('عدّاد القائمة 5', await txt('.list-header .t-bodys'), '5 حسابات');
  const mohId = await pid('محمد العبدالله');
  ok(!!mohId, 'الحساب الجديد باسم مقصوص من المسافات');
  eq('وصف افتراضي للحساب الجديد', await txt(`[data-act="open-person"][data-id="${mohId}"] .t-bodys`), 'صافي الحساب: متوازن');
  eq('رصيد صفري للحساب الجديد', await txt(`[data-act="open-person"][data-id="${mohId}"] .t-title.num`), '0 ر.ي');
  eq('لون الرصيد الصفري', await style(`[data-act="open-person"][data-id="${mohId}"] .t-title.num`, 'color'), 'rgb(93, 94, 96)');

  /* إلغاء بزر إلغاء */
  await click('[data-act="add-account"]'); await wait(300);
  await type('[data-bind="acc.name"]', 'سلمى');
  await click('.modal-card [data-act="close-overlay"]:not(.cib)'); await wait(350);
  ok(await waitGone('.modal-card'), 'زر إلغاء يغلق النافذة');
  eq('الإلغاء لا يضيف حساباً', await count('[data-act="open-person"]'), 5);

  /* إغلاق بالنقر على التعتيم */
  await click('[data-act="add-account"]'); await wait(300);
  await ev(`(function(){var s=document.querySelector('.scrim'); s.dispatchEvent(new MouseEvent('click',{bubbles:true})); return 1;})()`); await wait(350);
  ok(await waitGone('.modal-card'), 'النقر على التعتيم يغلق النافذة');

  /* إنشاء مع وصف */
  await click('[data-act="add-account"]'); await wait(300);
  await type('[data-bind="acc.name"]', 'سلمى');
  await type('[data-bind="acc.note"]', '  جارة  ');
  await click('[data-act="save-account"]'); await wait(500);
  const salId = await pid('سلمى');
  ok(!!salId, 'إنشاء حساب «سلمى»');
  await click(`[data-act="open-person"][data-id="${salId}"]`); await wait(500);
  eq('اسم حساب سلمى في الصفحة', await txt('.detail-header .t-hm'), 'سلمى');
  eq('وصف حساب سلمى مقصوص من المسافات', await txt('.detail-header .t-bodys'), 'جارة');
  eq('حالة فارغة لسجل الحركات', await ev(`(function(){var c=document.querySelector('#pane-person .card[style*="padding:24px"]'); return c ? c.querySelector('.t-hm').textContent + ' | ' + c.querySelector('.t-body').textContent : null;})()`), 'لا توجد حركات مالية | أدخل المبلغ في الأعلى واختر «عندي له» أو «عنده لي» لتسجيل أول حركة.');
  ok(!(await ev(`!!document.querySelector('[data-act="settle"]')`)), 'لا يظهر زر التسوية عندما الرصيد صفر');
  await click('[data-act="back"]'); await wait(550);

  /* ============================================================
     E. الإدخال السريع من الرئيسية + التنسيق + الترتيب
     ============================================================ */
  section('E. الإدخال السريع من الرئيسية — تحقق، تنسيق الأرقام، الترتيب');

  const cardAmt = `[data-bind="card.${mohId}.amount"]`;
  const cardNote = `[data-bind="card.${mohId}.note"]`;
  const qAddPos = `[data-act="add-tx-quick"][data-id="${mohId}"][data-pos="1"]`;
  const qAddNeg = `[data-act="add-tx-quick"][data-id="${mohId}"][data-pos="0"]`;

  /* تصفية الحروف */
  await type(cardAmt, 'abc12x');
  eq('حقل المبلغ يرشّح الحروف', await val(cardAmt), '12');
  /* قيم غير صالحة لا تفعل شيئاً */
  for (const bad of ['0', '0.0', '.', '12.3.4', '']) {
    await type(cardAmt, bad);
    await click(qAddPos); await wait(150);
    eq('مبلغ غير صالح "' + bad + '" لا يضيف حركة', await txt(`[data-act="open-person"][data-id="${mohId}"] .t-title.num`), '0 ر.ي');
  }
  await type(cardAmt, '12.3.4');
  ok((await val(cardAmt)) === '12.3.4', 'الحقل يقبل النقاط كما هو (التحقق عند الإرسال)');

  /* إضافة موجبة مع تنسيق */
  await type(cardAmt, '250');
  await type(cardNote, '  قهوة  ');
  await click(qAddPos); await wait(400);
  eq('إشعار الإضافة السريعة', await toast(), 'تمت إضافة 250 ر.ي لحساب محمد العبدالله');
  eq('الرصيد بعد +250', await txt(`[data-act="open-person"][data-id="${mohId}"] .t-title.num`), '250 ر.ي');
  eq('وصف الحساب بعد +250', await txt(`[data-act="open-person"][data-id="${mohId}"] .t-bodys`), 'صافي الحساب: عندي له');
  eq('لون الرصيد الموجب', await style(`[data-act="open-person"][data-id="${mohId}"] .t-title.num`, 'color'), 'rgb(33, 134, 91)');
  eq('تفريغ حقل المبلغ بعد الإضافة', await val(cardAmt), '');
  eq('تفريغ حقل الملاحظة بعد الإضافة', await val(cardNote), '');
  eq('الملخص بعد +250', await summary(), {
    title: 'إجمالي الحسابات', badge: 'صافي لك', badgeBg: 'rgb(33, 134, 91)', amount: '3,700 ر.ي',
    stats: [{ label: 'عندي له', amount: '4,600 ر.ي' }, { label: 'عنده لي', amount: '900 ر.ي' }]
  });

  /* إضافة سالبة ثم سالبة أكبر (كسر الصفر) */
  await type(cardAmt, '100'); await click(qAddNeg); await wait(400);
  eq('الرصيد بعد -100', await txt(`[data-act="open-person"][data-id="${mohId}"] .t-title.num`), '150 ر.ي');
  await type(cardAmt, '200'); await click(qAddNeg); await wait(400);
  eq('الرصيد بعد -200 (سالب)', await txt(`[data-act="open-person"][data-id="${mohId}"] .t-title.num`), '50 ر.ي');
  eq('وصف الحساب بعد السالب', await txt(`[data-act="open-person"][data-id="${mohId}"] .t-bodys`), 'صافي الحساب: عنده لي');
  eq('لون الرصيد السالب', await style(`[data-act="open-person"][data-id="${mohId}"] .t-title.num`, 'color'), 'rgb(215, 38, 56)');
  eq('خلفية الصورة الرمزية بعد السالب', await style(`[data-act="open-person"][data-id="${mohId}"] .avatar`, 'backgroundColor'), 'rgb(255, 237, 235)');
  eq('حرف الصورة الرمزية لمحمد', await txt(`[data-act="open-person"][data-id="${mohId}"] .avatar`), 'م');
  eq('الملخص بعد السالب', await summary(), {
    title: 'إجمالي الحسابات', badge: 'صافي لك', badgeBg: 'rgb(33, 134, 91)', amount: '3,400 ر.ي',
    stats: [{ label: 'عندي له', amount: '4,350 ر.ي' }, { label: 'عنده لي', amount: '950 ر.ي' }]
  });

  /* الترتيب */
  eq('ترتيب تنازلي', await names(), ['سارة المنصور', 'أحمد العتيبي', 'نورة القحطاني', 'سلمى', 'محمد العبدالله', 'خالد الدوسري']);
  await click('[data-act="sort"]'); await wait(350);
  eq('نص زر الترتيب بعد التبديل', await txt('.sort-btn'), 'الأقل');
  eq('ترتيب تصاعدي', await names(), ['خالد الدوسري', 'محمد العبدالله', 'سلمى', 'نورة القحطاني', 'أحمد العتيبي', 'سارة المنصور']);
  await click('[data-act="sort"]'); await wait(350);
  eq('نص زر الترتيب رجع', await txt('.sort-btn'), 'الأعلى');
  eq('ترتيب تنازلي مجدداً', await names(), ['سارة المنصور', 'أحمد العتيبي', 'نورة القحطاني', 'سلمى', 'محمد العبدالله', 'خالد الدوسري']);

  /* تنسيق الأرقام العشرية والكبيرة عبر الإشعار */
  await type(cardAmt, '1234.5'); await click(qAddPos); await wait(350);
  eq('إشعار تنسيق 1234.5', await toast(), 'تمت إضافة 1,234.5 ر.ي لحساب محمد العبدالله');
  await type(cardAmt, '1000.00'); await click(qAddPos); await wait(350);
  eq('إشعار تنسيق 1000.00', await toast(), 'تمت إضافة 1,000 ر.ي لحساب محمد العبدالله');
  await type(cardAmt, '.5'); await click(qAddPos); await wait(350);
  eq('إشعار تنسيق .5', await toast(), 'تمت إضافة 0.5 ر.ي لحساب محمد العبدالله');
  await type(cardAmt, '1234567.89'); await click(qAddNeg); await wait(350);
  eq('إشعار تنسيق 1234567.89', await toast(), 'تمت إضافة 1,234,567.89 ر.ي لحساب محمد العبدالله');

  /* ============================================================
     F. صفحة الشخص: حركات، تعديل، حذف، تعديل بيانات، تصدير
     ============================================================ */
  section('F. صفحة الشخص — الحركات، التعديل، الحذف، البيانات، التصدير');

  await click(`[data-act="open-person"][data-id="${mohId}"]`); await wait(550);
  /* رصيد محمد: موجب 250+1234.5+1000+0.5 = 2,485 | سالب 100+200+1234567.89 = 1,234,867.89 | الصافي -1,232,382.89 */
  eq('ملخص محمد', await summary(), {
    title: 'إجمالي حساب الشخص', badge: 'صافي عليك', badgeBg: 'rgb(215, 38, 56)', amount: '1,232,382.89 ر.ي',
    stats: []
  });
  eq('إجماليات محمد', await ev(`[].map.call(document.querySelectorAll('.person-page .card.grow'), function(c){return c.querySelector('.t-labels').textContent.trim()+'='+c.querySelector('.t-hm').textContent.trim();})`), ['إجمالي عندي له=2,485 ر.ي', 'إجمالي عنده لي=1,234,867.89 ر.ي']);
  ok(!(await ev(`!!document.querySelector('[data-act=\"settle\"]')`)), 'لا يوجد زر تسوية (حُذف نهائياً)');
  eq('عدد الحركات', await txt('.list-header .t-bodys'), '7 حركات');

  /* نبدأ صفحة نظيفة لمحمد: نحذف حركاته الكبيرة عبر الواجهة؟ نستخدم حساباً جديداً أنسب */
  await click('[data-act="back"]'); await wait(550);
  await click('[data-act="add-account"]'); await wait(300);
  await type('[data-bind="acc.name"]', 'حساب الاختبار'); await type('[data-bind="acc.note"]', 'للاختبار فقط');
  await click('[data-act="save-account"]'); await wait(450);
  const tId = await pid('حساب الاختبار');
  await click(`[data-act="open-person"][data-id="${tId}"]`); await wait(550);
  eq('حساب الاختبار افتُتح', await txt('.detail-header .t-hm'), 'حساب الاختبار');
  eq('لا زر تسوية عند الصفر', await count('[data-act="settle"]'), 0);

  /* إضافة من صفحة الشخص */
  await click('[data-act="add-tx"][data-pos="1"]'); await wait(200);
  ok(!(await ev(`!!document.querySelector('.banner')`)), 'مبلغ فارغ: لا إشعار نجاح');
  await type('[data-bind="detail.amount"]', 'abc');
  eq('حقل مبلغ التفاصيل يرشّح الحروف', await val('[data-bind="detail.amount"]'), '');
  await type('[data-bind="detail.amount"]', '0'); await click('[data-act="add-tx"][data-pos="1"]'); await wait(200);
  eq('مبلغ صفر: لا حركة', await count('[data-act="edit-tx"]'), 0);
  await type('[data-bind="detail.amount"]', '75.5');
  await type('[data-bind="detail.note"]', '  سداد  ');
  await click('[data-act="add-tx"][data-pos="1"]'); await wait(450);
  eq('إشعار نجاح الحركة', await txt('.banner .t-body'), 'تم تسجيل الحركة بنجاح');
  eq('تفريغ حقول الإدخال', await ev(`[document.querySelector('[data-bind="detail.amount"]').value, document.querySelector('[data-bind="detail.note"]').value]`), ['', '']);
  eq('حركة جديدة', await txsInfo(), [{ amount: '+ 75.5 ر.ي', color: 'rgb(33, 134, 91)', sub: 'عندي له • 20 ديسمبر 2026', note: 'سداد' }]);
  eq('عداد الحركات 1', await txt('.list-header .t-bodys'), '1 حركات');
  eq('ملخص بعد +75.5', await txt('.summary-card .t-display'), '75.5 ر.ي');
  eq('شارة ملخص بعد +75.5', await txt('.summary-card .pill'), 'صافي لك');
  ok(!(await ev(`!!document.querySelector('[data-act=\"settle\"]')`)), 'لا يظهر زر تسوية بعد إضافة حركة');

  /* إغلاق الإشعار الأخضر */
  await click('[data-act="close-banner"]'); await wait(450);
  ok(!(await ev(`!!document.querySelector('.banner')`)), 'زر إغلاق الإشعار الأخضر يزيله');

  /* إضافة حركة سالبة بتاريخ محدد عبر نافذة التعديل */
  await type('[data-bind="detail.amount"]', '25.5'); await click('[data-act="add-tx"][data-pos="0"]'); await wait(450);
  eq('حركتان الآن', await txsInfo(), [
    { amount: '- 25.5 ر.ي', color: 'rgb(215, 38, 56)', sub: 'عنده لي • 20 ديسمبر 2026', note: '' },
    { amount: '+ 75.5 ر.ي', color: 'rgb(33, 134, 91)', sub: 'عندي له • 20 ديسمبر 2026', note: 'سداد' }
  ]);
  eq('رصيد 50', await txt('.summary-card .t-display'), '50 ر.ي');
  await click('[data-act="close-banner"]'); await wait(450);

  /* تعديل الحركة الأولى (-25.5) */
  await click('[data-act="edit-tx"]'); await wait(350);
  eq('نافذة تعديل الحركة', await modal(), { title: 'تفاصيل وتعديل الحركة', sub: 'عدّل البيانات المطلوبة أو احذف الحركة.', text: 'تفاصيل وتعديل الحركة عدّل البيانات المطلوبة أو احذف الحركة. المبلغ ر.ي نوع الحركة عندي له عنده لي التاريخ الملاحظات حفظ التغييرات حذف الحركة' });
  eq('قيمة المبلغ في التعديل', await val('[data-bind="tx.amount"]'), '25.5');
  eq('قيمة التاريخ في التعديل', await val('[data-bind="tx.date"]'), '2026-12-20');
  eq('التاريخ بصيغة ISO', await attr('[data-bind="tx.date"]', 'placeholder'), 'yyyy-MM-dd');
  eq('خلفية النوع المختار (عنده لي)', await style('.modal-card [data-act="toggle-type"][data-pos="0"]', 'backgroundColor'), 'rgb(215, 38, 56)');
  eq('خلفية النوع غير المختار', await style('.modal-card [data-act="toggle-type"][data-pos="1"]', 'backgroundColor'), 'rgb(240, 240, 242)');
  /* مبلغ غير صالح في التعديل: لا يُغلق */
  await type('[data-bind="tx.amount"]', '');
  await click('[data-act="save-tx"]'); await wait(250);
  ok(await ev(`!!document.querySelector('.modal-card')`), 'حفظ بمبلغ فارغ لا يغلق النافذة');
  /* تبديل النوع إلى «عندي له» وتغيير التاريخ والملاحظة */
  await click('.modal-card [data-act="toggle-type"][data-pos="1"]'); await wait(250);
  eq('بعد التبديل: خلفية عندي له', await style('.modal-card [data-act="toggle-type"][data-pos="1"]', 'backgroundColor'), 'rgb(33, 134, 91)');
  eq('بعد التبديل: خلفية عنده لي', await style('.modal-card [data-act="toggle-type"][data-pos="0"]', 'backgroundColor'), 'rgb(240, 240, 242)');
  eq('القيمة محفوظة بعد التبديل', await val('[data-bind="tx.amount"]'), '');
  await type('[data-bind="tx.amount"]', '125');
  await type('[data-bind="tx.date"]', '2026-11-03');
  await type('[data-bind="tx.note"]', '  تعديل  ');
  await click('[data-act="save-tx"]'); await wait(450);
  ok(await waitGone('.modal-card'), 'حفظ التعديل يغلق النافذة');
  eq('الحركة بعد التعديل', (await txsInfo())[0], { amount: '+ 125 ر.ي', color: 'rgb(33, 134, 91)', sub: 'عندي له • 03 نوفمبر 2026', note: 'تعديل' });
  eq('اسم الشهر العربي', (await txsInfo())[0].sub.includes('نوفمبر'), true);
  eq('رصيد 200.5', await txt('.summary-card .t-display'), '200.5 ر.ي');
  eq('شارة ملخص بعد التعديل', await txt('.summary-card .pill'), 'صافي لك');
  eq('إجمالي عندي له بعد التعديل', await ev(`document.querySelectorAll('.person-page .card.grow .t-hm')[0].textContent`), '200.5 ر.ي');
  eq('إجمالي عنده لي بعد التعديل', await ev(`document.querySelectorAll('.person-page .card.grow .t-hm')[1].textContent`), '0 ر.ي');

  /* تاريخ غير صالح يرجع لتاريخ اليوم */
  await click('[data-act="edit-tx"]'); await wait(300);
  await type('[data-bind="tx.date"]', 'not-a-date');
  await type('[data-bind="tx.note"]', 'تاريخ خاطئ');
  await click('[data-act="save-tx"]'); await wait(450);
  eq('تاريخ غير صالح → اليوم', (await txsInfo())[0].sub, 'عندي له • 20 ديسمبر 2026');

  /* حذف حركة: إلغاء ثم تأكيد */
  await click('[data-act="delete-tx-prompt"]'); await wait(350);
  eq('نافذة تأكيد الحذف', await modal(), { title: 'تأكيد الحذف', sub: 'إجراء لا يمكن التراجع عنه', text: 'تأكيد الحذف إجراء لا يمكن التراجع عنه هل أنت متأكد من حذف هذه الحركة المالية؟ + 125 ر.ي (عندي له) • تاريخ خاطئ إلغاء حذف نهائياً' });
  await click('.modal-card [data-act="close-overlay"]:not(.cib)'); await wait(350);
  ok(await waitGone('.modal-card'), 'إلغاء حذف الحركة');
  eq('لم تُحذف الحركة', await count('[data-act="edit-tx"]'), 2);
  await click('[data-act="delete-tx-prompt"]'); await wait(300);
  await click('[data-act="delete-tx-confirm"]'); await wait(450);
  ok(await waitGone('.modal-card'), 'تأكيد الحذف يغلق النافذة');
  eq('بعد الحذف: حركة واحدة', await txsInfo(), [{ amount: '+ 75.5 ر.ي', color: 'rgb(33, 134, 91)', sub: 'عندي له • 20 ديسمبر 2026', note: 'سداد' }]);
  eq('رصيد 75.5', await txt('.summary-card .t-display'), '75.5 ر.ي');

  /* حذف من داخل نافذة التعديل */
  await type('[data-bind="detail.amount"]', '10'); await click('[data-act="add-tx"][data-pos="0"]'); await wait(450);
  await click('[data-act="close-banner"]'); await wait(400);
  await click('[data-act="edit-tx"]'); await wait(300);
  await click('.modal-card [data-act="delete-tx-prompt"]'); await wait(350);
  eq('التحويل إلى تأكيد الحذف', await txt('.modal-card .t-hm'), 'تأكيد الحذف');
  includes('تفاصيل الحركة في التأكيد', await modal().then(m => m.text), '- 10 ر.ي (عنده لي)');
  await click('[data-act="delete-tx-confirm"]'); await wait(450);
  eq('بقيت حركة واحدة', await count('[data-act="edit-tx"]'), 1);

  /* زر التسوية حُذف نهائياً — نُسجّل الحركات المعادلة يدوياً عبر الواجهة */
  ok(!(await ev(`!!document.querySelector('[data-act="settle"]')`)), 'لا يوجد زر تسوية مع رصيد موجب');
  await type('[data-bind="detail.amount"]', '75.5'); await type('[data-bind="detail.note"]', 'تسوية الحساب');
  await click('[data-act="add-tx"][data-pos="0"]'); await wait(450);
  await click('[data-act="close-banner"]'); await wait(400);
  eq('الرصيد صفر بعد تسوية يدوية', await txt('.summary-card .t-display'), '0 ر.ي');
  ok(!(await ev(`!!document.querySelector('[data-act="settle"]')`)), 'لا يظهر زر تسوية بعد التصفير');

  /* تسوية رصيد سالب يدوياً: -30 ثم +30 */
  await type('[data-bind="detail.amount"]', '30'); await type('[data-bind="detail.note"]', 'سداد جزئي');
  await click('[data-act="add-tx"][data-pos="0"]'); await wait(450);
  await click('[data-act="close-banner"]'); await wait(400);
  eq('رصيد سالب 30', await txt('.summary-card .t-display'), '30 ر.ي');
  await type('[data-bind="detail.amount"]', '30'); await type('[data-bind="detail.note"]', 'تسوية الحساب');
  await click('[data-act="add-tx"][data-pos="1"]'); await wait(450);
  await click('[data-act="close-banner"]'); await wait(450);
  eq('حركة التسوية اليدوية', (await txsInfo())[0], { amount: '+ 30 ر.ي', color: 'rgb(33, 134, 91)', sub: 'عندي له • 20 ديسمبر 2026', note: 'تسوية الحساب' });
  eq('الرصيد صفر بعد تسوية السالب', await txt('.summary-card .t-display'), '0 ر.ي');
  ok(!(await ev(`!!document.querySelector('[data-act="settle"]')`)), 'لا يوجد زر تسوية مع رصيد سالب');

  /* ألوان خلفيات حقول الإدخال وبطاقات الحركات */
  const fieldBgs = await ev(`(function(){ var a=document.querySelector('[data-bind="detail.amount"]').closest('.field'); var n=document.querySelector('[data-bind="detail.note"]').closest('.field'); return [getComputedStyle(a).backgroundColor, getComputedStyle(n).backgroundColor, getComputedStyle(a).borderTopColor, getComputedStyle(n).borderTopColor]; })()`);
  eq('لون خلفية مربع المبلغ', fieldBgs[0], 'rgb(231, 244, 236)');
  eq('لون خلفية مربع الملاحظة (مختلف)', fieldBgs[1], 'rgb(255, 240, 220)');
  ok(fieldBgs[0] !== fieldBgs[1], 'لون المبلغ مختلف عن لون الملاحظة');
  const fieldSizes = await ev("(function(){ var a=document.querySelector('[data-bind=\"detail.amount\"]').closest('.field'); var n=document.querySelector('[data-bind=\"detail.note\"]').closest('.field'); return [parseInt(getComputedStyle(a).minHeight), parseInt(getComputedStyle(n).minHeight)]; })()");
  eq('حجم مربع المبلغ', fieldSizes[0], 72);
  eq('حجم مربع الملاحظة', fieldSizes[1], 60);
  eq('لون حد مربع المبلغ', fieldBgs[2], 'rgb(169, 214, 188)');
  eq('لون حد مربع الملاحظة', fieldBgs[3], 'rgb(239, 203, 154)');
  const txBgs = await ev(`[].map.call(document.querySelectorAll('.tx-card'), function(c){ return [c.className, getComputedStyle(c).backgroundColor, getComputedStyle(c).borderTopColor]; })`);
  eq('عدد بطاقات الحركات الملونة', txBgs.length, 4);
  eq('خلفية حركة موجبة', txBgs[0][1], 'rgb(241, 249, 245)');
  eq('حد حركة موجبة', txBgs[0][2], 'rgb(203, 229, 215)');
  eq('خلفية حركة سالبة', txBgs[1][1], 'rgb(255, 243, 242)');
  eq('حد حركة سالبة', txBgs[1][2], 'rgb(245, 211, 208)');
  ok(txBgs[0][1] !== txBgs[1][1], 'ألوان خلفيات الحركات تختلف حسب النوع');
  await shot('person-tx-colors');

  /* تعديل بيانات الحساب */
  await click('[data-act="edit-person"]'); await wait(350);
  eq('نافذة تعديل البيانات', await modal(), { title: 'تعديل بيانات الحساب', sub: 'غيّر اسم الشخص أو وصف الحساب.', text: 'تعديل بيانات الحساب غيّر اسم الشخص أو وصف الحساب. اسم الشخص الوصف (اختياري) إلغاء حفظ التعديلات' });
  eq('الاسم مُعبأ مسبقاً', await val('[data-bind="rename.name"]'), 'حساب الاختبار');
  eq('الوصف مُعبأ مسبقاً', await val('[data-bind="rename.subtitle"]'), 'للاختبار فقط');
  eq('نص إرشادي للوصف', await attr('[data-bind="rename.subtitle"]', 'placeholder'), 'مثال: صديق العمل — حساب شخصي');
  await type('[data-bind="rename.name"]', '   ');
  await click('[data-act="save-rename"]'); await wait(250);
  eq('خطأ اسم فارغ', await errMsg(), 'اسم الشخص مطلوب');
  ok(await ev(`!!document.querySelector('.modal-card')`), 'النافذة تبقى مفتوحة عند الخطأ');
  await type('[data-bind="rename.name"]', '  حساب الاختبار المعدّل  ');
  await type('[data-bind="rename.subtitle"]', '   ');
  await click('[data-act="save-rename"]'); await wait(500);
  ok(await waitGone('.modal-card'), 'حفظ البيانات يغلق النافذة');
  eq('الاسم الجديد', await txt('.detail-header .t-hm'), 'حساب الاختبار المعدّل');
  eq('وصف افتراضي عند تركه فارغاً', await txt('.detail-header .t-bodys'), 'حساب شخصي');
  eq('إشعار تحديث البيانات', await txt('.banner .t-body'), 'تم تحديث بيانات الحساب');
  await click('[data-act="close-banner"]'); await wait(450);

  /* التصدير: النافذة */
  await click('[data-act="export-prompt"]'); await wait(350);
  eq('نافذة التصدير', await modal(), { title: 'تصدير كشف الحساب', sub: 'حساب: حساب الاختبار المعدّل • 4 حركات', text: 'تصدير كشف الحساب حساب: حساب الاختبار المعدّل • 4 حركات الصافي الحالي 0 ر.ي (متوازن) تصدير كشف PDF تقرير منسق لحساب حساب الاختبار المعدّل فقط تصدير جدول Excel جميع الحركات والتواريخ والملاحظات نسخ ملخص للمشاركة نسخ تفاصيل الحساب لإرسالها مباشرة' });
  eq('عنوان الصف الأول', await txt('.export-row[data-fmt="pdf"] .t-label'), 'تصدير كشف PDF');
  eq('وصف الصف الأول', await txt('.export-row[data-fmt="pdf"] .t-bodys'), 'تقرير منسق لحساب حساب الاختبار المعدّل فقط');
  eq('عنوان الصف الثاني', await txt('.export-row[data-fmt="excel"] .t-label'), 'تصدير جدول Excel');
  eq('وصف الصف الثاني', await txt('.export-row[data-fmt="excel"] .t-bodys'), 'جميع الحركات والتواريخ والملاحظات');
  eq('عنوان الصف الثالث', await txt('.export-row[data-fmt="text"] .t-label'), 'نسخ ملخص للمشاركة');
  eq('وصف الصف الثالث', await txt('.export-row[data-fmt="text"] .t-bodys'), 'نسخ تفاصيل الحساب لإرسالها مباشرة');

  /* نسخ الملخص */
  await click('.export-row[data-fmt="text"]'); await wait(450);
  eq('إشعار النسخ', await txt('.banner .t-body'), 'تم نسخ ملخص حساب حساب الاختبار المعدّل للمشاركة');
  const clip = await ev(`navigator.clipboard.readText().then(function(t){return t;}).catch(function(e){return 'CLIP_ERR:'+e.message;})`);
  /* ملاحظة: حافظة Windows تحوّل أسطر LF إلى CRLF عند القراءة، لذلك نوحّد فواصل الأسطر للمقارنة */
  eq('محتوى الحافظة', typeof clip === 'string' ? clip.replace(/\r\n/g, '\n') : clip, 'كشف حساب: حساب الاختبار المعدّل\nالصافي: 0 ر.ي (متوازن)\nإجمالي عندي له: 105.5 ر.ي\nإجمالي عنده لي: 105.5 ر.ي');
  await click('[data-act="close-banner"]'); await wait(450);

  /* جدول Excel (CSV) */
  await click('[data-act="export-prompt"]'); await wait(300);
  await click('.export-row[data-fmt="excel"]'); await wait(500);
  eq('إشعار Excel', await txt('.banner .t-body'), 'تم تجهيز كشف حساب حساب الاختبار المعدّل بصيغة Excel');
  const csvPath = await waitFile('.csv');
  ok(!!csvPath, 'نزل ملف CSV', csvPath);
  if (csvPath) {
    const csv = fs.readFileSync(csvPath, 'utf8');
    ok(csv.charCodeAt(0) === 0xFEFF, 'CSV يبدأ بعلامة BOM لدعم العربية في Excel');
    const lines = csv.replace(/^\uFEFF/, '').split('\r\n');
    eq('سطر العنوان', lines[0], 'كشف حساب,حساب الاختبار المعدّل');
    eq('سطر الصافي', lines[1], 'الصافي,0 ر.ي (متوازن)');
    eq('سطر إجمالي عندي له', lines[2], 'إجمالي عندي له,105.5 ر.ي');
    eq('سطر إجمالي عنده لي', lines[3], 'إجمالي عنده لي,105.5 ر.ي');
    eq('ترويسة الأعمدة', lines[5], 'التاريخ,النوع,المبلغ,الملاحظة');
    eq('عدد صفوف الحركات', lines.length, 10);
    eq('أول صف حركة', lines[6], '2026-12-20,عندي له,30,تسوية الحساب');
  }
  await click('[data-act="close-banner"]'); await wait(450);

  /* PDF */
  await click('[data-act="export-prompt"]'); await wait(300);
  await click('.export-row[data-fmt="pdf"]'); await wait(1000);
  eq('إشعار PDF', await txt('.banner .t-body'), 'تم تجهيز كشف حساب حساب الاختبار المعدّل بصيغة PDF');
  await closeExtraTargets();
  await click('[data-act="close-banner"]'); await wait(400);

  /* رجوع للرئيسية */
  await click('[data-act="back"]'); await wait(550);
  eq('العودة للرئيسية', await count('.main-page'), 1);

  /* ============================================================
     G. الملاحظات
     ============================================================ */
  section('G. شاشة الملاحظات — نصوص، إضافة، حذف، ألوان الوسوم');

  await click('.bar-item[data-tab="1"]'); await wait(550);
  eq('عنوان الملاحظات', await txt('.tab-pane .top-header .t-hl'), 'الملاحظات');
  eq('وصف زر الإغلاق', await attr('.top-header .cib[data-tab="0"]', 'aria-label'), 'العودة للرئيسية');
  eq('وسم نموذج الملاحظة', await ev(`document.querySelector('[data-bind="note.body"]').closest('.col').querySelector('.t-label').textContent`), 'ملاحظة جديدة');
  eq('نص إرشادي للملاحظة', await attr('[data-bind="note.body"]', 'placeholder'), 'اكتب ملاحظة أو تذكيراً لموعد سداد...');
  eq('نص إرشادي للشخص', await attr('[data-bind="note.person"]', 'placeholder'), 'الشخص المرتبط (اختياري)');
  eq('زر حفظ الملاحظة', await txt('[data-act="save-note"]'), 'حفظ الملاحظة');
  eq('عنوان القائمة', await txt('.tab-pane .list-header .t-hm'), 'جميع الملاحظات');
  eq('عداد الملاحظات', await txt('.tab-pane .list-header .t-bodys'), '3 ملاحظات');
  eq('الملاحظات الابتدائية', await notesInfo(), [
    { label: 'أحمد العتيبي', date: '18 ديسمبر 2026', text: 'موعد استلام الدفعة المتبقية من الإيجار نهاية الشهر.', bg: 'rgb(231, 245, 238)' },
    { label: 'خالد الدوسري', date: '14 ديسمبر 2026', text: 'مراجعة فواتير الصيانة المشتركة قبل التسوية النهائية.', bg: 'rgb(255, 237, 235)' },
    { label: 'ملاحظة عامة', date: '10 ديسمبر 2026', text: 'تصدير نسخة احتياطية للحسابات كل يوم جمعة.', bg: 'rgb(240, 240, 242)' }
  ]);
  eq('وصف زر حذف الملاحظة', await attr('[data-act="delete-note"]', 'aria-label'), 'حذف الملاحظة');

  /* حفظ فارغ / مسافات */
  await click('[data-act="save-note"]'); await wait(200);
  eq('ملاحظة فارغة لا تُحفظ', await count('[data-act="delete-note"]'), 3);
  await type('[data-bind="note.body"]', '   '); await click('[data-act="save-note"]'); await wait(200);
  eq('ملاحظة مسافات لا تُحفظ', await count('[data-act="delete-note"]'), 3);

  /* حفظ مع شخص مرتبط */
  await type('[data-bind="note.body"]', '  مراجعة الحساب  ');
  await type('[data-bind="note.person"]', '  محمد  ');
  await click('[data-act="save-note"]'); await wait(450);
  eq('عداد الملاحظات 4', await txt('.tab-pane .list-header .t-bodys'), '4 ملاحظات');
  eq('الملاحظة الجديدة', (await notesInfo())[0], { label: 'محمد', date: 'اليوم', text: 'مراجعة الحساب', bg: 'rgb(240, 240, 242)' });
  eq('تفريغ الحقول بعد الحفظ', await ev(`[document.querySelector('[data-bind="note.body"]').value, document.querySelector('[data-bind="note.person"]').value]`), ['', '']);

  /* حفظ بدون شخص */
  await type('[data-bind="note.body"]', 'ملاحظة بدون شخص');
  await click('[data-act="save-note"]'); await wait(450);
  eq('وسم افتراضي للملاحظة', (await notesInfo())[0], { label: 'ملاحظة عامة', date: 'اليوم', text: 'ملاحظة بدون شخص', bg: 'rgb(240, 240, 242)' });
  eq('عداد الملاحظات 5', await txt('.tab-pane .list-header .t-bodys'), '5 ملاحظات');

  /* حذف ملاحظة */
  await click('[data-act="delete-note"]'); await wait(350);
  eq('حذف الملاحظة الأولى', (await notesInfo())[0].text, 'مراجعة الحساب');
  eq('عداد الملاحظات 4 بعد الحذف', await txt('.tab-pane .list-header .t-bodys'), '4 ملاحظات');

  /* زر الإغلاق يعيد للرئيسية */
  await click('.top-header .cib[data-tab="0"]'); await wait(550);
  eq('الإغلاق يعيد للرئيسية', await ev(`document.querySelector('.bar-item.selected .t-labels').textContent`), 'الرئيسية');

  /* ============================================================
     H. الإعدادات: المظهر، PIN، القفل، التذكير، النسخ الاحتياطي
     ============================================================ */
  section('H. الإعدادات — النصوص، الوضع الداكن، قفل PIN، شاشة القفل');

  await click('.bar-item[data-tab="2"]'); await wait(550);
  eq('عنوان الإعدادات', await txt('.tab-pane .top-header .t-hl'), 'الإعدادات');
  eq('عناوين المجموعات', await ev(`[].map.call(document.querySelectorAll('.group-title'), function(e){return e.textContent.trim();})`), ['المظهر', 'الأمان والبيانات', 'التنبيهات']);
  eq('صفوف مجموعة المظهر', await ev(`[].map.call(document.querySelectorAll('.group')[0].querySelectorAll('.set-row'), function(r){return r.querySelector('.t-title').textContent+' | '+r.querySelector('.t-bodys').textContent;})`), ['الوضع الداكن | التبديل بين الوضع الفاتح والداكن']);
  eq('صفوف مجموعة الأمان', await ev(`[].map.call(document.querySelectorAll('.group')[1].querySelectorAll('.set-row'), function(r){return r.querySelector('.t-title').textContent+' | '+r.querySelector('.t-bodys').textContent;})`), ['قفل التطبيق برمز سري | حماية الحسابات برمز PIN', 'قفل التطبيق بالبصمة | فتح التطبيق ببصمة إصبعك', 'النسخ الاحتياطي | حفظ نسخة من جميع الحسابات والحركات', 'استعادة البيانات | استيراد نسخة احتياطية سابقة', 'النسخ اليومي التلقائي | نسخة يومية من البيانات إلى مجلد تختاره']);
  eq('صف مجموعة التنبيهات', await ev(`(function(){var r=document.querySelectorAll('.group')[2].querySelector('.set-row'); return r.querySelector('.t-title').textContent+' | '+r.querySelector('.t-bodys').textContent;})()`), 'تذكير يومي بتسجيل الحركات | إشعار في وقت محدد كل يوم');
  /* إزالة العملة الافتراضية وقسم حول التطبيق */
  eq('عدد المجموعات (حُذف قسم حول التطبيق)', await count('.group'), 3);
  eq('لا توجد العملة الافتراضية', await ev(`document.body.innerText.indexOf('العملة الافتراضية') >= 0 || document.body.innerText.indexOf('ر.ي (YER)') >= 0`), false);
  eq('لا يوجد قسم حول التطبيق', await ev(`document.body.innerText.indexOf('حول التطبيق') >= 0 || document.body.innerText.indexOf('تطبيق محلي آمن') >= 0 || document.body.innerText.indexOf('الإصدار 1.0.0') >= 0`), false);
  eq('عدد المفاتيح', await count('.switch'), 5);
  eq('أوصاف المفاتيح', await ev(`[].map.call(document.querySelectorAll('.switch'), function(e){return e.getAttribute('aria-label');})`), ['تفعيل الوضع الداكن', 'تفعيل القفل برمز سري', 'تفعيل القفل بالبصمة', 'تفعيل النسخ اليومي التلقائي', 'تفعيل التذكير اليومي']);
  eq('كل المفاتيح مطفأة ابتداءً', await ev(`[].map.call(document.querySelectorAll('.switch'), function(e){return e.classList.contains('on');})`), [false, false, false, false, false]);
  ok(!(await ev(`!!document.querySelector('input[data-bind="rem.time"]')`)), 'حقل الوقت مخفي عندما التذكير مطفأ');
  await shot('settings-clean');

  /* الوضع الداكن */
  await click('[data-act="toggle-dark"]'); await wait(450);
  eq('الوضع الداكن مفعّل', await ev('document.documentElement.dataset.theme'), 'dark');
  eq('خلفية الوضع الداكن', await style('body', 'backgroundColor'), 'rgb(20, 21, 23)');
  eq('لون السطح في الوضع الداكن', await ev(`getComputedStyle(document.querySelector('.group-card')).backgroundColor`), 'rgb(30, 32, 34)');
  eq('مفتاح الوضع الداكن', await ev(`document.querySelector('[data-act="toggle-dark"]').classList.contains('on')`), true);
  eq('لون شريط الحالة (meta)', await attr('meta[name="theme-color"]', 'content'), '#141517');
  await wait(350);
  eq('إعادة التحميل مع الوضع الداكن', await reload(), 'app');
  eq('الثيم محفوظ', await ev('document.documentElement.dataset.theme'), 'dark');
  eq('العنصر المختار بعد التحميل', await txt('.bar-item.selected .t-labels'), 'الرئيسية');
  eq('ألوان داكنة بعد التحميل', await style('body', 'backgroundColor'), 'rgb(20, 21, 23)');
  await shot('dark-home');
  await click('.bar-item[data-tab="2"]'); await wait(500);
  eq('مفتاح الوضع الداكن مفعّل بعد التحميل', await ev(`document.querySelector('[data-act="toggle-dark"]').classList.contains('on')`), true);
  await click('[data-act="toggle-dark"]'); await wait(450);
  eq('إرجاع الوضع الفاتح', await ev('document.documentElement.dataset.theme'), 'light');
  eq('لون شريط الحالة الفاتح', await attr('meta[name="theme-color"]', 'content'), '#F7F7F9');

  /* قفل PIN */
  await click('[data-act="toggle-pin"]'); await wait(350);
  eq('نافذة تعيين الرمز', await modal(), { title: 'تعيين رمز القفل', sub: 'اختر رمزاً من 4 أرقام لحماية حساباتك.', text: 'تعيين رمز القفل اختر رمزاً من 4 أرقام لحماية حساباتك. الرمز الجديد تأكيد الرمز إلغاء حفظ الرمز' });
  eq('نوع حقل الرمز', await attr('[data-bind="pin.p1"]', 'type'), 'password');
  eq('حد طول الرمز', await attr('[data-bind="pin.p1"]', 'maxlength'), '4');
  await type('[data-bind="pin.p1"]', '12'); await type('[data-bind="pin.p2"]', '12');
  await click('[data-act="save-pin"]'); await wait(250);
  eq('خطأ طول الرمز', await errMsg(), 'الرمز يجب أن يتكون من 4 أرقام');
  await type('[data-bind="pin.p1"]', '12345');
  eq('الرمز يقتصر على 4 أرقام', await val('[data-bind="pin.p1"]'), '1234');
  await type('[data-bind="pin.p1"]', '12ab34');
  eq('حقل الرمز يرشّح الحروف', await val('[data-bind="pin.p1"]'), '1234');
  await type('[data-bind="pin.p2"]', '1235');
  await click('[data-act="save-pin"]'); await wait(250);
  eq('خطأ عدم التطابق', await errMsg(), 'الرمزان غير متطابقين');
  await type('[data-bind="pin.p2"]', '1234');
  await click('[data-act="save-pin"]'); await wait(600);
  ok(await waitGone('.modal-card'), 'حفظ الرمز يغلق النافذة');
  eq('إشعار تفعيل القفل', await toast(), 'تم تفعيل قفل التطبيق');
  eq('مفتاح القفل مفعّل', await ev(`document.querySelector('[data-act="toggle-pin"]').classList.contains('on')`), true);
  eq('لا يوجد رمز صريح في قاعدة البيانات', await ev(`new Promise(function(res){ var r=indexedDB.open('daftar-db',1); r.onsuccess=function(){ var db=r.result; var tx=db.transaction('kv','readonly'); var g=tx.objectStore('kv').get('state'); g.onsuccess=function(){ var s=JSON.stringify(g.result.settings); res({ hashLen:(g.result.settings.pinHash||'').length, saltLen:(g.result.settings.pinSalt||'').length, hex:/^[0-9a-f]+$/.test(g.result.settings.pinHash||''), hasPlain:s.indexOf('1234')>=0, lock:g.result.settings.pinLock }); }; }; })`), { hashLen: 64, saltLen: 32, hex: true, hasPlain: false, lock: true });
  await wait(350);

  /* إعادة التحميل → شاشة القفل */
  eq('إعادة التحميل تظهر شاشة القفل', await reload(), 'lock');
  eq('عنوان شاشة القفل', await txt('.lock-head .t-hl'), 'دفتر حساباتي');
  eq('إرشاد شاشة القفل', await txt('.lock-head .t-body'), 'أدخل رمز القفل للمتابعة');
  eq('عدد نقاط الرمز', await count('.pin-dot'), 4);
  eq('أرقام لوحة المفاتيح', await ev(`[].map.call(document.querySelectorAll('.key.num'), function(k){return k.textContent.trim();})`), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
  eq('عدد أزرار اللوحة', await count('.key'), 11);
  eq('وصف زر المسح', await attr('.key-fn', 'aria-label'), 'مسح');
  eq('التطبيق غير معروض أثناء القفل', await count('#stage .page'), 0);
  await shot('lock-screen');

  /* إدخال خاطئ مع مسح */
  await click('.key[data-k="1"]'); await wait(70);
  await click('.key[data-k="2"]'); await wait(70);
  eq('نقطتان ممتلئتان', await ev(`document.querySelectorAll('.pin-dot.on').length`), 2);
  await click('.key-fn'); await wait(150);
  eq('المسح ينقص نقطة', await ev(`document.querySelectorAll('.pin-dot.on').length`), 1);
  await click('.key[data-k="9"]'); await click('.key[data-k="9"]'); await click('.key[data-k="9"]'); await wait(300);
  eq('رسالة الرمز الخاطئ', await txt('#pin-msg'), 'الرمز غير صحيح، حاول مرة أخرى');
  await shot('lock-wrong');
  await wait(700);
  eq('النقاط تُفرّغ بعد الخطأ', await ev(`document.querySelectorAll('.pin-dot.on').length`), 0);
  eq('ما زال مقفلاً', await ev(`!!document.querySelector('#lock-host.on')`), true);

  /* إدخال صحيح عبر اللمس */
  for (const d of ['1', '2', '3', '4']) { await click(`.key[data-k="${d}"]`); await wait(70); }
  await wait(900);
  eq('فُتح التطبيق بعد الرمز الصحيح', await ev(`!document.querySelector('#lock-host.on') && !!document.querySelector('#stage .page')`), true);
  eq('الحسابات ظاهرة بعد الفتح', await count('[data-act="open-person"]'), 7);

  /* إدخال صحيح عبر لوحة المفاتيح */
  eq('قفل مجدداً عند التحميل', await reload(), 'lock');
  await ev(`(function(){ ['1','2','3','4'].forEach(function(k){ document.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true})); }); return 1; })()`);
  await wait(900);
  eq('لوحة المفاتيح تفتح القفل', await ev(`!document.querySelector('#lock-host.on') && !!document.querySelector('#stage .page')`), true);

  /* إيقاف القفل يتطلب الرمز */
  await click('.bar-item[data-tab="2"]'); await wait(500);
  await click('[data-act="toggle-pin"]'); await wait(350);
  eq('نافذة إدخال الرمز', await modal(), { title: 'إدخال رمز القفل', sub: 'أدخل الرمز الحالي لإيقاف قفل التطبيق.', text: 'إدخال رمز القفل أدخل الرمز الحالي لإيقاف قفل التطبيق. رمز القفل إلغاء تأكيد' });
  await type('[data-bind="pin.p1"]', '12'); await click('[data-act="verify-pin"]'); await wait(250);
  eq('خطأ طول رمز التحقق', await errMsg(), 'أدخل رمزاً مكوناً من 4 أرقام');
  await type('[data-bind="pin.p1"]', '0000'); await click('[data-act="verify-pin"]'); await wait(400);
  eq('خطأ رمز خاطئ', await errMsg(), 'الرمز غير صحيح');
  await type('[data-bind="pin.p1"]', '1234'); await click('[data-act="verify-pin"]'); await wait(600);
  ok(await waitGone('.modal-card'), 'الرمز الصحيح يغلق النافذة');
  eq('إشعار إيقاف القفل', await toast(), 'تم إيقاف قفل التطبيق');
  eq('مفتاح القفل مطفأ', await ev(`document.querySelector('[data-act="toggle-pin"]').classList.contains('on')`), false);
  await wait(350);
  eq('لا قفل بعد إعادة التحميل', await reload(), 'app');

  /* قفل البصمة (WebAuthn بمصادقة منصة افتراضية داخلية) */
  eq('الجهاز يدعم مصادقة المنصة', await ev(`PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(function(v){return !!v;}).catch(function(){return false;})`), true);
  await click('.bar-item[data-tab="2"]'); await wait(500);
  await click('[data-act="toggle-bio"]'); await wait(1000);
  eq('إشعار تفعيل قفل البصمة', await toast(), 'تم تفعيل قفل البصمة');
  eq('مفتاح البصمة مفعّل', await ev(`document.querySelector('[data-act="toggle-bio"]').classList.contains('on')`), true);
  const bioDoc = await getDoc();
  eq('قفل البصمة محفوظ في قاعدة البيانات', bioDoc && bioDoc.settings.bioLock, true);
  ok(!!(bioDoc && bioDoc.settings.bioId && bioDoc.settings.bioId.length > 10), 'معرّف المصادقة محفوظ', bioDoc && bioDoc.settings.bioId);
  await wait(350);
  eq('إعادة التحميل تظهر شاشة قفل البصمة', await reload(), 'lock'); await wait(200);
  eq('عنوان شاشة البصمة', await txt('.lock-head .t-body'), 'افتح التطبيق بالبصمة');
  eq('زر البصمة الكبير موجود', await count('.bio-btn.big'), 1);
  eq('إرشاد شاشة البصمة', await txt('.lock-bio-label'), 'المس البصمة للمتابعة');
  eq('لا توجد لوحة أرقام في وضع البصمة فقط', await count('.keypad'), 0);
  await shot('lock-bio');
  await click('.bio-btn'); await wait(1100);
  eq('فُتح التطبيق بعد التحقق من البصمة', await ev(`!document.querySelector('#lock-host.on') && !!document.querySelector('#stage .page')`), true);
  /* إيقاف قفل البصمة يتطلب التحقق */
  await click('.bar-item[data-tab="2"]'); await wait(500);
  await click('[data-act="toggle-bio"]'); await wait(1000);
  eq('إشعار إيقاف قفل البصمة', await toast(), 'تم إيقاف قفل البصمة');
  eq('مفتاح البصمة مطفأ', await ev(`document.querySelector('[data-act="toggle-bio"]').classList.contains('on')`), false);
  await wait(350);
  eq('لا قفل بصمة بعد إعادة التحميل', await reload(), 'app');

  /* ============================================================
     I. التذكير اليومي والنسخ الاحتياطي والاستعادة
     ============================================================ */
  section('I. التذكير اليومي — تفعيل، وقت، إيقاف، رفض الإذن');

  await click('.bar-item[data-tab="2"]'); await wait(500);
  await click('[data-act="toggle-reminder"]'); await wait(800);
  eq('إشعار تفعيل التذكير', await toast(), 'تم تفعيل التذكير اليومي');
  eq('مفتاح التذكير مفعّل', await ev(`document.querySelector('[data-act="toggle-reminder"]').classList.contains('on')`), true);
  eq('صف وقت التذكير', await ev(`(function(){var r=document.querySelectorAll('.group')[2].querySelectorAll('.set-row')[1]; return r.querySelector('.t-title').textContent+' | '+r.querySelector('.t-bodys').textContent;})()`), 'وقت التذكير | اختر الوقت المناسب لك');
  eq('قيمة الوقت الافتراضية', await val('input[data-bind="rem.time"]'), '20:00');
  await ev(`(function(){var el=document.querySelector('input[data-bind="rem.time"]'); el.value='21:30'; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); return 1;})()`);
  await wait(400);
  await wait(300);
  eq('التذكير محفوظ', await reload(), 'app');
  await click('.bar-item[data-tab="2"]'); await wait(500);
  eq('مفتاح التذكير بعد التحميل', await ev(`document.querySelector('[data-act="toggle-reminder"]').classList.contains('on')`), true);
  eq('الوقت محفوظ', await val('input[data-bind="rem.time"]'), '21:30');
  await shot('settings-reminder');
  /* رفض الإذن */
  await ev(`(function(){ Object.defineProperty(Notification,'permission',{get:function(){return 'denied';},configurable:true}); return 1; })()`);
  await click('[data-act="toggle-reminder"]'); await wait(500);
  eq('إشعار الإيقاف', await toast(), 'تم إيقاف التذكير اليومي');
  eq('مفتاح التذكير مطفأ', await ev(`document.querySelector('[data-act="toggle-reminder"]').classList.contains('on')`), false);
  ok(!(await ev(`!!document.querySelector('input[data-bind="rem.time"]')`)), 'صف الوقت يختفي عند الإيقاف');
  await click('[data-act="toggle-reminder"]'); await wait(500);
  eq('رفض الإذن يمنع التفعيل', await toast(), 'لم يتم السماح بالإشعارات من المتصفح');
  eq('المفتاح بقي مطفأً', await ev(`document.querySelector('[data-act="toggle-reminder"]').classList.contains('on')`), false);
  await wait(300);

  section('J. النسخ الاحتياطي والاستعادة — ملف JSON، تحقق، استبدال');

  /* تصدير */
  await click('[data-act="backup-export"]'); await wait(600);
  eq('إشعار تنزيل النسخة', await toast(), 'تم تنزيل النسخة الاحتياطية');
  const bPath = await waitFile('.json');
  ok(!!bPath && bPath.endsWith('نسخة-احتياطية-دفتر-حساباتي-2026-12-20.json'), 'اسم ملف النسخة الاحتياطية', bPath);
  let bDoc = null;
  if (bPath) {
    bDoc = JSON.parse(fs.readFileSync(bPath, 'utf8'));
    eq('حقول النسخة العليا', Object.keys(bDoc).sort(), ['app', 'exportedAt', 'notes', 'people', 'savedAt', 'seed', 'seq', 'settings', 'version']);
    eq('app', bDoc.app, 'daftar-ledger');
    eq('version', bDoc.version, 1);
    ok(/^\d{4}-\d{2}-\d{2}T/.test(bDoc.exportedAt), 'exportedAt بصيغة ISO', bDoc.exportedAt);
    eq('عدد الحسابات في النسخة', bDoc.people.length, 7);
    eq('عدد الملاحظات في النسخة', bDoc.notes.length, 4);
    eq('مفاتيح الإعدادات في النسخة', Object.keys(bDoc.settings).sort(), ['autoBackup', 'backupFolderName', 'bioId', 'bioLock', 'dark', 'lastAutoBackupDate', 'lastReminderDate', 'pinHash', 'pinLock', 'pinSalt', 'reminderEnabled', 'reminderTime', 'sortDesc', 'welcomed']);
    eq('بنية الحساب في النسخة', Object.keys(bDoc.people[0]).sort(), ['id', 'name', 'subtitle', 'txs']);
    const withTx = bDoc.people.find(p => p.txs.length);
    eq('بنية الحركة في النسخة', Object.keys(withTx.txs[0]).sort(), ['amount', 'date', 'id', 'note', 'positive']);
    eq('بنية الملاحظة في النسخة', Object.keys(bDoc.notes[0]).sort(), ['date', 'id', 'label', 'tag', 'text']);
  }

  /* ملف غير صالح */
  const setImportFile = async (content, name) => ev(`(function(){ var inp=document.getElementById('import-file'); var dt=new DataTransfer(); dt.items.add(new File([${JSON.stringify(content)}], ${JSON.stringify(name || 'backup.json')}, {type:'application/json'})); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return 'ok'; })()`);
  await setImportFile('هذا ليس JSON', 'bad.json'); await wait(450);
  eq('ملف غير صالح', await toast(), 'ملف النسخة الاحتياطية غير صالح');
  ok(await waitGone('.modal-card'), 'لا تظهر نافذة تأكيد لملف غير صالح');
  await setImportFile('{"foo":1}', 'bad2.json'); await wait(450);
  eq('JSON بلا حسابات', await toast(), 'ملف النسخة الاحتياطية غير صالح');

  /* استيراد صالح ثم إلغاء */
  const imp = {
    app: 'daftar-ledger', version: 1, exportedAt: '2026-12-01T10:00:00.000Z', seq: 300,
    people: [
      { id: 10, name: 'مستورد — سالم', subtitle: 'من النسخة الاحتياطية', txs: [{ id: 11, amount: 500, positive: true, date: '2026-12-01', note: 'قرض' }] },
      { id: 12, name: 'مستورد — هند', subtitle: 'حساب شخصي', txs: [] }
    ],
    notes: [{ id: 20, tag: 'general', label: 'ملاحظة عامة', date: 'اليوم', text: 'ملاحظة مستوردة' }],
    settings: { dark: true, pinLock: false, pinHash: null, pinSalt: '', sortDesc: false, reminderEnabled: true, reminderTime: '07:15', lastReminderDate: null }
  };
  await setImportFile(JSON.stringify(imp)); await wait(500);
  eq('نافذة تأكيد الاستعادة', await modal(), { title: 'استعادة البيانات', sub: 'سيتم استبدال جميع الحسابات والملاحظات الحالية بمحتوى النسخة الاحتياطية.', text: 'استعادة البيانات سيتم استبدال جميع الحسابات والملاحظات الحالية بمحتوى النسخة الاحتياطية. النسخة تحتوي على 2 حساب و1 ملاحظة — بتاريخ 01 ديسمبر 2026. إلغاء استعادة النسخة' });
  await click('.modal-card [data-act="close-overlay"]:not(.cib)'); await wait(350);
  ok(await waitGone('.modal-card'), 'إلغاء الاستعادة يغلق النافذة');
  eq('الإلغاء لا يغيّر البيانات', await ev(`document.documentElement.dataset.theme`), 'light');

  /* استيراد فعلي */
  await setImportFile(JSON.stringify(imp)); await wait(500);
  await click('[data-act="import-confirm"]'); await wait(650);
  eq('إشعار الاستعادة', await toast(), 'تمت استعادة النسخة الاحتياطية');
  eq('الثيم من النسخة (داكن)', await ev('document.documentElement.dataset.theme'), 'dark');
  eq('مفتاح الوضع الداكن بعد الاستعادة', await ev(`document.querySelector('[data-act="toggle-dark"]').classList.contains('on')`), true);
  await click('.bar-item[data-tab="0"]'); await wait(600);
  eq('الترتيب من النسخة (الأقل)', await txt('.sort-btn'), 'الأقل');
  eq('الحسابات المستوردة', await names(), ['مستورد — هند', 'مستورد — سالم']);
  eq('ملخص المستورد', await summary(), { title: 'إجمالي الحسابات', badge: 'صافي لك', badgeBg: 'rgb(33, 134, 91)', amount: '500 ر.ي', stats: [{ label: 'عندي له', amount: '500 ر.ي' }, { label: 'عنده لي', amount: '0 ر.ي' }] });
  await click('.bar-item[data-tab="1"]'); await wait(550);
  eq('الملاحظات المستوردة', await notesInfo(), [{ label: 'ملاحظة عامة', date: 'اليوم', text: 'ملاحظة مستوردة', bg: 'rgb(25, 27, 29)' }]);
  eq('عداد الملاحظات المستوردة', await txt('.tab-pane .list-header .t-bodys'), '1 ملاحظات');
  await click('.bar-item[data-tab="2"]'); await wait(550);
  eq('التذكير من النسخة', await ev(`document.querySelector('[data-act="toggle-reminder"]').classList.contains('on')`), true);
  eq('وقت التذكير من النسخة', await val('input[data-bind="rem.time"]'), '07:15');
  await wait(350);
  eq('الاستعادة محفوظة بعد التحميل', await reload(), 'app');
  eq('الثيم بعد التحميل', await ev('document.documentElement.dataset.theme'), 'dark');
  eq('عدد الحسابات بعد التحميل', await count('[data-act="open-person"]'), 2);
  eq('أسماء الحسابات بعد التحميل', await names(), ['مستورد — هند', 'مستورد — سالم']);

  /* ============================================================
     K. الحذف والحالات الفارغة
     ============================================================ */
  section('K. حذف الحسابات والملاحظات — التأكيد والحالات الفارغة');

  const firstPid = await pid('مستورد — سالم');
  await click(`[data-act="delete-person-prompt"][data-id="${firstPid}"]`); await wait(350);
  eq('نافذة حذف الشخص', await modal(), { title: 'حذف صفحة الشخص', sub: 'هل أنت متأكد من حذف صفحة «مستورد — سالم» وجميع حركاتها نهائياً؟', text: 'حذف صفحة الشخص هل أنت متأكد من حذف صفحة «مستورد — سالم» وجميع حركاتها نهائياً؟ إلغاء حذف الصفحة' });
  await click('.modal-card [data-act="close-overlay"]:not(.cib)'); await wait(350);
  eq('إلغاء الحذف يبقي الحساب', await count('[data-act="open-person"]'), 2);
  await click(`[data-act="delete-person-prompt"][data-id="${firstPid}"]`); await wait(300);
  await click('[data-act="delete-person-confirm"]'); await wait(500);
  eq('إشعار حذف الحساب', await toast(), 'تم حذف صفحة حساب مستورد — سالم');
  eq('بقي حساب واحد', await names(), ['مستورد — هند']);

  await click('[data-act="delete-person-prompt"]'); await wait(300);
  await click('[data-act="delete-person-confirm"]'); await wait(500);
  eq('حُذفت كل الحسابات', await count('[data-act="open-person"]'), 0);
  eq('حالة فارغة: العنوان', await txt('.tab-pane .card .t-hm'), 'لا توجد حسابات بعد');
  eq('حالة فارغة: النص', await txt('.tab-pane .card .t-body'), 'ابدأ بإضافة صفحة حساب جديدة لتسجيل المبالغ ومتابعة الديون بسهولة.');
  eq('حالة فارغة: زر الإضافة', await txt('.tab-pane .card [data-act="add-account"]'), 'إضافة صفحة حساب جديدة');
  eq('ملخص فارغ', await summary(), { title: 'إجمالي الحسابات', badge: 'متوازن', badgeBg: 'rgba(255, 255, 255, 0.15)', amount: '0 ر.ي', stats: [{ label: 'عندي له', amount: '0 ر.ي' }, { label: 'عنده لي', amount: '0 ر.ي' }] });
  ok(!(await ev(`!!document.querySelector('.list-header')`)), 'عنوان القائمة يختفي عند عدم وجود حسابات');
  eq('الشريط السفلي ثابت في الحالة الفارغة', (await barInfo()).items.map(i => i.label), ['الرئيسية', 'الملاحظات', 'الإعدادات']);
  await shot('empty-home-dark');

  /* حذف كل الملاحظات */
  await click('.bar-item[data-tab="1"]'); await wait(550);
  while ((await count('[data-act="delete-note"]')) > 0) { await click('[data-act="delete-note"]'); await wait(300); }
  eq('عداد الملاحظات صفر', await txt('.tab-pane .list-header .t-bodys'), '0 ملاحظات');
  eq('لا بطاقات ملاحظات', await count('[data-act="delete-note"]'), 0);

  /* ============================================================
     L. PWA: التسجيل، التخزين المؤقت، العمل بدون إنترنت
     ============================================================ */
  section('L. PWA — Service Worker، التخزين المؤقت، العمل بدون إنترنت');

  const swState = await ev(`navigator.serviceWorker.ready.then(function(r){ return r.active ? r.active.state : 'none'; }).catch(function(e){ return 'ERR:'+e.message; })`);
  eq('حالة Service Worker', swState, 'activated');
  const cacheInfo = await ev(`caches.keys().then(function(keys){ return Promise.all(keys.map(function(k){ return caches.open(k).then(function(c){ return c.keys(); }).then(function(reqs){ return { name:k, urls:reqs.map(function(r){ return r.url.replace(location.origin,''); }).sort() }; }); })); })`);
  eq('اسم ذاكرة التخزين المؤقت', cacheInfo.map(c => c.name), ['daftar-v3']);
  const cachedUrls = cacheInfo[0] ? cacheInfo[0].urls : [];
  for (const u of ['/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png']) {
    ok(cachedUrls.includes(u), 'مخزّن مؤقتاً: ' + u, cachedUrls.join(', '));
  }
  const manifestFetch = await ev(`fetch('manifest.webmanifest').then(function(r){ return r.headers.get('content-type'); })`);
  includes('نوع MIME لـ manifest', manifestFetch, 'application/manifest+json');

  await send('Network.enable').catch(() => {});
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  eq('إعادة التحميل بدون إنترنت', await reload(), 'app');
  eq('الواجهة تعمل بدون إنترنت', await txt('.top-header .t-hl'), 'دفتر حساباتي');
  eq('البيانات متاحة بدون إنترنت', await ev(`!!document.querySelector('.summary-card')`), true);
  await shot('offline');
  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  /* ============================================================
     N. شاشة الترحيب + النسخ اليومي + إزالة البيانات التجريبية
     ============================================================ */
  section('N. شاشة الترحيب، النسخ اليومي التلقائي، إزالة البيانات التجريبية');

  const putDoc = (doc) => ev(`new Promise(function(res){ var r=indexedDB.open('daftar-db',1); r.onupgradeneeded=function(){ var db=r.result; if(!db.objectStoreNames.contains('kv')) db.createObjectStore('kv'); }; r.onsuccess=function(){ var db=r.result; var tx=db.transaction('kv','readwrite'); tx.objectStore('kv').put(${JSON.stringify(doc)}, 'state'); tx.oncomplete=function(){ res('ok'); }; tx.onerror=function(){ res('err'); }; }; })`);
  const baseSettings = (extra) => Object.assign({ dark: false, pinLock: false, pinHash: null, pinSalt: '', sortDesc: true, reminderEnabled: false, reminderTime: '20:00', lastReminderDate: null, welcomed: true, bioLock: false, bioId: null, autoBackup: false, lastAutoBackupDate: null, backupFolderName: '' }, extra || {});

  /* 0) شاشة الترحيب عند أول تشغيل (welcomed = false) */
  await putDoc({ app: 'daftar-ledger', version: 1, seed: 2, seq: 100, people: [], notes: [], settings: baseSettings({ welcomed: false }) });
  eq('أول تشغيل يعرض شاشة الترحيب', await reload(), 'welcome'); await wait(500);
  eq('الشاشة الرئيسية غير معروضة خلف الترحيب', await count('#stage .page'), 0);
  eq('عنوان الترحيب الأول', await txt('.welcome-copy h1'), 'مرحباً بك في دفتر حساباتي');
  eq('نص الترحيب الأول', await txt('.welcome-copy p'), 'دفترك الشخصي لمتابعة المبالغ والديون بينك وبين من تتعامل معهم، بوضوح وأمان.');
  eq('عدد نقاط الترحيب', await count('.welcome-dot'), 3);
  eq('النقطة الأولى مفعّلة', await ev(`[].map.call(document.querySelectorAll('.welcome-dot'), function(d){return d.classList.contains('on');})`), [true, false, false]);
  eq('زر الترحيب', await txt('#welcome-cta .btn'), 'التالي');
  ok(await ev(`getComputedStyle(document.querySelector('#welcome-host .welcome-skip')).visibility === 'visible'`), 'زر التخطي ظاهر في الخطوة الأولى');
  await shot('welcome-1');
  await click('[data-act="welcome-next"]'); await wait(450);
  eq('عنوان الترحيب الثاني', await txt('.welcome-copy h1'), 'سجّل كل حركة بسهولة');
  eq('النقطة الثانية مفعّلة', await ev(`[].map.call(document.querySelectorAll('.welcome-dot'), function(d){return d.classList.contains('on');})`), [false, true, false]);
  await shot('welcome-2');
  await click('[data-act="welcome-next"]'); await wait(450);
  eq('عنوان الترحيب الثالث', await txt('.welcome-copy h1'), 'بياناتك محفوظة وآمنة');
  eq('زر الترحيب الأخير', await txt('#welcome-cta .btn'), 'ابدأ الآن');
  ok(await ev(`getComputedStyle(document.querySelector('#welcome-host .welcome-skip')).visibility === 'hidden'`), 'زر التخطي مخفي في الخطوة الأخيرة');
  await shot('welcome-3');
  await click('[data-act="welcome-next"]'); await wait(800);
  eq('انتهاء الترحيب يفتح التطبيق', await ev(`!document.querySelector('#welcome-host.on') && !!document.querySelector('#stage .page')`), true);
  eq('التطبيق يبدأ فارغاً بعد الترحيب', await count('[data-act="open-person"]'), 0);
  eq('حالة فارغة تظهر فوراً', await txt('.tab-pane .card .t-hm'), 'لا توجد حسابات بعد');
  eq('الملخص صفر', (await summary()).amount, '0 ر.ي');
  await wait(350);
  const wDoc = await getDoc();
  eq('خيار الترحيب محفوظ في قاعدة البيانات', wDoc && wDoc.settings.welcomed, true);
  eq('إعادة التحميل بعد الترحيب تفتح التطبيق مباشرة', await reload(), 'app'); await wait(450);
  eq('لا ترحيب في المرة الثانية', await count('#welcome-host.on'), 0);

  /* التخطي من الخطوة الأولى */
  await putDoc({ app: 'daftar-ledger', version: 1, seed: 2, seq: 100, people: [], notes: [], settings: baseSettings({ welcomed: false }) });
  eq('إعادة التحميل لاختبار التخطي', await reload(), 'welcome'); await wait(350);
  await click('[data-act="welcome-skip"]'); await wait(700);
  eq('زر التخطي يفتح التطبيق مباشرة', await ev(`!document.querySelector('#welcome-host.on') && !!document.querySelector('#stage .page')`), true);

  /* 1) مخزون فارغ بوسم seed:2 → التطبيق يفتح بلا أي حسابات أو ملاحظات */
  await putDoc({ app: 'daftar-ledger', version: 1, seed: 2, seq: 100, people: [], notes: [], settings: baseSettings() });
  eq('إعادة التحميل بحالة فارغة', await reload(), 'app'); await wait(500);
  eq('لا حسابات عند أول تشغيل', await count('[data-act="open-person"]'), 0);
  eq('لا حركات تجريبية', await count('[data-act="add-tx-quick"]'), 0);
  eq('حالة فارغة تظهر فوراً', await txt('.tab-pane .card .t-hm'), 'لا توجد حسابات بعد');
  eq('الملخص صفر', (await summary()).amount, '0 ر.ي');
  await click('.bar-item[data-tab="1"]'); await wait(550);
  eq('لا ملاحظات تجريبية', await count('[data-act="delete-note"]'), 0);
  eq('عداد الملاحظات صفر', await txt('.tab-pane .list-header .t-bodys'), '0 ملاحظات');
  eq('لا توجد نصوص تجريبية في الصفحة', await ev(`/أحمد العتيبي|سارة المنصور|خالد الدوسري|نورة القحطاني|المنصور|الدوسري/.test(document.body.innerText)`), false);
  await click('.bar-item[data-tab="0"]'); await wait(550);
  await shot('fresh-empty');

  /* 2) النسخ اليومي التلقائي إلى مجلد (محاكاة منتقي المجلد في المتصفح) */
  const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
  await click('.bar-item[data-tab="2"]'); await wait(500);
  await ev(`(function(){ try { Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true }); } catch(e) { window.showDirectoryPicker = undefined; } return 1; })()`);
  await click('[data-act="toggle-autobackup"]'); await wait(300);
  eq('إشعار عدم دعم اختيار المجلد', await toast(), 'المتصفح لا يدعم اختيار المجلد');
  await ev(`(function(){
    window.__autoWrites = [];
    window.showDirectoryPicker = function(){
      return Promise.resolve({
        name: 'Daftar',
        queryPermission: function(){ return Promise.resolve('granted'); },
        requestPermission: function(){ return Promise.resolve('granted'); },
        getFileHandle: function(fname){ return Promise.resolve({ createWritable: function(){ var buf = ''; return Promise.resolve({ write: function(t){ buf += t; return Promise.resolve(); }, close: function(){ window.__autoWrites.push({ name: fname, content: buf }); return Promise.resolve(); } }); } }); }
      });
    };
    return 1;
  })()`);
  await click('[data-act="toggle-autobackup"]'); await wait(700);
  eq('إشعار تفعيل النسخ اليومي', await toast(), 'تم تفعيل النسخ اليومي التلقائي');
  ok(await ev(`document.querySelector('[data-act="toggle-autobackup"]').classList.contains('on')`), 'مفتاح النسخ اليومي مفعّل');
  ok(await ev(`document.querySelector('[data-act="toggle-autobackup"]').closest('.set-row').textContent.indexOf('Daftar') >= 0`), 'وصف الصف يعرض اسم المجلد المحدد');
  const writes = await ev('window.__autoWrites');
  eq('كُتب ملف نسخة احتياطية واحد عند التفعيل', Array.isArray(writes) ? writes.length : -1, 1);
  eq('اسم ملف النسخة اليومية', writes && writes[0] && writes[0].name, 'daftar-backup-' + today + '.json');
  ok(!!(writes && writes[0] && writes[0].content.indexOf('"app": "daftar-ledger"') >= 0 && writes[0].content.indexOf('"seed": 2') >= 0), 'محتوى النسخة اليومية JSON صالح');
  await ev(`document.dispatchEvent(new Event('visibilitychange')); return 1;`); await wait(350);
  eq('لا تكرار للنسخة في نفس اليوم', await ev('window.__autoWrites.length'), 1);
  const abDoc = await getDoc();
  eq('تاريخ آخر نسخة محفوظ', abDoc && abDoc.settings.lastAutoBackupDate, today);
  await shot('settings-autobackup');
  await click('[data-act="toggle-autobackup"]'); await wait(450);
  eq('إشعار إيقاف النسخ اليومي', await toast(), 'تم إيقاف النسخ اليومي التلقائي');
  eq('مفتاح النسخ اليومي مطفأ', await ev(`document.querySelector('[data-act="toggle-autobackup"]').classList.contains('on')`), false);

  /* 3) مخزون قديم (بلا وسم seed) فيه البيانات التجريبية + حساب حقيقي → تُحذف التجريبية فقط */
  await putDoc({
    app: 'daftar-ledger', version: 1, savedAt: '2026-12-19T10:00:00.000Z', seq: 100,
    people: [
      { id: 1, name: 'أحمد العتيبي', subtitle: 'صديق العمل — حساب شخصي', txs: [
        { id: 3, amount: 1000, positive: true, date: '2026-12-15', note: 'سلفة لتجديد عقد الإيجار' },
        { id: 2, amount: 500, positive: false, date: '2026-12-10', note: 'دفع قيمة فواتير مشتركة' },
        { id: 1, amount: 750, positive: true, date: '2026-12-02', note: 'حجز تذاكر السفر' }
      ] },
      { id: 2, name: 'سارة المنصور', subtitle: 'حساب شخصي', txs: [{ id: 4, amount: 2100, positive: true, date: '2026-12-12', note: '' }, { id: 20, amount: 250, positive: true, date: '2026-12-18', note: 'حركة أُضيفت لاحقاً' }] },
      { id: 3, name: 'خالد الدوسري', subtitle: 'حساب شخصي', txs: [{ id: 5, amount: 900, positive: false, date: '2026-12-08', note: '' }] },
      { id: 4, name: 'نورة القحطاني', subtitle: 'حساب شخصي', txs: [{ id: 6, amount: 1000, positive: true, date: '2026-12-05', note: '' }] },
      { id: 9, name: 'حساب حقيقي', subtitle: 'حساب شخصي', txs: [{ id: 10, amount: 250, positive: true, date: '2026-12-19', note: 'عملية حقيقية' }] }
    ],
    notes: [
      { id: 1, tag: 'positive', label: 'أحمد العتيبي', date: '18 ديسمبر 2026', text: 'موعد استلام الدفعة المتبقية من الإيجار نهاية الشهر.' },
      { id: 2, tag: 'negative', label: 'خالد الدوسري', date: '14 ديسمبر 2026', text: 'مراجعة فواتير الصيانة المشتركة قبل التسوية النهائية.' },
      { id: 3, tag: 'general', label: 'ملاحظة عامة', date: '10 ديسمبر 2026', text: 'تصدير نسخة احتياطية للحسابات كل يوم جمعة.' },
      { id: 9, tag: 'general', label: 'ملاحظة عامة', date: '19 ديسمبر 2026', text: 'ملاحظة حقيقية' }
    ],
    settings: baseSettings()
  });
  eq('إعادة التحميل ببيانات قديمة', await reload(), 'app'); await wait(700);
  eq('حُذفت الحسابات التجريبية (حتى المعدّلة) وبقي الحقيقي', await names(), ['حساب حقيقي']);
  eq('مبلغ الحساب الحقيقي', await amounts(), ['250 ر.ي']);
  const docAfter = await getDoc();
  eq('وسم الإصدار حُدّث في قاعدة البيانات', docAfter && docAfter.seed, 2);
  eq('عدد الحسابات في قاعدة البيانات', docAfter && docAfter.people.length, 1);
  eq('عدد الملاحظات في قاعدة البيانات', docAfter && docAfter.notes.length, 1);
  await click('.bar-item[data-tab="1"]'); await wait(550);
  eq('بقي الحساب الحقيقي في الملاحظات', await ev(`[].map.call(document.querySelectorAll('.tab-pane .card p.t-body'), function(p){ return p.textContent.trim(); })`), ['ملاحظة حقيقية']);
  await click('.bar-item[data-tab="0"]'); await wait(550);

  /* ============================================================
     M. لا أخطاء في الكونسول
     ============================================================ */
  section('M. سجل الأخطاء');
  eq('لا أخطاء أو استثناءات في الكونسول', logs, []);

  if (R.sec) console.log('   ↳ ' + R.sec + ': ' + R.secPass + ' ✓ / ' + R.secFail + ' ✗');
  console.log('\n════════════════════════════════════════');
  console.log('النتيجة النهائية: ' + R.pass + ' ناجح ✓   |   ' + R.fail + ' فاشل ✗');
  if (R.fail) {
    console.log('\nالاختبارات الفاشلة:');
    R.fails.forEach((f, i) => console.log('  ' + (i + 1) + '. ' + f));
  }
  console.log('الصور: ' + SHOTS);
  console.log('════════════════════════════════════════');

  ws.close();
  proc.kill();
  process.exit(R.fail ? 1 : 0);
})().catch(e => {
  console.error('TEST CRASHED:', e);
  process.exit(2);
});
