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

// ---------- helpers ----------
let browser;
const URL0 = `http://127.0.0.1:${WEB_PORT}/index.html`;
async function open(opt = {}) {
  const ctx = await browser.newContext({ locale: opt.locale || 'tr-TR', viewport: opt.viewport || { width: 375, height: 740 }, hasTouch: !!opt.touch });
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
  await ev(p, `show('scores')`); await p.click('#sc-tab [data-t=f]');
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
    for (const id of ['splash', 'menu', 'single', 'multi', 'online', 'room', 'settings', 'scores', 'help', 'hand', 'pause', 'result']) {
      await ev(p, `netStop();show('${id}')`); if (id === 'online') await ev(p, 'netStop()');
      const o = await p.evaluate(w => [...document.querySelectorAll('.scr.on *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > w + 1).length, vp[0]);
      if (o) bad.push(id);
    }
    if (bad.length) throw new Error('taşan ekranlar: ' + bad.join(','));
  });
}

// ---------- online ----------
async function pair() {
  await startPeer();
  const A = await open({ peer: true }), B = await open({ peer: true });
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
  await ev(pas, 'turnSec=1;timeLeft=1');
  await until(pas, `state==='over'&&reason==='time'&&loser!==netMe`, 20000);
  await A.context().close(); await B.context().close();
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

// ---------- runner ----------
(async () => {
  const filter = process.argv[2] || '';
  const web = await startWeb();
  browser = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] });
  let fail = 0, n = 0;
  for (const t of tests) {
    if (filter && !t.name.includes(filter)) continue;
    n++; const t0 = Date.now();
    try {
      await Promise.race([t.fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('test zaman aşımı')), 120000))]);
      console.log(`  ✓ ${t.name} (${((Date.now() - t0) / 1000).toFixed(1)} sn)`);
    } catch (e) { fail++; console.log(`  ✗ ${t.name}\n      ${e.message.split('\n')[0]}`); }
    for (const c of browser.contexts()) await c.close().catch(() => {});
  }
  console.log(`\n${n - fail}/${n} test geçti`);
  await browser.close(); web.close();
  process.exit(fail ? 1 : 0);
})();
