// Kulego end-to-end tests. Run: cd tests && npm install && npx playwright install chromium && node e2e.cjs
// Optional: node e2e.cjs <filter>  (runs tests whose name contains the filter)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const WEB_PORT = 8124, PEER_PORT = 9124;
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css',
  '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.md': 'text/plain' };

// ---------- tiny static server; index.html gets a test hook so tests can read game state ----------
function startWeb() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/') p = '/index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      let body = fs.readFileSync(f);
      if (p === '/index.html') {
        body = body.toString().replace('try{await RAPIER.init()', 'window.__T={ev:x=>eval(x)};try{await RAPIER.init()');
      }
      rsp.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      rsp.end(body);
    });
    srv.listen(WEB_PORT, '127.0.0.1', () => res(srv));
  });
}
let peerSrv = null;
function startPeer() {
  if (peerSrv) return Promise.resolve();
  const { PeerServer } = require('peer');
  return new Promise(res => { peerSrv = PeerServer({ port: PEER_PORT, host: '127.0.0.1', path: '/' }, () => res()); });
}

// ---------- Firebase emulators (auth + firestore with firestore.rules); never the real project ----------
const FBH = { auth: 'http://127.0.0.1:9099/identitytoolkit.googleapis.com', tok: 'http://127.0.0.1:9099/securetoken.googleapis.com', fs: 'http://127.0.0.1:8080', pid: 'demo-kulego' };
let emu = null;
async function startEmu() {
  if (emu) return;
  const { spawn } = require('child_process');
  emu = spawn(path.join(__dirname, 'node_modules/.bin/firebase'), ['emulators:start', '--only', 'auth,firestore', '--project', 'demo-kulego'], { cwd: ROOT, stdio: 'ignore', detached: true });
  for (let i = 0; i < 120; i++) {
    try { const [a, b] = await Promise.all([fetch('http://127.0.0.1:8080/'), fetch('http://127.0.0.1:9099/')]); if (a.ok && b.status) return; } catch (e) {}
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error('Firebase emülatörü açılmadı');
}
function stopEmu() { if (emu) try { process.kill(-emu.pid, 'SIGTERM'); } catch (e) {} emu = null; }

// ---------- helpers ----------
let browser;
const URL0 = `http://127.0.0.1:${WEB_PORT}/index.html`;
async function open(opt = {}) {
  const ctx = await browser.newContext({ locale: opt.locale || 'tr-TR', viewport: opt.viewport || { width: 375, height: 740 }, hasTouch: !!opt.touch });
  if (opt.fb) await ctx.addInitScript(`window.__FBH=${JSON.stringify({ ...FBH, ...(opt.gid ? { gid: opt.gid } : {}), ...(opt.tour ? { tour: opt.tour } : {}) })}`);
  if (opt.init) await ctx.addInitScript(opt.init);
  if (opt.peer) await ctx.addInitScript(`window.__PEER={host:'127.0.0.1',port:${PEER_PORT},path:'/',secure:false,debug:0}`);
  const page = await ctx.newPage();
  page.errors = []; page.external = [];
  page.on('pageerror', e => page.errors.push(e.message));
  // Everything must come from the app itself: record and block any other host.
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.protocol === 'data:' || u.protocol === 'blob:') return r.continue();
    page.external.push(u.href); return r.abort();
  });
  if (!opt.askTerms) await ctx.addInitScript(`localStorage.setItem('bk_terms','1')`);   // the online rules are already accepted
  if (opt.storage) await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, opt.storage);
  await page.goto(URL0);
  await page.waitForSelector('#s-splash.on', { timeout: 30000 });
  return page;
}
const ev = (p, code) => p.evaluate(c => window.__T.ev(c), code);
async function until(p, code, ms = 8000, step = 100) {
  const t0 = Date.now();
  for (;;) { const v = await ev(p, code); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + code); await p.waitForTimeout(step); }
}
const screen = p => ev(p, 'screen');
const st = p => ev(p, 'state');

// Real input: finds a loose, visible block and drags it out with the mouse (or touch pointer events).
async function pullWithPointer(p, touch) {
  for (let turn = 0; turn < 8; turn++) {
    const c = await ev(p, `(()=>{const lf=lockedFrom();for(let l=2;l<lf;l++)for(const b of levels[l]){if(b.slip>=.15)continue;
      const t=b.body.translation(),r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();
      const s0=scr(new THREE.Vector3(t.x,t.y,t.z)),s1=scr(new THREE.Vector3(t.x,t.y,t.z).add(ax)),d=s1.clone().sub(s0);
      if(d.length()<40||s0.x<30||s0.x>innerWidth-30||s0.y<90||s0.y>innerHeight-120)continue;
      if(pick(s0.x,s0.y)!==b)continue;return {i:blocks.indexOf(b),x:s0.x,y:s0.y,dx:d.x,dy:d.y,len:d.length()}}return null})()`);
    if (!c) { await ev(p, 'theta+=.7'); await p.waitForTimeout(150); continue; }
    const steps = 40, k = 1.7 * c.len, ux = c.dx / c.len, uy = c.dy / c.len;
    if (touch) {
      const fire = (type, x, y) => p.evaluate(([type, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(type,
        { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true })), [type, x, y]);
      await fire('pointerdown', c.x, c.y);
      for (let i = 1; i <= steps; i++) { await fire('pointermove', c.x + ux * k * i / steps, c.y + uy * k * i / steps); await p.waitForTimeout(25); }
      await p.waitForTimeout(400);
      await fire('pointerup', c.x + ux * k, c.y + uy * k);
    } else {
      await p.mouse.move(c.x, c.y); await p.mouse.down();
      for (let i = 1; i <= steps; i++) { await p.mouse.move(c.x + ux * k * i / steps, c.y + uy * k * i / steps); await p.waitForTimeout(25); }
      await p.waitForTimeout(400); await p.mouse.up();
    }
    const s = await st(p);
    if (s !== 'play') return { block: c.i, state: s };
    await ev(p, 'theta+=.7');
  }
  return null;
}
async function placeWithPointer(p) {
  await until(p, `state==='place'||state==='settle'||state==='play'||state==='over'||state==='handoff'`, 6000);
  if (await st(p) === 'place') {
    const g = await ev(p, `(()=>{const s=scr(ghosts[0].position);return {x:s.x,y:s.y}})()`);
    await p.mouse.click(g.x, g.y);
  }
  await until(p, `state==='play'||state==='over'||state==='handoff'||state==='wait'`, 9000);
}
async function startSingle(p, extra = '', seed = 4242) { await ev(p, `${extra};startGame('single','orta',${seed})`); await until(p, `screen==='game'&&state==='play'`); }
async function knockOver(p) { await ev(p, `for(const b of levels[levels.length-1])b.body.applyImpulse({x:40,y:0,z:25},true)`); }

// ---------- tests ----------
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('açılış: dış bağlantı olmadan yüklenir, hata yok', async () => {
  const p = await open();
  if (p.external.length) throw new Error('dış istek: ' + p.external.join(', '));
  const font = await p.evaluate(() => document.fonts.check("700 20px 'Baloo 2'"));
  if (!font) throw new Error('Baloo 2 yazı tipi yüklenmedi');
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

test('oyun başlangıcı: tek oyuncu açılır, kule ayakta', async () => {
  const p = await open();
  await p.click('#s-splash .big'); await p.click('text=Tek Oyuncu'); await p.click('#b-start1');
  await until(p, `screen==='game'&&state==='play'`);
  if (await ev(p, 'checkFall()')) throw new Error('kule başlangıçta devrik');
});

test('fizik: yeni kule kendi kendine oynamaz (3 sn)', async () => {
  const p = await open();
  const r = await ev(p, `(()=>{build('zor',11);const P=blocks.map(b=>{const t=b.body.translation();return [t.x,t.y,t.z]});for(const b of blocks)b.body.wakeUp();
    let mm=0;for(let i=0;i<720;i++){world.step();mm=Math.max(mm,maxMotion())}let d=0;blocks.forEach((b,i)=>{const t=b.body.translation();d=Math.max(d,Math.hypot(t.x-P[i][0],t.y-P[i][1],t.z-P[i][2]))});return {mm,d,fall:checkFall()}})()`);
  if (r.fall || r.mm > 0.08 || r.d > 0.01) throw new Error('kule oynuyor: ' + JSON.stringify(r));
});

test('blok seçme: dokununca seçilir, oklar çıkar', async () => {
  const p = await open(); await startSingle(p);
  const c = await ev(p, `(()=>{for(let l=3;l<NL;l++)for(const b of levels[l]){const t=b.body.translation();const s=scr(new THREE.Vector3(t.x,t.y,t.z));
    if(s.x>30&&s.x<innerWidth-30&&s.y>90&&s.y<innerHeight-120&&pick(s.x,s.y)===b)return {x:s.x,y:s.y}}return null})()`);
  if (!c) throw new Error('blok ekranda bulunamadı');
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.waitForTimeout(150);
  const sel = await ev(p, `!!sel&&arrows[0].visible`); await p.mouse.up();
  if (!sel) throw new Error('blok seçilmedi');
});

test('blok çekme + yerleştirme (fare): kule uzar, skor 1', async () => {
  const p = await open(); await startSingle(p, 'S.stack=true');
  const r = await pullWithPointer(p, false); if (!r) throw new Error('çekilebilir blok bulunamadı');
  await placeWithPointer(p);
  const s = await ev(p, `({state,score:scores[0],lv:levels.length})`);
  if (s.state !== 'play' || s.score !== 1 || s.lv !== 19) throw new Error(JSON.stringify(s));
});

test('blok çekme (dokunmatik): kutuya atma modu', async () => {
  const p = await open({ touch: true }); await startSingle(p, 'S.stack=false');
  const r = await pullWithPointer(p, true); if (!r) throw new Error('çekilebilir blok bulunamadı');
  await until(p, `state==='play'||state==='over'`, 9000);
  const s = await ev(p, `({state,score:scores[0],lv:levels.length,out:blocks.filter(b=>b.out).length})`);
  if (s.state !== 'play' || s.score !== 1 || s.lv !== 18 || s.out !== 1) throw new Error(JSON.stringify(s));
});

test('üst katlardan çekme: kule devrilmez (iki mod, 8 deneme)', async () => {
  const p = await open();
  const bad = [];
  for (let t = 0; t < 8; t++) {
    await ev(p, `S.stack=${t % 2 === 0};startGame('single','orta')`);
    const lv = await ev(p, `(()=>{const lf=lockedFrom();const c=[];for(let l=0;l<lf;l++)for(const b of levels[l])if(b.slip<.15)c.push(b);c.sort((a,b)=>b.level-a.level);const b=c[${t}%Math.min(6,c.length)];
      const tt=b.body.translation(),r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();
      drag={b,id:1,start:new THREE.Vector3(tt.x,tt.y,tt.z),ax,dir:new THREE.Vector2(1,0),len:50,x0:0,y0:0,target:0,armed:true,t0:0,sg:1};setSel(b);armBlock(b);return b.level})()`);
    for (let i = 0; i < 50 && await st(p) === 'play'; i++) { await ev(p, 'if(drag)drag.target=Math.min(3.4,drag.target+.25)'); await p.waitForTimeout(80); }
    for (let i = 0; i < 90; i++) { const s = await st(p); if (s === 'place') await ev(p, 'placeAt(carry.free[0])'); if (s === 'play' || s === 'over') break; await p.waitForTimeout(100); }
    await p.waitForTimeout(1500);
    if (await st(p) === 'over') bad.push(lv);
    await ev(p, 'drag=null;setSel(null)');
  }
  if (bad.length) throw new Error('devrilen denemeler (kat): ' + bad.join(','));
});

// Regression: a tight block pulled out at full speed used to drag the top row off the tower ("kule devrildi").
test('sıkı blok çekilince üstteki bloklar sürüklenmez (orta/zor, 2 mod, üst 2 sıra)', async () => {
  const p = await open();
  const r = await ev(p, `(()=>{const bad=[];let n=0;
   for(const dk of ['orta','zor'])for(const stk of [true,false])for(const seed of [444]){
    startGame('single',dk,seed,stk);const ids=[];const lf=lockedFrom();for(let l=lf-2;l<lf;l++)for(const b of levels[l])ids.push(blocks.indexOf(b));
    for(const id of ids){startGame('single',dk,seed,stk);const b=blocks[id];
     const tt=b.body.translation(),r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();
     drag={b,id:1,start:new THREE.Vector3(tt.x,tt.y,tt.z),ax,dir:new THREE.Vector2(1,0),len:50,x0:0,y0:0,target:3.4,armed:true,t0:0,sg:1};setSel(b);armBlock(b);
     for(let i=0;i<240*4;i++){physStep();if(state==='place')placeAt(carry.free[0]);if(state==='settle'||checkFall())break}
     for(let i=0;i<240;i++)world.step();
     n++;if(checkFall())bad.push(dk+(stk?'/üst':'/kutu')+'/'+seed+'/k'+b.level+'/'+state);drag=null;setSel(null)}}
   return {n,bad}})()`);
  if (r.bad.length) throw new Error(`${r.bad.length}/${r.n} çekişte kule devrildi: ` + r.bad.slice(0, 8).join(', '));
});

// Regression (phone report): a block pulled far and let go hung off the tower, dropped on the table and ended the game.
test('çekip bırakılan blok: neredeyse çıktıysa alınır, yarıda bırakılan yerinde kalır, düşerse kule yıkıldı denmez', async () => {
  const p = await open();
  for (const stk of [true, false]) {
    // 1) let go at 1.5 out -> the block is taken
    await startSingle(p, `S.stack=${stk}`);
    await ev(p, `(()=>{const b=levels.slice(4,12).flat().find(x=>x.slip<.15);const tt=b.body.translation(),r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();
      drag={b,id:9,start:new THREE.Vector3(tt.x,tt.y,tt.z),ax,dir:new THREE.Vector2(1,0),len:50,x0:0,y0:0,target:1.85,armed:true,t0:0,sg:1};setSel(b);armBlock(b);window.__b=b})()`);
    await until(p, `Math.abs((pos(__b).x-drag.start.x)*drag.ax.x+(pos(__b).z-drag.start.z)*drag.ax.z)>1.75`, 8000);
    await ev(p, `up({pointerId:9,clientX:0,clientY:0})`);
    for (let i = 0; i < 80; i++) { const s = await st(p); if (s === 'place') await ev(p, 'placeAt(carry.free[0])'); if (s === 'play' || s === 'over') break; await p.waitForTimeout(100); }
    let r = await ev(p, '({state,score:scores[0]})');
    if (r.state !== 'play' || r.score !== 1) throw new Error('bırakılan blok alınmadı: ' + JSON.stringify(r));
    // 2) a touched block knocked off the tower on its own -> taken, not "kule devrildi"
    await startSingle(p, `S.stack=${stk}`);
    await ev(p, `(()=>{const b=levels.slice(5,13).flat().find(x=>x.slip<.15);armBlock(b);b.body.lockRotations(false,true);b.col.setFriction(b.fr);
      const t=b.body.translation(),r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();
      b.body.setTranslation({x:t.x+ax.x*2.3,y:t.y,z:t.z+ax.z*2.3},true);b.body.wakeUp()})()`);
    for (let i = 0; i < 80; i++) { const s = await st(p); if (s === 'place') await ev(p, 'placeAt(carry.free[0])'); if (s === 'over' || (i > 5 && s === 'play')) break; await p.waitForTimeout(100); }
    r = await ev(p, '({state,score:scores[0]})');
    if (r.state !== 'play' || r.score !== 1) throw new Error('düşen blok kuleyi bitirdi: ' + JSON.stringify(r));
  }
});

test('yarıya kadar çekip bırakılan blok yerinde kalır', async () => {
  const p = await open(); await startSingle(p, 'S.stack=true');
  await ev(p, `(()=>{const b=levels.slice(4,12).flat().find(x=>x.slip<.15);const tt=b.body.translation(),r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();
    drag={b,id:9,start:new THREE.Vector3(tt.x,tt.y,tt.z),ax,dir:new THREE.Vector2(1,0),len:50,x0:0,y0:0,target:1.2,armed:true,t0:0,sg:1};setSel(b);armBlock(b);window.__b=b})()`);
  await until(p, `Math.abs((pos(__b).x-drag.start.x)*drag.ax.x+(pos(__b).z-drag.start.z)*drag.ax.z)>1.1`, 8000);
  await ev(p, `up({pointerId:9,clientX:0,clientY:0})`); await p.waitForTimeout(2000);
  const r = await ev(p, '({state,score:scores[0],lv:__b.level})');
  if (r.state !== 'play' || r.score !== 0 || r.lv < 0) throw new Error(JSON.stringify(r));
});

test('yerleştirme: yer seçilir, Zor modda parmakla kaydırılır, Kolay modda kaymaz', async () => {
  const p = await open();
  for (const [dk, want] of [['zor', .9], ['orta', .35], ['kolay', 0]]) {
    await ev(p, `S.stack=true;startGame('single','${dk}',4242)`); await until(p, `state==='play'`);
    await ev(p, `(()=>{const b=levels.slice(4,14).flat().find(x=>x.slip<.15)||levels[5][1];const r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();
      const t=b.body.translation();b.body.setTranslation({x:t.x+ax.x*2.2,y:t.y,z:t.z+ax.z*2.2},true);startCarry(b,ax);window.__b=b})()`);
    await until(p, `state==='place'&&ghosts.length>0`, 8000);
    const g = await ev(p, `(()=>{const g=ghosts[0],s=scr(g.position),e=scr(g.position.clone().add(rowAxis(carry))).sub(s);return {x:s.x,y:s.y,dx:e.x,dy:e.y,slot:g.userData.slot,home:[g.position.x,g.position.z],ax:[rowAxis(carry).x,rowAxis(carry).z]}})()`);
    await p.mouse.move(g.x, g.y); await p.mouse.down();
    for (let i = 1; i <= 10; i++) { await p.mouse.move(g.x + g.dx * 2 * i / 10, g.y + g.dy * 2 * i / 10); await p.waitForTimeout(20); }
    await p.mouse.up();
    await until(p, `state==='settle'||state==='play'||state==='over'`, 6000);
    const end = await ev(p, `[pos(__b).x,pos(__b).z]`);
    const off = (end[0] - g.home[0]) * g.ax[0] + (end[1] - g.home[1]) * g.ax[1];
    if (Math.abs(off - want) > .12) throw new Error(`${dk}: kayma ${off.toFixed(2)}, beklenen ${want}`);
  }
});

test('oyun başında Üste Ekle / Kutuya At seçilir ve oyuna uygulanır', async () => {
  const p = await open();
  await p.click('#s-splash .big'); await p.click('text=Tek Oyuncu');
  await p.click('#s-single .stk [data-s="0"]');
  if (await ev(p, 'S.stack') !== false) throw new Error('seçim kaydedilmedi');
  await p.click('#b-start1'); await until(p, `state==='play'`);
  if (await ev(p, 'stackMode') !== false || !(await ev(p, 'boxGrp.visible'))) throw new Error('kutu modu uygulanmadı');
  await ev(p, `toMenu();show('multi')`);
  if (!(await p.isVisible('#s-multi .stk [data-s="0"].on'))) throw new Error('çok oyunculu ekranda seçim görünmüyor');
});

test('devrilme algılama + skor kaydı', async () => {
  const p = await open(); await startSingle(p);
  await ev(p, 'scores[0]=5');
  await knockOver(p);
  await until(p, `state==='over'`, 6000);
  await until(p, `screen==='result'`, 6000);
  const saved = await ev(p, `JSON.parse(localStorage.getItem('bk_scores')).orta[0].s`);
  if (saved !== 5) throw new Error('skor kaydedilmedi: ' + saved);
});

// Regression (phone report): when the tower fell, physics for all blocks blocked each frame; screen and sound locked up.
test('kule çevrilince ışık kamerayla döner (ters taraf kararmaz)', async () => {
  const p = await open(); await startSingle(p);
  const r = await ev(p, `[0.6,2.2,3.74,5.3].map(th=>{theta=th;placeCam();const s=sun.position.clone().sub(camT).normalize(),c=cam.position.clone().sub(camT).normalize();return +s.dot(c).toFixed(3)})`);
  if (new Set(r).size !== 1) throw new Error('ışık açısı değişiyor: ' + r);
});

test('kule yıkılınca fizik yükü sınırlı kalır, sonuç ekranı gelir', async () => {
  const p = await open(); await startSingle(p, 'S.stack=false');
  // cost of the physics in one frame, before and after the game is over, for the same falling tower
  const r = await ev(p, `(()=>{for(const b of levels[9])b.body.applyImpulse({x:60,y:0,z:30},true);
    const run=()=>{const ms=[];for(let f=0;f<20;f++){const t0=performance.now();tick(performance.now(),.05);ms.push(performance.now()-t0)}ms.sort((a,b)=>a-b);return ms[10]};
    const before=(()=>{const ms=[];for(let f=0;f<20;f++){const t0=performance.now();for(let i=0;i<12;i++)physStep();ms.push(performance.now()-t0)}ms.sort((a,b)=>a-b);return ms[10]})();
    gameOver('fall');const after=run();return {before:+before.toFixed(1),after:+after.toFixed(1)}})()`);
  if (!(r.after < r.before / 2.5)) throw new Error('yük azalmadı: ' + JSON.stringify(r));
  await until(p, `screen==='result'`, 30000);
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

test('blok taşınırken kule yıkılırsa oyun biter, taşınan blok havada kalmaz', async () => {
  const p = await open();
  for (const stk of [true, false]) {
    await startSingle(p, `S.stack=${stk}`);
    await ev(p, `(()=>{const b=levels.slice(4,12).flat().find(x=>x.slip<.15);const r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();
      const t=b.body.translation();b.body.setTranslation({x:t.x+ax.x*2.2,y:t.y,z:t.z+ax.z*2.2},true);startCarry(b,ax);window.__b=b;
      for(const x of levels[levels.length-2])x.body.applyImpulse({x:60,y:0,z:30},true)})()`);
    await until(p, `state==='over'`, 8000);
    await until(p, `screen==='result'`, 30000);
    const r = await ev(p, `({state,screen,carry:!!carry,kin:__b.body.isKinematic(),ghosts:ghosts.length})`);
    if (r.state !== 'over' || r.screen !== 'result' || r.carry || r.kin || r.ghosts) throw new Error(JSON.stringify(r));
  }
});

test('düşük FPS (CPU 6x yavaş): blok çekme çalışır, kule durur', async () => {
  const p = await open(); const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await startSingle(p, 'S.stack=true');
  await p.waitForTimeout(2000);
  if (await st(p) !== 'play') throw new Error('kule kendiliğinden devrildi');
  const r = await pullWithPointer(p, false);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (!r) throw new Error('çekilebilir blok bulunamadı');
  await placeWithPointer(p);
  if (await st(p) !== 'play') throw new Error('durum: ' + await st(p));
});

test('ayarlar kaydedilir ve yeniden açılışta korunur', async () => {
  const p = await open();
  await p.click('#s-splash .link');
  await p.click('#t-sound'); await p.click('#t-stack'); await p.fill('#t-name', 'Deneme');
  await p.reload(); await p.waitForSelector('#s-splash.on');
  const s = await ev(p, '({sound:S.sound,stack:S.stack,name:S.name})');
  if (s.sound !== false || s.stack !== false || s.name !== 'Deneme') throw new Error(JSON.stringify(s));
});

test('bozuk kayıtlar oyunu çökertmez', async () => {
  const p = await open({ storage: { bk_set: '{bozuk', bk_scores: '{"orta":[{"s":"x"},null,5]}', bk_opp: '"metin"' } });
  await ev(p, `show('scores')`); await ev(p, `openStats('',null)`); await until(p, `/Rakiplerim/.test($('#st-riv').textContent)`);
  await startSingle(p);
  if (p.errors.length) throw new Error(p.errors.join('; '));
  const n = await ev(p, 'myName()'); if (!/^Misafir\d{4}$/.test(n)) throw new Error('ad: ' + n);
});

test('profil fotoğrafı: küçültülür, büyük veri reddedilir', async () => {
  const p = await open();
  await p.click('#s-splash .link');
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d');
    g.fillStyle = '#c33'; g.fillRect(0, 0, 1200, 900); return c.toDataURL('image/png').split(',')[1]; });
  await p.setInputFiles('#t-file', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await until(p, `S.av==='photo'&&S.photo.length>0`);
  const len = await ev(p, 'S.photo.length'); if (len > 20000) throw new Error('fotoğraf çok büyük: ' + len);
  const rej = await ev(p, `avHTML({av:'photo',ph:'data:image/png;base64,'+'A'.repeat(70000)})===AV.m.svg`);
  if (!rej) throw new Error('büyük fotoğraf reddedilmedi');
});

test('verilerimi sil: kayıtlar temizlenir', async () => {
  const p = await open({ storage: { bk_scores: '{"orta":[{"s":7,"n":"X","d":"1"}]}', bk_opp: '[{"n":"Y","w":1,"l":0}]' } });
  await ev(p, `S.name='Ali';save()`);
  await p.click('#s-splash .link'); await p.click('#t-wipe'); await p.click('#t-wipe');
  const left = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('bk_') && k !== 'bk_set'));
  const name = await ev(p, 'S.name');
  if (left.length || name) throw new Error('silinmedi: ' + left.join(',') + ' ' + name);
});

test('WebGL bağlamı kaybolursa oyun duraklar, geri gelince çizim sürer', async () => {
  const p = await open(); await startSingle(p);
  await ev(p, `window.__lc=renderer.getContext().getExtension('WEBGL_lose_context');__lc.loseContext()`);
  await until(p, `screen==='pause'`, 3000);
  await ev(p, `__lc.restoreContext()`); await p.waitForTimeout(500);
  await p.click('#b-resume'); await p.waitForTimeout(800);
  if (await ev(p, 'renderer.getContext().isContextLost()')) throw new Error('bağlam geri gelmedi');
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

test('dil: telefon dili algılanır, Ayarlardan değişir, Arapça sağdan sola, seçim kalıcı', async () => {
  const p = await open({ locale: 'de-DE' });
  if (await p.textContent('#s-menu .btn.or') !== 'Einzelspieler') throw new Error('Almanca açılmadı');
  const q = await open({ locale: 'ja-JP' });
  if (await ev(q, 'LANG') !== 'en') throw new Error('desteklenmeyen dilde İngilizce açılmadı');
  await p.click('#s-splash .link');
  const seen = [];
  for (let i = 0; i < 6; i++) { await p.click('#t-lang'); seen.push(await ev(p, 'LANG+":"+document.documentElement.dir')); }
  if (seen.join(',') !== 'fr:ltr,es:ltr,ar:rtl,tr:ltr,en:ltr,de:ltr') throw new Error(seen.join(','));
  for (let i = 0; i < 3; i++) await p.click('#t-lang');   // de -> fr -> es -> ar
  await p.reload(); await p.waitForSelector('#s-splash.on');
  const r = await ev(p, `[LANG,document.documentElement.dir,document.querySelector('#s-menu .btn.or').textContent,myName()]`);
  if (r[0] !== 'ar' || r[1] !== 'rtl' || r[2] !== 'لاعب واحد' || !/^ضيف\d{4}$/.test(r[3])) throw new Error(JSON.stringify(r));
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

test('duraklatma ve devam', async () => {
  const p = await open(); await startSingle(p);
  await p.click('#pz'); if (await screen(p) !== 'pause') throw new Error('duraklamadı');
  await p.click('#b-resume'); if (await st(p) !== 'play') throw new Error('devam etmedi');
});

test('Android geri tuşu ve arka plan kancaları', async () => {
  const p = await open(); await startSingle(p);
  if (await ev(p, 'kulegoBack()') !== 'ok' || await screen(p) !== 'pause') throw new Error('oyunda geri → duraklat olmadı');
  await ev(p, 'kulegoBack()'); if (await st(p) !== 'play') throw new Error('duraklatmada geri → devam olmadı');
  await ev(p, 'kulegoPause()'); if (await screen(p) !== 'pause') throw new Error('arka plan → duraklat olmadı');
  await ev(p, `toMenu();show('settings')`); await ev(p, 'kulegoBack()');
  if (await ev(p, 'kulegoBack()') !== 'exit') throw new Error('menüde geri → çıkış olmadı');
});

test('aynı telefonda iki kişi: sıra devri sonrası kule ayakta', async () => {
  const p = await open(); await ev(p, `S.stack=true;startGame('two','orta')`);
  await p.click('#b-cont');
  const r = await pullWithPointer(p, false); if (!r) throw new Error('çekilebilir blok bulunamadı');
  await placeWithPointer(p);
  if (await screen(p) !== 'hand') throw new Error('sıra devri ekranı yok: ' + await screen(p));
  await p.click('#b-cont'); await p.waitForTimeout(3000);
  const s = await ev(p, '({state,cur,sc:scores})');
  if (s.state !== 'play' || s.cur !== 1 || s.sc[0] !== 1) throw new Error(JSON.stringify(s));
});

test('aynı telefonda seri: 3 maçta 2 kazanan, hamle süresi 15 sn, kaybeden sonraki maça başlar', async () => {
  const p = await open(); await ev(p, `S.turn=60;save();startGame('two','orta')`);
  if (await ev(p, 'turnSec') !== 15) throw new Error('hamle süresi: ' + await ev(p, 'turnSec'));
  await p.click('#b-cont');
  await ev(p, `gameOver('fall')`); await until(p, `screen==='result'`, 15000);   // player 0 knocked it over
  if (await p.textContent('#rv') !== '0 – 1') throw new Error('seri: ' + await p.textContent('#rv'));
  if (!/Sonraki/.test(await p.textContent('#b-again'))) throw new Error('düğme: ' + await p.textContent('#b-again'));
  await p.click('#b-again');
  let s = await ev(p, '({g:ser.g,w:ser.w,cur,screen,turnSec})');
  if (s.g !== 2 || s.cur !== 0 || s.screen !== 'hand' || s.w.join() !== '0,1' || s.turnSec !== 15) throw new Error(JSON.stringify(s));
  await p.click('#b-cont'); await ev(p, `cur=1;gameOver('time')`); await until(p, `screen==='result'`, 15000);   // player 1 runs out of time
  if (await p.textContent('#rv') !== '1 – 1' || !/Sonraki/.test(await p.textContent('#b-again'))) throw new Error('1-1 değil');
  await p.click('#b-again'); s = await ev(p, '({g:ser.g,cur})'); if (s.g !== 3 || s.cur !== 1) throw new Error(JSON.stringify(s));
  await p.click('#b-cont'); await ev(p, `gameOver('fall')`); await until(p, `screen==='result'`, 15000);   // player 1 loses the decider
  if (await p.textContent('#rv') !== '2 – 1' || !/seriyi kazandı/.test(await p.textContent('#rt')) || !/Tekrar/.test(await p.textContent('#b-again'))) throw new Error('seri sonu: ' + await p.textContent('#rt'));
  await p.click('#b-again'); s = await ev(p, '({g:ser.g,w:ser.w,cur})');
  if (s.g !== 1 || s.w.join() !== '0,0' || s.cur !== 0) throw new Error('yeni seri: ' + JSON.stringify(s));
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

for (const vp of [[320, 568], [360, 800], [412, 915], [768, 1024]]) {
  test(`ekran ${vp[0]}x${vp[1]}: hiçbir ekranda taşma yok`, async () => {
    const p = await open({ viewport: { width: vp[0], height: vp[1] } });
    const bad = [];
    for (const id of ['splash', 'menu', 'single', 'multi', 'online', 'room', 'settings', 'scores', 'help', 'hand', 'pen', 'pause', 'result', 'tour', 'stats', 'acc', 'rules', 'rep']) {
      await ev(p, id === 'stats' ? `openStats('',null)` : `netStop();show('${id}')`); if (id === 'online') await ev(p, 'netStop()');
      const o = await p.evaluate(w => [...document.querySelectorAll('.scr.on *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > w + 1).length, vp[0]);
      if (o) bad.push(id);
    }
    if (bad.length) throw new Error('taşan ekranlar: ' + bad.join(','));
  });
}

// ---------- online ----------
async function pair(fb = false) {
  await startPeer();
  const A = await open({ peer: true, fb }), B = await open({ peer: true, fb });
  await ev(A, `S.stack=true;S.turn=0;save()`); await ev(B, `S.stack=false;S.turn=30;save()`);
  await A.click('#s-splash .big'); await B.click('#s-splash .big');
  await A.click('text=Online Oyun'); await B.click('text=Online Oyun');
  await until(A, `screen==='game'`, 30000); await until(B, `screen==='game'`, 30000);
  await A.waitForTimeout(300);
  const act = (await ev(A, 'cur===netMe')) ? A : B, pas = act === A ? B : A;
  return { A, B, act, pas };
}
async function netTurn(act) {
  await ev(act, `(()=>{const b=levels[5][1];const r=b.body.rotation();const ax=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));ax.y=0;ax.normalize();const t=b.body.translation();b.body.setTranslation({x:t.x+ax.x*2.2,y:t.y,z:t.z+ax.z*2.2},true);startCarry(b,ax)})()`);
  for (let i = 0; i < 60; i++) { const s = await st(act); if (s === 'place') await ev(act, 'placeAt(carry.free[0])'); if (s === 'wait') return; await act.waitForTimeout(150); }
  throw new Error('tur bitmedi');
}

test('online: eşleşme, kurallar eşit, sıra devri, konumlar aynı', async () => {
  const { A, B, act, pas } = await pair();
  const ra = await ev(A, '({stack:stackMode,turn:turnSec})'), rb = await ev(B, '({stack:stackMode,turn:turnSec})');
  if (JSON.stringify(ra) !== JSON.stringify(rb)) throw new Error('kurallar farklı: ' + JSON.stringify([ra, rb]));
  await netTurn(act);
  await until(pas, `state==='play'&&cur===netMe`, 5000);
  const [pa, pb] = await Promise.all([act, pas].map(p => ev(p, 'blocks.map(b=>{const t=b.body.translation();return [t.x,t.y,t.z]})')));
  let d = 0; pa.forEach((v, i) => v.forEach((x, j) => d = Math.max(d, Math.abs(x - pb[i][j]))));
  if (d > 1e-6) throw new Error('konum farkı ' + d);
  const sc = await ev(pas, 'scores'); if (sc[1 - await ev(pas, 'netMe')] !== 1) throw new Error('skor eşitlenmedi ' + sc);
  await pas.waitForTimeout(2000);
  if (await st(pas) !== 'play') throw new Error('devir sonrası kule devrildi');
  for (const p of [A, B]) if (p.errors.length) throw new Error(p.errors.join('; '));
  await A.context().close(); await B.context().close();
});

test('online seri: iki tarafta aynı skor, kaybeden başlar, seri bitince kayıt', async () => {
  const { A, B, act, pas } = await pair();
  for (const p of [A, B]) if (await ev(p, 'turnSec') !== 15) throw new Error('hamle süresi 15 değil');
  const loserIdx = await ev(act, 'netMe');
  for (let g = 1; g <= 2; g++) {
    const who = (await ev(A, 'cur===netMe')) ? A : B;
    if (await ev(who, 'netMe') !== loserIdx) throw new Error(`maç ${g}: kaybeden başlamadı`);
    await ev(who, `gameOver('fall')`);
    await until(A, `screen==='result'`, 15000); await until(B, `screen==='result'`, 15000);
    const [wa, wb] = await Promise.all([A, B].map(p => ev(p, 'ser.w.join()')));
    if (wa !== wb || wa.split(',')[1 - loserIdx] !== String(g)) throw new Error(`maç ${g} seri: ${wa} / ${wb}`);
    if (g === 1) {
      if (!/Sonraki/.test(await pas.textContent('#b-again'))) throw new Error('sonraki maç düğmesi yok');
      if (await ev(A, 'getOpp().length') !== 0) throw new Error('seri bitmeden kayıt yapıldı');
      await pas.click('#b-again');
      await until(A, `screen==='game'&&ser.g===2`, 15000); await until(B, `screen==='game'&&ser.g===2`, 15000);
    }
  }
  const t = await pas.textContent('#rt'); if (!/Kazandın/.test(t)) throw new Error('kazanan: ' + t);
  if (!/Kaybettin/.test(await act.textContent('#rt'))) throw new Error('kaybeden başlık');
  const o = await ev(pas, 'getOpp()[0]'); if (!o || o.w !== 1 || o.l !== 0) throw new Error('kayıt: ' + JSON.stringify(o));
  await act.click('#b-again');
  await until(A, `screen==='game'&&ser.g===1&&ser.w.join()==='0,0'`, 15000); await until(B, `screen==='game'&&ser.g===1&&ser.w.join()==='0,0'`, 15000);
  for (const p of [A, B]) if (p.errors.length) throw new Error(p.errors.join('; '));
  await A.context().close(); await B.context().close();
});

test('online: hatalı ve tekrarlanan mesajlar reddedilir', async () => {
  const { A, B, act, pas } = await pair();
  const before = await ev(pas, 'JSON.stringify({state,cur,sc:scores,lv:levels.length})');
  const raw = s => ev(act, `net.conn.send(${JSON.stringify(s)})`);
  for (const m of ['{bozuk json', '123', 'null', '[]', '{"t":5}', '{"t":"p","p":"x"}', '{"t":"p","p":[1,2,3]}',
    JSON.stringify({ t: 'p', p: Array(54 * 7).fill(1e9) }), JSON.stringify({ t: 'turn', n: 1, p: Array(54 * 7).fill(0), lv: [], sc: [1, 0], gt: 1 }),
    JSON.stringify({ t: 'turn', n: 1, p: Array(54 * 7).fill(NaN), lv: Array(54).fill([0, 0]), sc: [99, 0], gt: 1 }),
    JSON.stringify({ t: 'hi', n: '<img src=x onerror=alert(1)>', av: 'photo', ph: 'javascript:alert(1)' }),
    JSON.stringify({ t: 'start', seed: 'x', first: 9 }), JSON.stringify({ t: 'start', seed: 5, first: 0, stack: true, ts: 0 }),
    JSON.stringify({ t: 'hi', n: 'Başka', av: 'm' }), JSON.stringify({ t: 'over', r: 'hile' }), 'x'.repeat(200000)]) await raw(m);
  const opp = await ev(pas, 'net.opp.n'); if (opp === 'Başka' || /</.test(opp)) throw new Error('rakip adı değişti: ' + opp);
  await pas.waitForTimeout(800);
  const after = await ev(pas, 'JSON.stringify({state,cur,sc:scores,lv:levels.length})');
  if (before !== after) throw new Error('durum değişti: ' + before + ' → ' + after);
  if (pas.errors.length) throw new Error('hata: ' + pas.errors.join('; '));
  // a real turn still works afterwards, and replaying it is ignored
  await ev(act, `window.__lastTurn=null;const _s=netSend;netSend=m=>{if(m&&m.t==='turn')window.__lastTurn=JSON.stringify(m);_s(m)}`);
  await netTurn(act);
  await until(pas, `state==='play'&&cur===netMe`, 5000);
  const sc1 = await ev(pas, 'JSON.stringify(scores)');
  await ev(act, `net.conn.send(window.__lastTurn)`); await pas.waitForTimeout(500);
  if (await ev(pas, 'JSON.stringify(scores)') !== sc1 || await st(pas) !== 'play') throw new Error('tekrarlanan tur kabul edildi');
  await A.context().close(); await B.context().close();
});

test('online: bağlantı kopması (rakip kapatır / sessiz kopma)', async () => {
  let { A, B, act, pas } = await pair();
  await act.context().close();
  await until(pas, `screen==='result'`, 30000).catch(async e => { throw new Error('kapatma: ' + await ev(pas, 'JSON.stringify({screen,state,mode,open:net&&net.open})')) });
  const t = await pas.textContent('#rs'); if (!/ayrıldı/.test(t)) throw new Error('mesaj: ' + t);
  await pas.context().close();
  ({ A, B, act, pas } = await pair());
  // silent drop: the other side stops answering (no close event)
  await ev(act, `net.conn.send=()=>{};clearInterval(hbT);net.conn.off('data')`);
  await until(pas, `screen==='result'`, 35000);
  await A.context().close(); await B.context().close();
});

test('online: sırası gelen oyuncu oynamazsa süre kuralı işler', async () => {
  const { A, B, act, pas } = await pair();
  await ev(pas, 'turnSec=1;waitSec=1;timeLeft=1');
  await until(pas, `state==='over'&&reason==='time'&&loser!==netMe`, 20000);
  await A.context().close(); await B.context().close();
});

test('rakip bulunamazsa Bot ile oynanır: Bot blok çeker, seri sürer, puan ve rapor yok', async () => {
  const p = await open({ fb: true, init: 'window.__BOT_WAIT=1500' });   // (no peer server here: the search can't find anyone)
  await ev(p, `show('online')`);
  await until(p, `mode==='bot'&&screen==='game'`, 15000);
  const info = await ev(p, `({n:P[1].n,ts:turnSec,hint:$('#hintt').textContent,cur})`);
  if (info.n !== 'Bot' || info.ts !== 15) throw new Error('bot maçı: ' + JSON.stringify(info));
  for (let turn = 0; turn < 2; turn++) {
    if (await ev(p, 'cur') === 0) {
      // the player's own turn: touching is allowed
      const r = await pullWithPointer(p, false); if (!r) throw new Error('oyuncu blok çekemedi');
      await placeWithPointer(p);
    }
    await until(p, `cur===1||state==='over'`, 15000);
    if (await st(p) === 'over') throw new Error('kule erken yıkıldı');
    // the bot's turn: the hint says so and the player can't grab a block
    if (!/Bot/.test(await p.textContent('#hintt'))) throw new Error('bot sırası yazmıyor');
    await ev(p, `(()=>{const b=levels[3][1],s=scr(pos(b));canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId:9,clientX:s.x,clientY:s.y,bubbles:true}));canvas.dispatchEvent(new PointerEvent('pointerup',{pointerId:9,clientX:s.x,clientY:s.y,bubbles:true}))})()`);
    const sc0 = await ev(p, 'scores[1]'), tb = Date.now();
    await until(p, `(cur===0&&state==='play'&&scores[1]===${sc0 + 1})||state==='over'`, 30000);
    if (await st(p) === 'over') break;   // the bot knocked the tower over: it loses, like a player would
  }
  // whoever made the tower fall loses this game; the series goes on and the loser starts the next one
  const botFell = await st(p) === 'over';
  if (botFell && await ev(p, 'loser') !== 1) throw new Error('bot devirdi ama kaybeden bot değil');
  if (!botFell) await ev(p, `gameOver('fall')`);
  await until(p, `screen==='result'`, 8000);
  const res = await ev(p, `({t:$('#rt').textContent,v:$('#rv').textContent,a:$('#b-again').textContent,q:store.get('fbq',[]).length})`);
  if (!new RegExp(botFell ? 'Kazandın' : 'Kaybettin').test(res.t) || res.v !== (botFell ? '1 – 0' : '0 – 1') || !/Sonraki/.test(res.a) || res.q) throw new Error('sonuç: ' + JSON.stringify(res));
  await p.click('#b-again'); await until(p, `screen==='game'&&mode==='bot'&&ser.g===2&&cur===${botFell ? 1 : 0}`, 8000);
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

test('online: oda kodu ile bağlanma, yanlış kod', async () => {
  await startPeer();
  const A = await open({ peer: true }), B = await open({ peer: true });
  await ev(A, `show('room')`); await A.click('#b-mkroom');
  await until(A, `/^\\d{4}$/.test(document.querySelector('#rm-show').textContent)`, 10000);
  const code = await A.textContent('#rm-show');
  await ev(B, `show('room')`); await B.fill('#rm-code', code); await B.click('#b-join');
  await until(A, `screen==='game'`, 15000); await until(B, `screen==='game'`, 15000);
  const C = await open({ peer: true });
  await ev(C, `show('room')`); await C.fill('#rm-code', '0000'); await C.click('#b-join');
  await until(C, `/bulunamadı|Bağlanılamadı/.test(document.querySelector('#rm-msg').textContent)`, 15000);
  for (const p of [A, B, C]) await p.context().close();
});

// ---------- penalty mode and ads ----------
const ADMOCK = `window.__ads=[];window.KulegoNative={adReady:()=>true,adPrivacyNeeded:()=>false,adShow:k=>{window.__ads.push(k);setTimeout(()=>window.kulegoAd(k,k==='reward'?'reward':'done'),50)}}`;
test('cezalı oyun: işaretler tohumdan gelir, pas cezası sırayı atlatır', async () => {
  const p = await open();
  await ev(p, `startGame('two','orta',123,true,undefined,0,false,true)`);
  const m1 = await ev(p, `JSON.stringify([...pen.m])`);
  await ev(p, `startGame('two','orta',123,true,undefined,0,false,true)`);
  if (m1 !== await ev(p, `JSON.stringify([...pen.m])`) || (await ev(p, `pen.m.size`)) !== 9) throw new Error('işaretler: ' + m1);
  if (await ev(p, `[...pen.m.keys()].some(i=>blocks[i].level>=NL-2)`)) throw new Error('üst katta işaret');
  // classic games have no marks
  await ev(p, `startGame('two','orta',123)`); if (await ev(p, `pen!==null`)) throw new Error('klasikte ceza');
  await ev(p, `startGame('two','orta',123,true,undefined,0,false,true);beginTurn()`);
  // player 0 pulls a skip block: player 1 plays, then player 1 again
  const i = await ev(p, `[...pen.m].find(e=>e[1]==='skip')[0]`);
  await ev(p, `penHit(blocks[${i}]);endTurn()`);
  if (await ev(p, `cur`) !== 1 || await screen(p) !== 'hand') throw new Error('ilk geçiş');
  await ev(p, `beginTurn();endTurn()`);
  if (await ev(p, `cur`) !== 1) throw new Error('pas uygulanmadı');
  await ev(p, `beginTurn();endTurn()`);
  if (await ev(p, `cur`) !== 0) throw new Error('pas bir kez olmalı');
  // half time on the next move, bonus time
  const h = await ev(p, `[...pen.m].find(e=>e[1]==='half')[0]`);
  await ev(p, `beginTurn();penHit(blocks[${h}]);endTurn();beginTurn();endTurn();beginTurn()`);
  if (await ev(p, `cur!==0||timeLeft>7.5||timeLeft<6`)) throw new Error('yarım süre: ' + await ev(p, `timeLeft`));
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

test('reklam: ödüllü reklam cezayı kaldırır, geçiş reklamı en fazla 3 dakikada bir', async () => {
  const p = await open({ init: ADMOCK });
  await ev(p, `startGame('two','orta',77,true,undefined,0,false,true);beginTurn()`);
  const i = await ev(p, `[...pen.m].find(e=>e[1]==='skip')[0]`);
  await ev(p, `penHit(blocks[${i}]);endTurn()`);
  if (await screen(p) !== 'pen') throw new Error('ceza ekranı yok: ' + await screen(p));
  await p.click('#b-penad');
  await until(p, `screen==='hand'`);
  if (await ev(p, `pen.skip[0]||cur!==1||window.__ads.join()!=='reward'`)) throw new Error('ceza kalkmadı');
  // accepting keeps the penalty
  const h = await ev(p, `[...pen.m].find(e=>e[1]==='half')[0]`);
  await ev(p, `beginTurn();penHit(blocks[${h}]);endTurn()`);
  await p.click('#b-penok');
  if (await ev(p, `pen.nx[1]!=='half'||screen!=='hand'`)) throw new Error('kabul');
  // interstitial: not right after a rewarded ad, then at most once per gap, on leaving a finished game
  await ev(p, `startGame('single','orta');gameOver('fall')`); await until(p, `screen==='result'`, 8000);
  await p.click('#result [data-go="menu"]'); await until(p, `screen==='menu'`);
  if (await ev(p, `window.__ads.length`) !== 1) throw new Error('ödüllüden hemen sonra geçiş reklamı');
  await ev(p, `adLast=Date.now()-AD_GAP-1;startGame('single','orta');gameOver('fall')`); await until(p, `screen==='result'`, 8000);
  await p.click('#result [data-go="menu"]'); await until(p, `screen==='menu'`);
  if (await ev(p, `window.__ads.join()`) !== 'reward,inter') throw new Error('geçiş reklamı: ' + await ev(p, `window.__ads.join()`));
  await ev(p, `startGame('single','orta');gameOver('fall')`); await until(p, `screen==='result'`, 8000);
  await p.click('#b-again'); await until(p, `screen==='game'`);
  if (await ev(p, `window.__ads.length`) !== 2) throw new Error('3 dakika dolmadan reklam');
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

test('reklam: web sürümünde reklam ve ceza ekranı yok', async () => {
  const p = await open();
  await ev(p, `startGame('two','orta',77,true,undefined,0,false,true);beginTurn()`);
  const i = await ev(p, `[...pen.m].find(e=>e[1]==='skip')[0]`);
  await ev(p, `penHit(blocks[${i}]);endTurn()`);
  if (await screen(p) !== 'hand' || !(await ev(p, `pen.skip[0]`))) throw new Error('web: ' + await screen(p));
  if (await ev(p, `$('#r-adpriv').style.display!=='none'`)) throw new Error('reklam izni satırı');
});

test('cezalı oyun online: oda sahibinin seçimi, ceza iki tarafta aynı, sıralama yok', async () => {
  await startPeer();
  const A = await open({ peer: true }), B = await open({ peer: true });
  await ev(A, `S.pen=true;save()`); await ev(B, `S.pen=false;save()`);
  await ev(A, `show('room')`); await A.click('#b-mkroom');
  await until(A, `/^\\d{4}$/.test(document.querySelector('#rm-show').textContent)`, 10000);
  const code = await A.textContent('#rm-show');
  await ev(B, `show('room')`); await B.fill('#rm-code', code); await B.click('#b-join');
  await until(A, `screen==='game'`, 15000); await until(B, `screen==='game'`, 15000);
  if (!(await ev(B, `penOn`)) || (await ev(B, `ser.mid`)) || (await ev(A, `JSON.stringify([...pen.m])`)) !== (await ev(B, `JSON.stringify([...pen.m])`))) throw new Error('ayar eşleşmedi');
  await A.waitForTimeout(300);
  const act = (await ev(A, 'cur===netMe')) ? A : B, pas = act === A ? B : A;
  await until(act, `state==='play'`);
  const i = await ev(act, `[...pen.m].find(e=>e[1]==='skip')[0]`);
  await ev(act, `penHit(blocks[${i}]);state='settle';endTurn()`);
  await until(pas, `state==='play'&&cur===netMe`, 8000);
  if (!(await ev(pas, `pen.skip[1-netMe]&&!pen.m.has(${i})`))) throw new Error('rakip cezayı görmedi');
  await ev(pas, `state='settle';endTurn()`);
  await pas.waitForTimeout(400);
  if (!(await ev(pas, `cur===netMe&&state==='play'`))) throw new Error('pas: sıra yine bende olmalı');
  await until(act, `turnNo===2&&state==='wait'&&cur!==netMe`, 8000);
  await ev(pas, `state='settle';endTurn()`);
  await until(act, `state==='play'&&cur===netMe`, 8000);
  for (const p of [A, B]) if (p.errors.length) throw new Error(p.errors.join('; '));
  // random matches stay classic
  await ev(A, `netStop()`); await ev(B, `netStop()`);
  if (await ev(A, `netRoom`)) throw new Error('oda bayrağı');
});

// ---------- online ranking (Firebase emulator) ----------
const DOCS = `${FBH.fs}/v1/projects/${FBH.pid}/databases/(default)/documents`;
const fenc = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { stringValue: v }]));
async function fbUser() { const r = await fetch(FBH.auth + '/v1/accounts:signUp?key=x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"returnSecureToken":true}' }); const j = await r.json(); return { uid: j.localId, idt: j.idToken }; }
async function fsCall(u, p, m, b) { const r = await fetch(DOCS + p, { method: m || 'GET', headers: { authorization: 'Bearer ' + u.idt, 'content-type': 'application/json' }, body: b && JSON.stringify(b) }); return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }; }
const W = (p, o, pre, mask) => ({ update: { name: `projects/${FBH.pid}/databases/(default)/documents/${p}`, fields: fenc(o) }, ...(mask ? { updateMask: { fieldPaths: mask } } : {}), ...(pre ? { currentDocument: pre } : {}) });
const commit = (u, w) => fsCall(u, ':commit', 'POST', { writes: w });
const wkId = (ms = Date.now()) => String(Math.floor((ms + 10800000 - 345600000) / 604800000));
const rid = () => Array.from({ length: 20 }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[Math.floor(Math.random() * 62)]).join('');
const dayId = (ms = Date.now()) => String(Math.floor((ms + 10800000) / 86400000));
const pairOf = (a, b) => (a < b ? a + '_' + b : b + '_' + a) + '_' + dayId();
const mkMatch = (u, mid, b) => commit(u, [{ ...W('matches/' + mid, { a: u.uid, b, c: false }, { exists: false }), updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }] }]);
const joined = (u, mid) => commit(u, [W(`matches/${mid}/j/${u.uid}`, {}, { exists: false })]);
const report = (u, mid, win, k = 0, q = '') => commit(u, [W(`matches/${mid}/r/${u.uid}`, { win, k, q }, { exists: false })]);
const getDoc = async (u, p) => { const r = await fsCall(u, '/' + p); return r.ok ? r.j : null; };
const num = (d, k) => d ? +d.fields[k].integerValue : 0;
// the winner's claim batch, built from the current docs (like the app does)
async function claim(u, mid, o = {}) {
  const m = await getDoc(u, 'matches/' + mid), a = m.fields.a.stringValue, b = m.fields.b.stringValue, lose = a === u.uid ? b : a;
  const pid = pairOf(a, b), wk = o.wk || wkId();
  const [pr, pl, wp] = await Promise.all([getDoc(u, 'pairs/' + pid), getDoc(u, 'players/' + u.uid), getDoc(u, `weeks/${wk}/p/${u.uid}`)]);
  const pts = o.pts != null ? o.pts : (num(pr, 'n') >= 3 ? 0 : (o.k || 0) + 10), prof = { n: 'A', av: 'm', cc: o.cc || 'TR' };
  const w = [W('matches/' + mid, { c: true, win: u.uid, lose, pts, q: o.q || '' }, { exists: true }, ['c', 'win', 'lose', 'pts', 'q'])];
  if (pts > 0 && !o.noPay) w.push(W('pairs/' + pid, { n: num(pr, 'n') + 1, m: mid }, pr ? { updateTime: pr.updateTime } : { exists: false }),
    W('players/' + u.uid, { ...prof, pts: num(pl, 'pts') + (o.extra || 0) + pts, last: mid }, pl ? { updateTime: pl.updateTime } : { exists: false }),
    W(`weeks/${wk}/p/${u.uid}`, { ...prof, pts: num(wp, 'pts') + pts, last: mid }, wp ? { updateTime: wp.updateTime } : { exists: false }));
  return commit(u, w);
}
async function rankRules(quitSec) {
  let txt = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  if (quitSec) txt = txt.replace("duration.value(30, 'm')", `duration.value(${quitSec}, 's')`);
  const r = await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${FBH.pid}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ content: txt }] } }) });
  if (!r.ok) throw new Error('kurallar yüklenmedi: ' + await r.text());
}
const mustF = async (what, r, ok) => { if (!!r.ok !== ok) throw new Error(`${what}: ${ok ? 'reddedildi' : 'kabul edildi'} (${r.status} ${JSON.stringify(r.j).slice(0, 300)})`); };
const aggCount = (u, filters) => fsCall(u, ':runAggregationQuery', 'POST', { structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: 'matches' }],
  where: { compositeFilter: { op: 'AND', filters: filters.map(([f, v]) => ({ fieldFilter: { field: { fieldPath: f }, op: 'EQUAL', value: typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v } } })) } } },
  aggregations: [{ alias: 'n', count: {} }] } }).then(r => r.ok ? +r.j[0].result.aggregateFields.n.integerValue : -1);

test('sıralama kuralları: blok + 10 puan, iki rapor aynı olmalı, yarıda bırakma, günlük 3 seri sınırı, istatistik', async () => {
  await startEmu(); await rankRules(4);
  try {
    const A = await fbUser(), B = await fbUser(), C = await fbUser(), must = mustF;
    const m1 = rid();
    await must('maç açma', await mkMatch(A, m1, B.uid), true);
    await must('başkası adına maç', await commit(C, [{ ...W('matches/' + rid(), { a: A.uid, b: B.uid, c: false }), updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }] }]), false);
    await must('elle puan yazma', await commit(A, [W('players/' + A.uid, { n: 'A', av: 'm', cc: 'TR', pts: 99, last: '' })]), false);
    await must('A raporu', await report(A, m1, A.uid, 12), true);
    await must('rakip raporu yokken alma', await claim(A, m1, { k: 12 }), false);
    await must('maçta olmayan rapor', await report(C, m1, C.uid), false);
    await must('91 blok', await report(B, m1, A.uid, 91), false);
    await must('B raporu, farklı blok', await report(B, m1, A.uid, 11), true);
    await must('blok sayısı tutmazken alma', await claim(A, m1, { k: 12 }), false);
    const m2 = rid(); await mkMatch(A, m2, B.uid);
    await report(A, m2, A.uid, 12); await report(B, m2, A.uid, 12);
    await must('rapor değiştirme', await commit(B, [W(`matches/${m2}/r/${B.uid}`, { win: B.uid, k: 0, q: '' })]), false);
    await must('kaybedenin alması', await claim(B, m2, { k: 12 }), false);
    await must('fazla puan isteme', await claim(A, m2, { k: 12, pts: 40 }), false);
    await must('puanı tabloya yazmadan alma', await claim(A, m2, { k: 12, noPay: true, pts: 22 }), false);
    await must('oyuncu kaydına fazladan puan', await claim(A, m2, { k: 12, extra: 5 }), false);
    await must('yanlış hafta', await claim(A, m2, { k: 12, wk: wkId(Date.now() - 8 * 864e5) }), false);
    await must('kazananın alması (12 blok + 10)', await claim(A, m2, { k: 12 }), true);
    const p = await getDoc(A, 'players/' + A.uid); if (num(p, 'pts') !== 22 || p.fields.cc.stringValue !== 'TR') throw new Error('puan: ' + JSON.stringify(p.fields));
    await must('aynı maçı ikinci kez yazma', await commit(A, [W('players/' + A.uid, { n: 'A', av: 'm', cc: 'TR', pts: 44, last: m2 }, { updateTime: p.updateTime })]), false);
    await must('ad ve ülke değiştirme', await commit(A, [W('players/' + A.uid, { n: 'Yeni Ad', av: 'f', cc: 'DE', pts: 22, last: m2 }, { updateTime: p.updateTime })]), true);
    await must('bozuk ülke kodu', await commit(A, [W('players/' + A.uid, { n: 'Yeni Ad', av: 'f', cc: 'xyz', pts: 22, last: m2 })]), false);
    // a different winner in the two reports pays nobody
    const m3 = rid(); await mkMatch(A, m3, B.uid); await report(A, m3, A.uid, 5); await report(B, m3, B.uid, 5);
    await must('çelişkili raporla alma (A)', await claim(A, m3, { k: 5 }), false);
    await must('çelişkili raporla alma (B)', await claim(B, m3, { k: 5 }), false);
    // the loser quit: only the winner's report, the loser had joined, after the wait
    const m4 = rid(); await mkMatch(B, m4, A.uid); await joined(A, m4);
    await must('yarıda bırakma raporu', await report(B, m4, B.uid, 7, A.uid), true);
    await must('beklemeden alma', await claim(B, m4, { k: 7, q: A.uid }), false);
    await new Promise(r => setTimeout(r, 4500));
    await must('yarıda bırakanı yanlış yazma', await claim(B, m4, { k: 7, q: '' }), false);
    await must('rakip bıraktı: kazananın alması', await claim(B, m4, { k: 7, q: A.uid }), true);
    const m5 = rid(); await mkMatch(B, m5, C.uid); await report(B, m5, B.uid, 7, C.uid); await new Promise(r => setTimeout(r, 4500));
    await must('maça hiç katılmamış rakip', await claim(B, m5, { k: 7, q: C.uid }), false);
    // the day's cap: A-B already have 2 paying series (m2, m4); the 3rd pays, the 4th pays 0 but still counts
    for (const k of [3, 4]) {
      const m = rid(); await mkMatch(A, m, B.uid); await report(A, m, A.uid, k); await report(B, m, A.uid, k);
      if (k === 4) await must('günlük sınırı aşıp puan isteme', await claim(A, m, { k, pts: 14 }), false);
      await must('seri ' + k, await claim(A, m, { k }), true);
    }
    const pair = await getDoc(A, 'pairs/' + pairOf(A.uid, B.uid)); if (num(pair, 'n') !== 3) throw new Error('çift sayacı: ' + JSON.stringify(pair && pair.fields));
    if (num(await getDoc(A, 'players/' + A.uid), 'pts') !== 22 + 13) throw new Error('günlük sınır puanı');
    // statistics: anyone can count anyone's wins, losses and quits
    const V = await fbUser();
    const s = { aw: await aggCount(V, [['c', true], ['win', A.uid]]), al: await aggCount(V, [['c', true], ['lose', A.uid], ['q', '']]), aq: await aggCount(V, [['c', true], ['q', A.uid]]),
      bw: await aggCount(V, [['c', true], ['win', B.uid]]), bl: await aggCount(V, [['c', true], ['lose', B.uid], ['q', '']]) };
    if (s.aw !== 3 || s.al !== 0 || s.aq !== 1 || s.bw !== 1 || s.bl !== 3) throw new Error('istatistik: ' + JSON.stringify(s));
    await must('açık maçı okuma (başkası)', await fsCall(V, '/matches/' + m3), false);
    await must('başkasının kaydını silme', await commit(B, [{ delete: `projects/${FBH.pid}/databases/(default)/documents/players/${A.uid}` }]), false);
    await must('kendi kaydını silme', await commit(A, [{ delete: `projects/${FBH.pid}/databases/(default)/documents/players/${A.uid}` }]), true);
  } finally { await rankRules(); }
});

test('online seri sıralamaya işlenir (blok + 10), Ülke/Dünya listesinde ve istatistikte görünür, Verilerimi Sil kaydı siler', async () => {
  await startEmu();
  const { A, B, act, pas } = await pair(true);
  const uids = await Promise.all([A, B].map(p => ev(p, 'fbU&&fbU.uid')));
  if (!uids[0] || !uids[1]) throw new Error('giriş yapılmadı');
  const mids = await Promise.all([A, B].map(p => ev(p, 'ser.mid'))); if (!mids[0] || mids[0] !== mids[1]) throw new Error('maç kimliği: ' + mids);
  const loserIdx = await ev(act, 'netMe');
  for (let g = 1; g <= 2; g++) {
    const who = (await ev(A, 'cur===netMe')) ? A : B;
    await ev(who, `gameOver('fall')`);
    await until(A, `screen==='result'`, 15000); await until(B, `screen==='result'`, 15000);
    if (g === 1) { await pas.click('#b-again'); await until(A, `screen==='game'&&ser.g===2`, 15000); await until(B, `screen==='game'&&ser.g===2`, 15000); }
  }
  const win = (await ev(A, 'netMe')) === loserIdx ? B : A;
  const viewer = await fbUser(), wuid = await ev(win, 'fbU.uid');
  for (let i = 0; ; i++) {
    const r = await fsCall(viewer, '/players/' + wuid); if (r.ok && r.j.fields.pts.integerValue === '10') break;
    if (i > 40) throw new Error('puan işlenmedi: ' + JSON.stringify(await Promise.all([A, B].map(p => ev(p, 'JSON.stringify(store.get("fbq"))')))));
    await win.waitForTimeout(500);
  }
  const meRow = `document.querySelector('#sc-list li.me')&&/10$/.test(document.querySelector('#sc-list li.me').textContent)`;
  await ev(win, `show('scores')`); await win.click('#sc-tab button[data-t="a"]'); await win.click('#sc-per button[data-p="a"]');
  await until(win, meRow, 10000);
  await win.click('#sc-per button[data-p="w"]'); await until(win, meRow, 10000);
  await win.click('#sc-tab button[data-t="c"]'); await until(win, meRow, 10000);   // both phones are tr-TR: Türkiye
  // statistics: tap the winner's row on the loser's phone
  const lose0 = win === A ? B : A;
  await ev(lose0, `show('scores')`); await lose0.click('#sc-tab button[data-t="a"]');
  await until(lose0, `rankRows.some(x=>x._id==='${wuid}')`, 10000);
  await lose0.click(`#sc-list li.tap[data-k="${await ev(lose0, `rankRows.findIndex(x=>x._id==='${wuid}')`)}"]`); await until(lose0, `screen==='stats'&&$('#st-g').textContent.startsWith('10')`, 10000);
  const cells = await ev(lose0, `[...document.querySelectorAll('#st-g b')].map(b=>b.textContent).join()`);
  if (cells !== '10,10,0,1,0,0') throw new Error('rakibin istatistiği: ' + cells);
  await ev(lose0, `openStats('',null)`); await until(lose0, `$('#st-g b')&&$('#st-g b').textContent!=='…'`, 10000);
  const mine = await ev(lose0, `[...document.querySelectorAll('#st-g b')].map(b=>b.textContent).join()+'|'+$('#st-riv').textContent`);
  if (!mine.startsWith('0,0,0,0,1,0|') || !/Rakiplerim/.test(mine)) throw new Error('kendi istatistiğim: ' + mine);
  const lose = win === A ? B : A;
  await ev(lose, `show('scores')`); await lose.click('#sc-tab button[data-t="a"]');
  await until(lose, `rankRows.some(x=>x._id==='${wuid}')&&!document.querySelector('#sc-list li.me')`, 10000);
  if ((await ev(lose, 'store.get("fbq",[]).length')) !== 0) throw new Error('kaybedenin bildirimi bekliyor');
  // delete my data: the ranking entry goes
  const uid = await ev(win, 'fbU.uid');
  await ev(win, `show('settings')`); await win.click('#t-wipe'); await win.click('#t-wipe');
  for (let i = 0; i < 30; i++) { if ((await fsCall(viewer, '/players/' + uid)).status === 404) break; await win.waitForTimeout(500); if (i === 29) throw new Error('kayıt silinmedi'); }
  for (const p of [A, B]) if (p.errors.length) throw new Error(p.errors.join('; '));
});

// ---------- optional account (email / Google), one ranking account per phone ----------
const PHONE = (h, sub) => `window.KulegoNative={adReady:()=>false,adPrivacyNeeded:()=>false,remind(){},deviceId:()=>'${h.repeat(64)}',
  googleSignIn:()=>setTimeout(()=>window.kulegoGoogle(${sub ? `JSON.stringify({sub:'${sub}',email:'${sub}@example.com',email_verified:true})` : "''"}),50)}`;
const seed = (uid, pts) => fetch(DOCS + '/players/' + uid, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: { n: { stringValue: 'M' }, av: { stringValue: 'm' }, cc: { stringValue: '' }, pts: { integerValue: String(pts) }, last: { stringValue: 'x' } } }) });
const admin = p => fetch(DOCS + '/' + p, { headers: { authorization: 'Bearer owner' } }).then(async r => r.ok ? r.json() : null);
const accFill = async (p, em, pw) => { await p.fill('#ac-em', em); await p.fill('#ac-pw', pw); };
const uidOf = p => ev(p, `store.get('fb',{}).uid`);
const mail = () => 'a' + Date.now() + Math.floor(Math.random() * 1e6) + '@example.com';

test('hesap (e-posta): misafir puanı hesaba bağlanır, yeni telefonda geri gelir, hatalar anlatılır, şifreyle silinir', async () => {
  await startEmu(); const em = mail(), h1 = 'a', h2 = 'b';
  const A = await open({ fb: true, init: PHONE(h1) });
  await ev(A, 'fbAuth()'); const uid = await uidOf(A); await seed(uid, 40);
  await ev(A, `show('settings')`); await A.click('#t-acc');
  if (await A.isVisible('#b-acg') || await A.isVisible('#ac-user')) throw new Error('kimlik yokken Google düğmesi / çıkış görünüyor');
  await A.click('#b-acnew'); if (!/Geçerli/.test(await A.textContent('#ac-msg'))) throw new Error('boş e-posta');
  await accFill(A, em, 'kisa'); await A.click('#b-acnew'); await until(A, `/en az 8/.test($('#ac-msg').textContent)`);
  await accFill(A, em, 'Kulego-123'); await A.click('#b-acnew'); await until(A, `linked()&&/Giriş yapıldı/.test($('#ac-msg').textContent)`);
  if (await uidOf(A) !== uid) throw new Error('hesap değişti, puan kayboldu');
  await until(A, `fsGet('devs/'+devId()).then(d=>!!d&&d.u==='${uid}'&&d.g===false)`);
  await A.reload(); await A.waitForSelector('#s-splash.on'); await ev(A, 'fbAuth()'); if (!await ev(A, 'linked()') || await uidOf(A) !== uid) throw new Error('yeniden açılışta oturum yok');

  const B = await open({ fb: true, init: PHONE(h2) });   // the new phone, whose guest has points of its own
  await ev(B, 'fbAuth()'); const guest = await uidOf(B); await seed(guest, 7); await ev(B, `show('acc')`);
  await accFill(B, em, 'Kulego-123'); await B.click('#b-acnew'); await until(B, `/hesap var/.test($('#ac-msg').textContent)`);
  await accFill(B, em, 'yanlis-sifre'); await B.click('#b-acin'); await until(B, `/yanlış/.test($('#ac-msg').textContent)`);
  await accFill(B, em, 'Kulego-123'); await B.click('#b-acin'); await until(B, `accMode==='ask'&&/7/.test($('#ac-msg').textContent)`);
  await B.click('#b-acno'); if (await uidOf(B) !== guest || !await admin('players/' + guest)) throw new Error('iptal misafiri bozdu');
  await accFill(B, em, 'Kulego-123'); await B.click('#b-acin'); await until(B, `accMode==='ask'`); await B.click('#b-acgo');
  await until(B, `linked()&&accMode===''`); if (await uidOf(B) !== uid) throw new Error('yanlış hesap');
  if (await admin('players/' + guest)) throw new Error('misafir kaydı kaldı');
  if ((await ev(B, `fsGet('players/${uid}')`)).pts !== 40) throw new Error('puan gelmedi');

  await ev(B, `show('settings')`); await B.click('#t-wipe'); await until(B, `screen==='acc'&&accMode==='all'`);   // delete my data asks for the password
  await B.fill('#ac-pw', 'yanlis-sifre'); await B.click('#b-acgo'); await until(B, `/yanlış/.test($('#ac-msg').textContent)`);
  if (!await admin('players/' + uid)) throw new Error('yanlış şifreyle silindi');
  await B.fill('#ac-pw', 'Kulego-123'); await B.click('#b-acgo'); await until(B, `!linked()&&!store.get('fb',null)`);
  if (await admin('players/' + uid) || await admin('devs/' + h2.repeat(64))) throw new Error('kayıt kaldı');
  await ev(B, `show('acc')`); await accFill(B, em, 'Kulego-123'); await B.click('#b-acin'); await until(B, `/yanlış/.test($('#ac-msg').textContent)`);
  for (const p of [A, B]) if (p.errors.length || p.external.length) throw new Error([...p.errors, ...p.external].join('; '));
});

test('hesap (Google, sahte uygulama köprüsü): misafir bağlanır, var olan hesaba geçilir, vazgeçince bir şey olmaz, silinir', async () => {
  await startEmu(); const sub = 'g' + Date.now();
  const A = await open({ fb: true, gid: 'test', init: PHONE('c', sub) }); await ev(A, 'fbAuth()'); const uid = await uidOf(A);
  await ev(A, `show('acc')`); await A.click('#b-acg'); await until(A, `linked()&&accMode===''&&!accBusy`); if (await uidOf(A) !== uid) throw new Error('misafir bağlanmadı');
  const B = await open({ fb: true, gid: 'test', init: PHONE('d', sub) }); await ev(B, 'fbAuth()'); await ev(B, `show('acc')`);
  await ev(B, `kulegoGoogle('')`); if (await ev(B, 'linked()') || await ev(B, `$('#ac-msg').classList.contains('err')`)) throw new Error('vazgeçme');
  await B.click('#b-acg'); await until(B, `linked()&&!accBusy`); if (await uidOf(B) !== uid) throw new Error('aynı hesap değil');
  await B.click('#b-acdel'); await B.click('#b-acg'); await until(B, `!store.get('fb',null)&&!accBusy`);
  for (const p of [A, B]) if (p.errors.length) throw new Error(p.errors.join('; '));
});

// ---------- online rules, report, block ----------
test('online kuralları: ilk girişte bir kez sorulur, iptal menüde bırakır, geri tuşu kapatır', async () => {
  const p = await open({ askTerms: true, init: 'window.__BOT_WAIT=600000' });
  await ev(p, `show('menu')`); await p.click('[data-go="online"]');
  if (!await p.isVisible('#b-rulok') || await screen(p) !== 'menu') throw new Error('kurallar sorulmadı');
  await p.click('#b-rulno'); if (await p.isVisible('#s-rules') || await screen(p) !== 'menu') throw new Error('iptal');
  await ev(p, `show('multi')`); await p.click('[data-go="room"]'); await ev(p, 'kulegoBack()');
  if (await p.isVisible('#s-rules') || await screen(p) !== 'multi' || await ev(p, `store.get('terms',0)`)) throw new Error('geri tuşu');
  await p.click('[data-go="room"]'); await p.click('#b-rulok'); if (await screen(p) !== 'room') throw new Error('kabul');
  await ev(p, 'toMenu()'); await p.click('[data-go="online"]'); if (await screen(p) !== 'online' || await p.isVisible('#s-rules')) throw new Error('ikinci kez soruldu');
  if (p.errors.length) throw new Error(p.errors.join('; '));
});

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
test('şikâyet ve engelleme: rapor sunucuya düşer, ad ve fotoğraf gizlenir, yeniden eşleşilmez, engel kaldırılır', async () => {
  await startEmu(); await startPeer();
  const set = (n, ph) => ({ bk_set: JSON.stringify({ name: n, av: ph ? 'photo' : 'm', photo: ph || '', cc: 'TR' }) });
  const wait = 'window.__BOT_WAIT=9000';
  const A = await open({ fb: true, peer: true, init: wait, storage: set('Ayşe') }), B = await open({ fb: true, peer: true, init: wait, storage: set('KötüAd', PNG) });
  const go = async () => { await ev(A, `show('online')`); await A.waitForTimeout(1500); await ev(B, `show('online')`); };
  await go(); for (const p of [A, B]) await until(p, `mode==='net'&&screen==='game'`, 20000);
  const a = await uidOf(A), b = await uidOf(B);
  await ev(A, `gameOver('fall')`).catch(() => {}); await until(A, `screen==='result'`, 15000);
  if (!/KötüAd/.test(await A.textContent('#rs') + await A.textContent('#rr')) && await ev(A, 'pname(1-netMe)') !== 'KötüAd') throw new Error('rakip adı');
  await A.click('#result .brep'); if (await A.textContent('#rp-n') !== 'KötüAd' || !await A.isVisible('#rp-av img')) throw new Error('şikâyet ekranı');
  await A.click('[data-r="photo"]'); await until(A, `/alındı/.test($('#rp-msg').textContent)`);
  const d = (await admin(`reports/${a}_${b}_photo`)).fields;
  if (d.by.stringValue !== a || d.u.stringValue !== b || d.n.stringValue !== 'KötüAd' || d.ph.stringValue !== PNG || !d.t.timestampValue) throw new Error('rapor: ' + JSON.stringify(d));
  await A.click('#b-repx'); await A.click('#result .brep'); await A.click('[data-r="photo"]'); await until(A, `/alındı/.test($('#rp-msg').textContent)`);   // twice: still fine
  await A.click('#b-blk'); if (await A.isVisible('#rp-av img') || await ev(A, `net.opp.ph||/KötüAd/.test($('#result').textContent+$('#rp-n').textContent)`)) throw new Error('ad/fotoğraf gizlenmedi');
  await A.click('#b-repx');
  // neither side order brings them together again: both end up with the Bot, without points or a "left" result
  for (const [x, y] of [[A, B], [B, A]]) {
    for (const p of [A, B]) await ev(p, 'toMenu()'); await ev(x, `show('online')`); await x.waitForTimeout(1500); await ev(y, `show('online')`);
    for (const p of [A, B]) { await until(p, `screen==='game'`, 25000); if (await ev(p, 'mode') !== 'bot') throw new Error('engellenenle eşleşti'); }
  }
  // tables hide the name; the settings row lifts the block
  await seed(b, 5); await ev(A, `toMenu();scTab='a';scPer='a';show('scores')`); await until(A, `/Engellenen/.test($('#sc-list').textContent)`);
  await ev(A, `show('settings')`); await A.click('#t-blk'); await A.click('#rp-list button');
  if (await A.isVisible('#s-rep') || await A.isVisible('#r-blk') || await ev(A, `isBlk('${b}')`)) throw new Error('engel kalkmadı');
  await ev(A, 'toMenu()'); await ev(B, 'toMenu()'); await go(); for (const p of [A, B]) await until(p, `mode==='net'&&screen==='game'`, 20000);
  for (const p of [A, B]) if (p.errors.length) throw new Error(p.errors.join('; '));
});

test('oda: engellenen oyuncuyla maç başlamaz (iki yönde)', async () => {
  await startEmu(); await startPeer();
  const A = await open({ fb: true, peer: true }), B = await open({ fb: true, peer: true });
  for (const p of [A, B]) await ev(p, 'fbAuth()'); const a = await uidOf(A);
  await ev(B, `setBlk({u:'${a}',n:'x'},true)`);
  for (const [h, g] of [[A, B], [B, A]]) {
    await ev(h, `show('room')`); await h.click('#b-mkroom'); await until(h, `/^\\d{4}$/.test($('#rm-show').textContent)`, 10000);
    await ev(g, `show('room')`); await g.fill('#rm-code', await h.textContent('#rm-show')); await g.click('#b-join');
    await until(B, `/engelledin/.test($('#rm-msg').textContent)`, 15000); await until(A, `/koptu|kesildi/i.test($('#rm-msg').textContent)`, 15000);
    if (await screen(A) !== 'room' || await screen(B) !== 'room') throw new Error('maç başladı');
  }
});

test('moderasyon kuralları: rapor yalnız kendi adına yazılır, okunmaz; yasaklı oyuncu online oynayamaz', async () => {
  await startEmu(); await startPeer(); const u = await fbUser(), v = await fbUser();
  const R = (o, id) => commit(u, [{ ...W('reports/' + (id || `${u.uid}_${v.uid}_name`), { by: u.uid, u: v.uid, n: 'X', r: 'name', ph: '', ...o }, { exists: false }), updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }] }]);
  await mustF('başkası adına', await R({ by: v.uid }), false);
  await mustF('yanlış kimlik', await R({}, 'x'.repeat(20)), false);
  await mustF('sebep', await R({ r: 'xx' }, `${u.uid}_${v.uid}_xx`), false);
  await mustF('fotoğraf yalnız fotoğraf şikâyetinde', await R({ ph: PNG }), false);
  await mustF('kendini', await R({ u: u.uid }, `${u.uid}_${u.uid}_name`), false);
  await mustF('geçerli', await R({}), true);
  if (await getDoc(u, `reports/${u.uid}_${v.uid}_name`) || await getDoc(v, `reports/${u.uid}_${v.uid}_name`)) throw new Error('rapor okunabiliyor');
  await mustF('yasağı kendisi yazamaz', await commit(u, [W('bans/' + v.uid, {})]), false);
  await mustF('yasaksız maç', await mkMatch(u, rid(), v.uid), true);
  const A = await open({ fb: true, peer: true, init: 'window.__BOT_WAIT=60000' }); await ev(A, 'fbAuth()'); const a = await uidOf(A);
  for (const x of [u.uid, a]) await fetch(DOCS + '/bans/' + x, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: '{}' });
  await mustF('yasaklı maç', await mkMatch(u, rid(), v.uid), false);
  // a banned guest in a match somebody else opened: can't join it and can't claim points (the same steps work without the ban)
  for (const ban of [true, false]) {
    if (!ban) await fetch(DOCS + '/bans/' + u.uid, { method: 'DELETE', headers: { authorization: 'Bearer owner' } });
    const m = rid(); await mustF('maçı rakip açar', await mkMatch(v, m, u.uid), true);
    await mustF('katılma', await joined(u, m), !ban);
    await report(u, m, u.uid, 3); await report(v, m, u.uid, 3); await mustF(ban ? 'yasaklı puan' : 'yasaksız puan', await claim(u, m, { k: 3 }), !ban);
  }
  await ev(A, `show('online')`); await until(A, `screen==='menu'&&/kapatıldı/.test($('#toast').textContent)`);
  if (A.errors.length) throw new Error(A.errors.join('; '));
});

test('telefon başına tek sıralama hesabı: misafirin yerine geçilir, hesabın yerine geçilmez, kurallar başkasını engeller', async () => {
  await startEmu(); const id = 'e'.repeat(64);
  const A = await open({ fb: true, init: PHONE('e') });
  const ok = () => ev(A, 'fbAuth().then(devOk)');
  if (!await ok()) throw new Error('ilk misafir'); await ev(A, 'fbForget()'); if (!await ok()) throw new Error('yeniden kurulumdaki misafir puan alamıyor');
  await ev(A, `show('acc')`); await accFill(A, mail(), 'Kulego-123'); await A.click('#b-acnew'); await until(A, 'linked()&&!accBusy'); const own = await uidOf(A);
  await until(A, `fsGet('devs/${id}').then(d=>d.g===false)`);
  await A.click('#b-acout'); await until(A, `!linked()`); if (await ok()) throw new Error('çıkış yapınca misafir puan alıyor');
  await ev(A, `show('acc')`); await until(A, `/başka/.test($('#ac-msg').textContent)`);
  const X = await fbUser(), put = (u, g, pre) => commit(X, [W('devs/' + id, { u, g }, pre)]);
  if ((await put(X.uid, true, { exists: true })).ok) throw new Error('başkası telefonu aldı');
  if ((await commit(X, [W('devs/' + 'f'.repeat(64), { u: X.uid, g: false }, { exists: false })])).ok) throw new Error('misafir kendini hesap gösterdi');
  if ((await commit(X, [W('devs/' + 'f'.repeat(64), { u: own, g: true }, { exists: false })])).ok) throw new Error('başkası adına kayıt');
  if ((await admin('devs/' + id)).fields.u.stringValue !== own) throw new Error('sahip değişti');
  if (A.errors.length) throw new Error(A.errors.join('; '));
});

test('online seriyi yarıda bırakan: rakip kazanır, yarıda bırakma raporu sıraya girer', async () => {
  await startEmu();
  // the player whose turn it is quits; the other one waits (their own clock is not running)
  const { act: B, pas: A } = await pair(true);
  const mid = await ev(A, 'ser.mid'), ua = await ev(A, 'fbU.uid'), ub = await ev(B, 'fbU.uid');
  // both phones marked that they joined the series
  await until(A, `(async()=>!!(await fsGet('matches/${mid}/j/${ua}'))&&!!(await fsGet('matches/${mid}/j/${ub}')))().catch(()=>false)`, 15000, 500);
  // B quits in the middle of the first game
  await B.close();
  await until(A, `screen==='result'`, 40000);
  const q = await ev(A, `JSON.stringify({res:$('#rt').textContent,q:store.get('fbq',[])})`), o = JSON.parse(q);
  if (!/Kazandın/.test(o.res) || o.q.length !== 1 || o.q[0].q !== ub || o.q[0].win !== ua || o.q[0].mid !== mid) throw new Error('yarıda bırakma: ' + q);
  await until(A, `(async()=>{const r=await fsGet('matches/${mid}/r/${ua}');return !!r&&r.q==='${ub}'})().catch(()=>false)`, 15000, 500);
  if (A.errors.length) throw new Error(A.errors.join('; '));
});

// ---------- weekly tournament (emulator; the schedule constants are moved to "now" for the test) ----------
async function tourRules(off, round, grace) {
  let txt = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  if (off != null) txt = txt.replace('return 838800000;', `return ${off};`).replace('return 1200000;', `return ${round};`).replace('return 180000;', `return ${grace};`);
  const r = await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${FBH.pid}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ content: txt }] } }) });
  if (!r.ok) throw new Error('kurallar yüklenmedi: ' + await r.text());
}
const WEEK = 604800000;
// a tournament W that starts `inMs` from now
const tourAt = (W, inMs) => Date.now() + inMs - W * WEEK;
const entry = (u, w, n) => commit(u, [{ ...W(`tours/${w}/e/${u.uid}`, { n, av: 'm' }, { exists: false }), updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }] }]);
const treport = (u, w, k, j, win) => commit(u, [W(`tours/${w}/r/${k}-${u.uid}`, { win, j }, { exists: false })]);
// claim the points for round k won: the round mark (s) and the table (tp) in one batch
async function tclaim(u, w, k, j, o, extra = 0) {
  const [sd, tp] = await Promise.all([getDoc(u, `tours/${w}/s/${u.uid}`), getDoc(u, 'tp/' + u.uid)]);
  return commit(u, [W(`tours/${w}/s/${u.uid}`, { k, j, o }, sd ? { updateTime: sd.updateTime } : { exists: false }),
    W('tp/' + u.uid, { n: 'A', av: 'm', cc: 'TR', tp: num(tp, 'tp') + 10 * (k + 1) + extra, tl: w + '-' + k }, tp ? { updateTime: tp.updateTime } : { exists: false })]);
}

test('turnuva kuralları: kayıt başlangıca kadar, rapor sadece kendi adına ve kendi turunda', async () => {
  await startEmu();
  const Wk = 3000, w = String(Wk), off = tourAt(Wk, 7000);
  await tourRules(off, 20000, 3000);
  try {
    const A = await fbUser(), B = await fbUser(), C = await fbUser();
    const must = async (what, r, ok) => { if (!!r.ok !== ok) throw new Error(`${what}: ${ok ? 'reddedildi' : 'kabul edildi'} (${r.status} ${JSON.stringify(r.j).slice(0, 200)})`); };
    await must('A kaydı', await entry(A, w, 'A'), true);
    await must('B kaydı', await entry(B, w, 'B'), true);
    await must('başkası adına kayıt', await commit(C, [{ ...W(`tours/${w}/e/${A.uid}`, { n: 'X', av: 'm' }), updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }] }]), false);
    await must('uzak haftaya kayıt', await entry(C, String(Wk + 3), 'C'), false);
    const D = await fbUser(), E = await fbUser();
    await must('D kaydı', await entry(D, w, 'D'), true); await must('E kaydı', await entry(E, w, 'E'), true);
    await must('başlamadan rapor', await treport(A, w, 0, 0, A.uid), false);
    await new Promise(r => setTimeout(r, 7500));
    await must('başladıktan sonra kayıt', await entry(C, w, 'C'), false);
    await must('başladıktan sonra kaydı silme', await commit(A, [{ delete: `projects/${FBH.pid}/databases/(default)/documents/tours/${w}/e/${A.uid}` }]), false);
    await must('A raporu', await treport(A, w, 0, 0, A.uid), true);
    await must('rapor değiştirme', await commit(A, [W(`tours/${w}/r/0-${A.uid}`, { win: B.uid, j: 0 })]), false);
    await must('başkası adına rapor', await commit(A, [W(`tours/${w}/r/0-${B.uid}`, { win: A.uid, j: 0 }, { exists: false })]), false);
    await must('gelecek tur raporu', await treport(B, w, 1, 0, B.uid), false);
    await must('kayıtsız oyuncu raporu', await treport(C, w, 0, 0, C.uid), false);
    await must('rakip onaylamadan puan', await tclaim(A, w, 0, 0, B.uid), false);
    await must('B raporu (A kazandı)', await treport(B, w, 0, 0, A.uid), true);
    await must('maç numarası tutmazken puan', await tclaim(A, w, 0, 1, B.uid), false);
    await must('fazla turnuva puanı', await tclaim(A, w, 0, 0, B.uid, 5), false);
    await must('kaybedenin puan alması', await tclaim(B, w, 0, 0, A.uid), false);
    await must('1. tur galibiyeti: 10 puan', await tclaim(A, w, 0, 0, B.uid), true);
    await must('aynı turu ikinci kez', await tclaim(A, w, 0, 0, B.uid), false);
    if (num(await getDoc(C, 'tp/' + A.uid), 'tp') !== 10) throw new Error('turnuva puanı 10 değil');
    // D beats E in match 1 of round 0 (no claim needed)
    await must('D raporu', await treport(D, w, 0, 1, D.uid), true); await must('E raporu', await treport(E, w, 0, 1, D.uid), true);
    await new Promise(r => setTimeout(r, 20500));   // round 1: A (match 0) vs D (match 1) -> match 0 of round 1
    await must('A 2. tur raporu', await treport(A, w, 1, 0, A.uid), true);
    await must('D gelmeden süre dolmadan puan', await tclaim(A, w, 1, 0, D.uid), false);
    await new Promise(r => setTimeout(r, 23500));
    await must('tur bitince rapor', await treport(D, w, 1, 0, D.uid), false);
    await must('gelmeyen ama önceki turu kazanmamış rakip (E)', await tclaim(A, w, 1, 0, E.uid), false);
    await must('D gelmedi: 2. tur galibiyeti 20 puan', await tclaim(A, w, 1, 0, D.uid), true);
    if (num(await getDoc(C, 'tp/' + A.uid), 'tp') !== 30) throw new Error('turnuva puanı 30 değil');
  } finally { await tourRules(); }
});

test('turnuva: iki oyuncu kaydolur, maç saatinde bağlanır, seri sonunda şampiyon belli olur', async () => {
  await startEmu();
  const Wk = 3001, off = tourAt(Wk, 30000), tour = { off, round: 150000, grace: 5000, wait: 30000 };
  await tourRules(off, tour.round, tour.grace);
  try {
    await startPeer();
    const A = await open({ peer: true, fb: true, tour }), B = await open({ peer: true, fb: true, tour });
    await ev(A, `S.name='Ali';save()`); await ev(B, `S.name='Ayşe';save()`);
    for (const p of [A, B]) { await ev(p, 'openTour()'); await until(p, `$('#b-tour').style.display===''&&$('#b-tour').dataset.a==='join'`, 15000); await p.click('#b-tour'); }
    for (const p of [A, B]) await until(p, `(tourRender(),/^2 /.test($('#tr-sub').textContent))`, 15000, 1000);
    for (const p of [A, B]) await until(p, `(tourRender(),$('#b-tour').dataset.a==='play')`, 45000, 1000);
    await A.click('#b-tour'); await B.click('#b-tour');
    await until(A, `screen==='game'`, 40000).catch(async e => { throw new Error('bağlanmadı: ' + JSON.stringify(await Promise.all([A, B].map(p => ev(p, 'JSON.stringify({tourM,net:net&&{host:net.host,conn:!!net.conn,opp:net.opp,peer:net.peer&&net.peer.id},screen,me:fbU.uid})'))))) });
    await until(B, `screen==='game'`, 40000);
    const loser = (await ev(A, 'cur===netMe')) ? A : B, winner = loser === A ? B : A;
    for (let g = 1; g <= 2; g++) {
      const who = (await ev(A, 'cur===netMe')) ? A : B;
      if (who !== loser) throw new Error('kaybeden başlamadı');
      await ev(who, `gameOver('fall')`);
      await until(A, `screen==='result'`, 15000); await until(B, `screen==='result'`, 15000);
      if (g === 1) { await winner.click('#b-again'); await until(A, `screen==='game'&&ser.g===2`, 15000); await until(B, `screen==='game'&&ser.g===2`, 15000); }
    }
    for (const p of [A, B]) { if (!/Turnuvaya/.test(await p.textContent('#b-again'))) throw new Error('turnuvaya dön düğmesi yok'); await p.click('#b-again'); }
    await until(winner, `screen==='tour'&&/Şampiyonsun/.test($('#tr-sub').textContent)`, 20000, 500);
    const wn = await ev(winner, 'myName()');
    await until(loser, `(tourRender(),new RegExp('Şampiyon: '+${JSON.stringify(wn)}).test($('#tr-sub').textContent))`, 20000, 1000);
    // the round won pays 10 tournament points, shown in the Tournament table
    const V = await fbUser(), wu = await ev(winner, 'fbU.uid');
    for (let i = 0; ; i++) { const r = await fsCall(V, '/tp/' + wu); if (r.ok && r.j.fields.tp.integerValue === '10') break; if (i > 30) throw new Error('turnuva puanı yazılmadı'); await winner.waitForTimeout(1000); await ev(winner, 'tourRender()'); }
    await ev(winner, `show('scores')`); await winner.click('#sc-tab button[data-t="t"]');
    await until(winner, `document.querySelector('#sc-list li.me')&&/10$/.test(document.querySelector('#sc-list li.me').textContent)`, 10000);
    for (const p of [A, B]) if (p.errors.length) throw new Error(p.errors.join('; '));
  } finally { await tourRules(); }
});

test('turnuva ağacı: 5 oyuncu, bay geçişleri, çelişkili ve tek taraflı raporlar', async () => {
  const p = await open();
  const r = await ev(p, `(()=>{const w='3100',T=tS(w),R=TOUR.round,G=TOUR.grace;
    const E=['u1aaaa','u2bbbb','u3cccc','u4dddd','u5eeee'].map((id,i)=>({_id:id,n:'P'+(i+1)}));
    const B0=tourBracket(w,E,[],T+1000);
    const first=B0.rounds[0],real=first.filter(m=>m.st==='live'),byes=first.filter(m=>m.st==='bye');
    // round 0: the only real match is decided by two equal reports; the rest are byes
    const m=real[0],rep=[{_id:'0-'+m.a,win:m.a,j:m.j},{_id:'0-'+m.b,win:m.a,j:m.j},{_id:'0-'+first.find(q=>q.st==='bye').a,win:'zz',j:9}];
    const B1=tourBracket(w,E,rep,T+R+G+1);
    // round 1: one match with two claims (both out), the other with a single report after the round
    const r1=B1.rounds[1],[x,y]=r1;
    rep.push({_id:'1-'+x.a,win:x.a,j:x.j},{_id:'1-'+x.b,win:x.b,j:x.j},{_id:'1-'+y.b,win:y.b,j:y.j});
    const B2=tourBracket(w,E,rep,T+2*R+G+1);
    const B3=tourBracket(w,E,rep,T+3*R+G+1);
    return {R:B0.R,real:real.length,byes:byes.length,r0win:B1.rounds[0][m.j].win===m.a,
      x:B2.rounds[1][x.j].win,y:B2.rounds[1][y.j].win===y.b,fin:B3.rounds[2][0],champ:B3.champ===y.b,
      same:JSON.stringify(tourBracket(w,[...E].reverse(),[],T+1000).rounds)===JSON.stringify(B0.rounds)}})()`);
  if (r.R !== 3 || r.real !== 1 || r.byes !== 3) throw new Error('ağaç: ' + JSON.stringify(r));
  if (!r.r0win || r.x !== null || !r.y || !r.champ || r.fin.st !== 'bye') throw new Error('sonuçlar: ' + JSON.stringify(r));
  if (!r.same) throw new Error('kayıt sırası ağacı değiştirdi');
});

test('turnuva: hatırlatma kurulur, maç saatinde ekran kendiliğinden açılır, rakip gelmezse gelen oyuncu geçer', async () => {
  await startEmu();
  const Wk = 3002, off = tourAt(Wk, 20000), tour = { off, round: 40000, grace: 4000, wait: 30000, alert: 2000 };
  await tourRules(off, tour.round, tour.grace);
  try {
    await startPeer();
    const A = await open({ peer: true, fb: true, tour }), ghost = await fbUser();
    await ev(A, `window.KulegoNative={remind:j=>window.__rem=JSON.parse(j),askNotify:()=>window.__ask=1}`);
    await ev(A, 'openTour()'); await until(A, `$('#b-tour').dataset.a==='join'`, 15000); await A.click('#b-tour');
    await until(A, `window.__rem&&window.__rem.length===2`, 10000);
    const rem = await ev(A, `({r:window.__rem,s:tS(store.get('tj')),ask:window.__ask})`);
    if (rem.r[0].at !== rem.s - 3600000 || rem.r[1].at !== rem.s - 600000 || !/1 saat/.test(rem.r[0].b) || !rem.ask) throw new Error('hatırlatma: ' + JSON.stringify(rem));
    const r = await entry(ghost, String(Wk), 'Hayalet'); if (!r.ok) throw new Error('ikinci kayıt');
    await ev(A, `show('menu')`);
    await until(A, `screen==='tour'&&$('#b-tour').dataset.a==='play'`, 40000, 500);   // opened by itself when the match began
    await A.click('#b-tour');
    await until(A, `store.get('ftq',[]).length===0&&!tourM`, 30000, 500);
    await A.waitForTimeout(tour.round + tour.grace - 15000);
    await until(A, `(tourRender(),/Şampiyonsun/.test($('#tr-sub').textContent))`, 20000, 1000);
    if (A.errors.length) throw new Error(A.errors.join('; '));
  } finally { await tourRules(); }
});

// ---------- runner ----------
(async () => {
  const filter = process.argv[2] || '';
  const shard = process.env.SHARD ? process.env.SHARD.split('/').map(Number) : null;   // SHARD=1/3: every third test, for parallel CI jobs
  const web = await startWeb();
  browser = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] });
  let fail = 0, n = 0;
  for (const t of tests) {
    if (filter && !t.name.includes(filter)) continue;
    if (shard && tests.indexOf(t) % shard[1] !== shard[0] - 1) continue;
    n++; const t0 = Date.now();
    try {
      await Promise.race([t.fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('test zaman aşımı')), 120000))]);
      console.log(`  ✓ ${t.name} (${((Date.now() - t0) / 1000).toFixed(1)} sn)`);
    } catch (e) { fail++; console.log(`  ✗ ${t.name}\n      ${e.message.split('\n')[0]}`); }
    for (const c of browser.contexts()) await c.close().catch(() => {});
  }
  console.log(`\n${n - fail}/${n} test geçti`);
  await browser.close(); web.close(); stopEmu();
  process.exit(fail ? 1 : 0);
})();
