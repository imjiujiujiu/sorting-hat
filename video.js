// 用存下來的照片與結果，重演一次分類過程並輸出影片。全程在使用者的瀏覽器裡完成。
import { Muxer, ArrayBufferTarget } from './mp4-muxer.mjs';

const W = 720, H = 1280, FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const COLOR = {g:['#c42f36', '#ff9d8f'], s:['#238657', '#8fe0b2'], r:['#2f66c9', '#a6c5ff'], h:['#dcab1d', '#f3d365']};
const GOLD = '#ecca6c', INK = '#f1e8d2', SOFT = '#b0a3cc';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => 1 - (1 - clamp(x)) ** 3;
const back = x => { x = clamp(x) - 1; return 1 + 2.4 * x ** 3 + 1.4 * x ** 2 };
const rand = seed => () => { let t = seed = seed + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const canvas = (w = W, h = H) => Object.assign(document.createElement('canvas'), {width:w, height:h});

async function picture(url){
  const r = await fetch(url, {cache:'no-store'}); if (!r.ok) throw new Error('photo');
  const im = new Image(), u = URL.createObjectURL(await r.blob()); im.src = u; await im.decode(); return im;
}
async function asset(src){ const im = new Image(); im.src = src; await im.decode(); return im }

function lines(c, text, max){
  const out = []; let row = '';
  for (const ch of text) {
    if (row && c.measureText(row + ch).width > max && !'，。！？、」）…'.includes(ch)) { out.push(row); row = '' }
    row += ch;
  }
  if (row) out.push(row); return out;
}
function text(c, s, x, y, {size = 30, weight = 500, color = INK, align = 'center', max = 640, gap = 1.5} = {}){
  c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  const rows = lines(c, s, max); rows.forEach((r, i) => c.fillText(r, x, y + i * size * gap)); return rows.length * size * gap;
}
function round(c, x, y, w, h, r){ c.beginPath(); c.roundRect(x, y, w, h, r) }
function cover(c, im, x, y, w, h, py = .25){
  const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / k, sh = h / k;
  c.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) * py, sw, sh, x, y, w, h);
}

function backdrop(paper){
  const cv = canvas(), c = cv.getContext('2d');
  c.fillStyle = paper ? '#231635' : '#110c1f'; c.fillRect(0, 0, W, H);
  if (paper) {
    c.fillStyle = 'rgba(165,131,201,.085)';
    const leaf = new Path2D('M36 8c9 9 14 17 8 26 9-3 17 2 18 10-8-1-13 2-17 8 1 9-3 16-9 22-6-6-10-13-9-22-4-6-9-9-17-8 1-8 9-13 18-10-6-9-1-17 8-26z');
    for (let j = -1; j < 14; j++) for (let i = -1; i < 9; i++) { c.save(); c.translate(i * 88 + (j % 2 ? 44 : 0), j * 100); c.scale(1.2, 1.2); c.fill(leaf); c.restore() }
  }
  const glow = (x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(0, 0, W, H) };
  if (paper) { glow(160, 160, 620, 'rgba(255,180,90,.17)'); glow(610, 700, 600, 'rgba(255,180,90,.11)') }
  else { glow(360, -40, 900, 'rgba(72,44,134,.85)'); glow(360, 1420, 620, 'rgba(110,60,20,.55)') }
  return cv;
}
function embers(c, t, seed = 7){
  const r = rand(seed);
  for (let i = 0; i < 34; i++) {
    const x = r() * W, y0 = r() * H, v = 8 + r() * 22, s = 1.2 + r() * 2.2, p = r() * 6.3;
    const y = ((y0 - v * t) % H + H) % H, a = .35 + .3 * Math.sin(t * 1.6 + p), px = x + Math.sin(t * .5 + p) * 12;
    c.fillStyle = '#ffcf7a'; c.globalAlpha = a * .16; c.beginPath(); c.arc(px, y, s * 4, 0, 7); c.fill();
    c.globalAlpha = a; c.beginPath(); c.arc(px, y, s, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
}
function shield(c, h, name, x, y, k){
  c.save(); c.translate(x, y); c.scale(k, k); c.translate(-52, -64);
  c.shadowColor = COLOR[h][0]; c.shadowBlur = 50; c.fillStyle = COLOR[h][0];
  c.fill(new Path2D('M52 3c14 9 30 13 48 14v45c0 32-20 51-48 63C24 113 4 94 4 62V17C22 16 38 12 52 3z'));
  c.shadowBlur = 0; c.strokeStyle = 'rgba(255,246,224,.6)'; c.lineWidth = 2;
  c.stroke(new Path2D('M52 15c11 6 23 9 37 10v37c0 25-15 40-37 50-22-10-37-25-37-50V25c14-1 26-4 37-10z'));
  c.restore(); text(c, name[0], x, y - 2 * k, {size:46 * k, weight:700, color:'#fff6e0'});
}
function framed(c, a, photo, img, name, plate = true){
  const {f, w, h, e} = a, b = f.oval ? 0 : Math.min(w, h) * f.w;
  c.save(); c.translate(a.x + w / 2, a.y); c.rotate(a.r * Math.PI / 180); c.translate(-w / 2, 0);
  c.strokeStyle = '#8d7a5c'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(w * .24, 4); c.lineTo(w / 2, -20); c.lineTo(w * .76, 4); c.stroke();
  c.save(); c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 22; c.shadowOffsetX = 6; c.shadowOffsetY = 14; c.fillStyle = '#0d0818'; c.beginPath();
  f.oval ? c.ellipse(w / 2, h / 2, w * .48, h * .485, 0, 0, 7) : c.rect(2, 2, w - 4, h - 4); c.fill(); c.restore();
  c.save(); c.beginPath(); f.oval ? c.ellipse(w / 2, h / 2, w * .42, h * .436, 0, 0, 7) : c.rect(b - 2, b - 2, w - 2 * b + 4, h - 2 * b + 4); c.clip();
  f.oval ? cover(c, photo, w * .08, h * .064, w * .84, h * .872) : cover(c, photo, b - 2, b - 2, w - 2 * b + 4, h - 2 * b + 4); c.restore();
  if (f.oval) c.drawImage(img, 0, 0, w, h);
  else { const S = img.naturalWidth, q = S * f.cut / 100, sx = [0, q, S - q, S], dx = [0, b, w - b, w], dy = [0, b, h - b, h];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) c.drawImage(img, sx[i], sx[j], sx[i + 1] - sx[i], sx[j + 1] - sx[j], dx[i] - .3, dy[j] - .3, dx[i + 1] - dx[i] + .6, dy[j + 1] - dy[j] + .6) }
  if (!plate) { c.restore(); return }
  const s = clamp(w * .085, 15, 34); c.font = `700 ${s}px ${FONT}`; const pw = c.measureText(name).width + s * 1.8, ph = s * 1.9;
  round(c, w / 2 - pw / 2 - 3, h - ph * .42 - 3, pw + 6, ph + 6, 6); c.fillStyle = '#5e4415'; c.fill();
  round(c, w / 2 - pw / 2 - 1.5, h - ph * .42 - 1.5, pw + 3, ph + 3, 5); c.fillStyle = '#d9b45c'; c.fill();
  round(c, w / 2 - pw / 2, h - ph * .42, pw, ph, 4); c.fillStyle = COLOR[e.house][0]; c.fill();
  text(c, name, w / 2, h + ph * .1, {size:s, weight:700, color:e.house === 'h' ? '#241803' : '#fff8e6'}); c.restore();
}

/* 每個人的橋段 */
function act(e, k, short){
  const {photo, verdict, HOUSE, TRAIT, LINES, hat, night} = k, [hc, ht] = COLOR[e.house], name = HOUSE[e.house];
  const card = {x:140, y:590, w:440, h:500}, size = 640, hy = card.y + 74 - size * .88;
  const wear = (c, t, frame, drop = 1, pop = 1) => {
    c.save(); c.translate(360, 840); c.scale(pop, pop); c.translate(-360, -840);
    c.save(); c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 40; c.shadowOffsetY = 18; round(c, card.x, card.y, card.w, card.h, 26); c.fillStyle = '#1d1531'; c.fill(); c.restore();
    c.save(); round(c, card.x, card.y, card.w, card.h, 26); c.clip(); cover(c, photo, card.x, card.y, card.w, card.h, .2); c.restore();
    round(c, card.x, card.y, card.w, card.h, 26); c.strokeStyle = '#c79a3a'; c.lineWidth = 2.5; c.stroke(); c.restore();
    c.drawImage(hat[frame], 360 - size / 2, hy - (1 - drop) * 760, size, size);
  };
  const base = (c, t) => { c.drawImage(night, 0, 0); embers(c, t) };
  const said = verdict(e), cps = short ? 15 : 11, typing = said.length / cps + (short ? .5 : .8), think = short ? 2.4 : 4.8;
  const pick = short ? [LINES[0], LINES[5]] : [LINES[0], LINES[1], LINES[5]];
  const parts = Array.from({length:120}, (_, i) => { const r = rand(i * 31 + 5), a = r() * 6.3, v = 120 + r() * 620; return [Math.cos(a) * v, Math.sin(a) * v, 1.6 + r() * 3.4, .7 + r() * 1.1] });
  const res = e.reason === 'manual' ? null : e.result, order = res ? Object.keys(HOUSE).sort((a, b) => res.totals[b] - res.totals[a]) : [];
  return [
    {d:short ? 1.5 : 2.1, draw(c, t){
      base(c, t); wear(c, t, 0, short ? back((t - .5) / .6) : back((t - .9) / .7), .86 + .14 * ease(t / .5));
      text(c, e.role ? `今晚扮演：${e.role}` : '今晚的定裝照', 360, 1165, {size:36, weight:700});
    }},
    {d:think, draw(c, t){ base(c, t + 2); wear(c, t, Math.floor(t * 20) % 48); text(c, pick[Math.min(pick.length - 1, Math.floor(t / think * pick.length))], 360, 1165, {size:36, color:GOLD}) }},
    {d:typing, draw(c, t){
      base(c, t + 7); wear(c, t, 0); const n = Math.floor(t * cps); c.font = `500 32px ${FONT}`;
      const rows = lines(c, said, 620); let left = n; rows.forEach((r, i) => { const w = c.measureText(r).width; if (left > 0) text(c, r.slice(0, left), 360 - w / 2, 1150 + i * 46, {size:32, color:GOLD, align:'left', max:9999}); left -= r.length });
    }},
    {d:short ? 5 : 7.5, draw(c, t){
      base(c, t + 11); const g = c.createRadialGradient(360, 300, 0, 360, 300, 620); g.addColorStop(0, hc + '88'); g.addColorStop(1, hc + '00'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      const s = ease(t / .45); c.save(); c.globalAlpha = clamp(t / .15); shield(c, e.house, name, 360, 270, 2.1 * (2.2 - 1.2 * s)); c.restore();
      c.globalAlpha = clamp((t - .3) / .4); text(c, name, 360, 480, {size:96, weight:700, color:ht}); text(c, e.reason === 'uniform' ? `穿著${name}的標誌，帽子尊重這個選擇` : TRAIT[e.house], 360, 560, {size:28, color:SOFT}); c.globalAlpha = 1;
      let y = 640;
      order.forEach((k, i) => { const v = +res.totals[k], p = ease((t - .6 - i * .1) / .9);
        text(c, HOUSE[k], 70, y, {size:28, weight:k === e.house ? 700 : 500, align:'left'});
        round(c, 210, y - 9, 380, 18, 9); c.fillStyle = '#30244f'; c.fill(); if (p * v > 1) { round(c, 210, y - 9, Math.max(18, 380 * v / 100 * p), 18, 9); c.fillStyle = COLOR[k][0]; c.fill() }
        text(c, String(Math.round(v * p)), 650, y, {size:28, weight:700, align:'right'}); y += 58 });
      c.globalAlpha = clamp((t - 1.2) / .6); if (e.comment) text(c, e.comment, 70, y + 40, {size:29, align:'left', max:580, gap:1.62}); c.globalAlpha = 1;
      if (t < 2) for (const [vx, vy, r, l] of parts) { const a = 1 - t / l; if (a <= 0) continue; const q = (1 - Math.exp(-2.2 * t)) / 2.2; c.globalAlpha = a; c.fillStyle = r > 3 ? ht : '#ffd98a'; c.beginPath(); c.arc(360 + vx * q * 1.6, 270 + vy * q * 1.6 + 160 * t * t, r, 0, 7); c.fill() }
      c.globalAlpha = clamp(1 - t / .3) * .8; c.fillStyle = '#fff3d0'; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    }}
  ];
}

async function encode(scenes, fps, bitrate, progress, signal){
  const total = scenes.reduce((a, s) => a + s.d, 0), n = Math.round(total * fps), cv = canvas(), c = cv.getContext('2d', {alpha:false});
  const at = T => { let i = 0; while (i < scenes.length - 1 && T >= scenes[i].d) T -= scenes[i++].d; c.globalAlpha = 1; scenes[i].draw(c, T) };
  const stop = () => { if (signal.aborted) throw new DOMException('', 'AbortError') };
  let cfg = null, kind = 'avc';
  if ('VideoEncoder' in window) for (const [codec, k] of [['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42e01f', 'avc'], ['vp09.00.31.08', 'vp9']]) {
    const t = {codec, width:W, height:H, bitrate, framerate:fps, ...(k === 'avc' ? {avc:{format:'avc'}} : {})};
    try { if ((await VideoEncoder.isConfigSupported(t)).supported) { cfg = t; kind = k; break } } catch {}
  }
  if (cfg) {
    const target = new ArrayBufferTarget(), mux = new Muxer({target, video:{codec:kind, width:W, height:H, frameRate:fps}, fastStart:'in-memory'}); let bad = null;
    const enc = new VideoEncoder({output:(chunk, meta) => mux.addVideoChunk(chunk, meta), error:e => bad = e}); enc.configure(cfg);
    try {
      for (let i = 0; i < n; i++) {
        stop(); if (bad) throw bad; at(i / fps);
        const f = new VideoFrame(cv, {timestamp:Math.round(i * 1e6 / fps), duration:Math.round(1e6 / fps)}); enc.encode(f, {keyFrame:i % (fps * 2) === 0}); f.close();
        while (enc.encodeQueueSize > 5) { stop(); if (bad) throw bad; await new Promise(r => setTimeout(r, 4)) }
        if (i % 6 === 0) { progress(i / n); await new Promise(r => setTimeout(r)) }
      }
      await enc.flush(); if (bad) throw bad;
    } finally { if (enc.state !== 'closed') enc.close() }
    mux.finalize(); return new Blob([target.buffer], {type:'video/mp4'});
  }
  // 舊瀏覽器：即時錄製
  if (!window.MediaRecorder || !cv.captureStream) throw new Error('unsupported');
  const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); at(0);
  const rec = new MediaRecorder(cv.captureStream(fps), {mimeType:type, videoBitsPerSecond:bitrate}), chunks = []; rec.ondataavailable = e => chunks.push(e.data);
  const done = new Promise(r => rec.onstop = r); rec.start(); const t0 = performance.now();
  try { for (let T = 0; T < total; T = (performance.now() - t0) / 1000) { stop(); at(T); progress(T / total); await new Promise(requestAnimationFrame) } } finally { rec.stop() }
  await done; return new Blob(chunks, {type:type.split(';')[0]});
}

/* 載入照片、字體、畫框 */
async function prepare(list, site){
  const {HOUSE, TRAIT, LINES, verdict, Hat} = site;
  await Hat.load(); if (!Hat.frames) throw new Error('asset');
  const words = [...new Set(list.map(e => e.role + e.comment + verdict(e)).join('') + Object.values(HOUSE).join('') + Object.values(TRAIT).join('') + LINES.join('') + '今晚扮演：定裝照分類帽的結果相片牆個穿著標誌，尊重這選擇0123456789')].join('');
  await Promise.all([500, 700].map(w => document.fonts.load(`${w} 30px "Noto Sans TC"`, words))).catch(() => {});
  const photos = new Map(await Promise.all(list.map(async e => [e.id, await picture(e.photo)])));
  const frames = {}; for (const n of ['gold', 'wood', 'dark', 'oval']) frames['frame-' + n] = await asset(`frame-${n}.webp`);
  return {photos, frames, night:backdrop(false), paper:backdrop(true)};
}
/* 把畫框重新排進直式畫面：從大到小試，找出放得下的最大尺寸 */
function pack(art, bw, bh){
  const mean = art.reduce((t, a) => t + a.w, 0) / art.length, rnd = rand(art.length * 97 + 3);
  for (let size = 460; size > 40; size *= .975) {
    const k = size / mean, gy = 18 + 40 * Math.min(1, k * .9), gx = 16; let best = null;
    for (let n = 0; n < 70; n++) {
      const done = []; let ok = true;
      for (const a of art.map(a => [rnd() - a.h / 900, a]).sort((p, q) => p[0] - q[0]).map(p => p[1])) {
        const w = a.w * k, h = a.h * k; if (w > bw) { ok = false; break }
        let at = null;
        for (let i = 0; i < 26; i++) {
          const q = i / 25, x = q * (bw - w); let y = 0, hit;
          while (hit = done.find(d => x < d.x + d.w + gx && x + w + gx > d.x && y < d.y + d.h + gy && y + h + gy > d.y)) y = hit.y + hit.h + gy + .01;
          const cost = y + h * .2 + Math.min(q, 1 - q) * 60; if (!at || cost < at.cost) at = {x, y, cost};
        }
        if (at.y + h > bh - 24) { ok = false; break }
        done.push({...a, w, h, x:at.x, y:at.y});
      }
      if (!ok) continue;
      const end = Math.max(...done.map(d => d.y + d.h)), bottoms = [0, 1].map(s => Math.max(0, ...done.filter(d => (d.x + d.w / 2 > bw / 2) == s).map(d => d.y + d.h)));
      const score = Math.abs(bottoms[0] - bottoms[1]) - end * .2; if (!best || score < best.score) best = {done, end, score};
    }
    if (best) {
      // 左右、上下多出來的空間平均分掉
      const {done, end} = best, x0 = Math.min(...done.map(d => d.x)), x1 = Math.max(...done.map(d => d.x + d.w)), f = end > 0 ? Math.min(1.12, (bh - 24) / end) : 1, top = (bh - 24 - end * f) / 2;
      const order = new Map(art.map((a, i) => [a.e.id, i]));
      const out = done.map(d => ({...d, x:d.x + (bw - x0 - x1) / 2, y:top + d.y * f + d.h * (f - 1) / 2}));
      // 往中間靠：左右邊界和中間的空隙分得平均，看起來比較像隨手掛的
      out.forEach((d, i) => {
        const dir = d.x + d.w / 2 < bw / 2 ? 1 : -1, near = out.filter(o => o !== d && d.y < o.y + o.h + 10 && o.y < d.y + d.h + 10);
        const free = Math.max(0, Math.min(Math.abs(bw / 2 - d.x - d.w / 2), ...near.map(o => dir > 0 ? o.x > d.x ? o.x - d.x - d.w - gx : 1e4 : o.x < d.x ? d.x - o.x - o.w - gx : 1e4)));
        d.x += dir * free * (.3 + rnd() * .3);
      });
      return out.sort((a, b) => order.get(a.e.id) - order.get(b.e.id));
    }
  }
  return art;
}
/* 全部人的牆面，t 為進場秒數 */
function wallScene(list, site, kit){
  const {arrange, HOUSE} = site, {photos, frames, paper} = kit;
  const art = pack(arrange([...list].reverse(), 599), 652, 1090);
  return (c, t) => { c.drawImage(paper, 0, 0, W, H); embers(c, t); text(c, '相片牆', 360, 80, {size:50, weight:700});
    c.save(); c.translate(34, 156);
    art.forEach((a, i) => { const p = ease((t - i * .16) / .5); if (p <= 0) return; c.globalAlpha = p; c.save(); c.translate(0, (1 - p) * -40); framed(c, a, photos.get(a.e.id), frames[a.f.img], HOUSE[a.e.house]); c.restore() }); c.restore(); c.globalAlpha = 1 };
}
const own = (e, site, mw, mh) => { const o = site.arrange(site.all, 599).find(a => a.e.id === e.id), k = Math.min(mw / o.w, mh / o.h); return {...o, w:o.w * k, h:o.h * k, x:360 - o.w * k / 2} };

/** 影片。list：要演出的人（一位或全部） */
export async function make(list, site, progress, signal){
  const {HOUSE, TRAIT, LINES, verdict, Hat} = site, group = list.length > 1, kit = await prepare(list, site), {photos, frames, night, paper} = kit, scenes = [];
  if (group) scenes.push({d:2.6, draw(c, t){ c.drawImage(night, 0, 0); embers(c, t); c.drawImage(Hat.frames[Math.floor(t * 20) % 48], 50, 230, 620, 620); c.globalAlpha = ease(t / .6); text(c, '分類帽', 360, 900, {size:92, weight:700}); text(c, `今晚的 ${list.length} 個分類結果`, 360, 990, {size:34, color:SOFT}); c.globalAlpha = 1 }});
  for (const e of list) scenes.push(...act(e, {HOUSE, TRAIT, LINES, verdict, hat:Hat.frames, night, photo:photos.get(e.id)}, group));
  if (group) scenes.push({d:6, draw:wallScene(list, site, kit)});
  else {
    const e = list[0], a = own(e, site, 520, 780); a.r *= .6; a.y = 590 - a.h / 2;
    scenes.push({d:3.6, draw(c, t){ c.drawImage(paper, 0, 0); embers(c, t); const p = ease(t / .6); c.globalAlpha = p; c.save(); c.translate(0, (1 - p) * -60); framed(c, a, photos.get(e.id), frames[a.f.img], HOUSE[e.house]); c.restore(); if (e.role) text(c, e.role, 360, a.y + a.h + 120, {size:36, weight:700}); c.globalAlpha = 1 }});
  }
  return encode(scenes, group ? 24 : 30, group ? 2.8e6 : 5e6, progress, signal);
}

/** 9:16 圖片（1080×1920）。一位是結果海報，多位是整面相片牆 */
export async function poster(list, site){
  const kit = await prepare(list, site), {HOUSE, TRAIT} = site, cv = canvas(1080, 1920), c = cv.getContext('2d', {alpha:false}); c.imageSmoothingQuality = 'high'; c.scale(1.5, 1.5);
  if (list.length > 1) wallScene(list, site, kit)(c, 99);
  else {
    const e = list[0], [hc, ht] = COLOR[e.house], name = HOUSE[e.house], r = e.reason === 'manual' ? null : e.result, S = 290;
    c.font = `500 25px ${FONT}`; const rows = e.comment ? lines(c, e.comment, 570).length : 0;
    // 其他內容先算高度，剩下的空間給畫框，評語再長也不會被切掉
    const rest = 200 + 112 + (e.role ? 50 : 0) + (r ? 246 : 20) + (rows ? rows * 40 : 0), a = own(e, site, 470, Math.min(480, H - 90 - rest)); a.r *= .35;
    let y = Math.max(26, (H - rest - a.h) / 2 - 14);
    c.drawImage(kit.paper, 0, 0, W, H);
    const g = c.createRadialGradient(360, y + 420, 0, 360, y + 420, 760); g.addColorStop(0, hc + '80'); g.addColorStop(1, hc + '00'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    embers(c, 3, 21);
    const d = c.createLinearGradient(0, 560, 0, H); d.addColorStop(0, 'rgba(17,12,31,0)'); d.addColorStop(.4, 'rgba(17,12,31,.82)'); d.addColorStop(1, 'rgba(17,12,31,.92)'); c.fillStyle = d; c.fillRect(0, 0, W, H);
    a.y = y + 200; framed(c, a, kit.photos.get(e.id), kit.frames[a.f.img], name, false);
    const hat = await asset('hat2.webp'); c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 24; c.shadowOffsetY = 10; c.drawImage(hat, 360 - S / 2, a.y + 16 - S * .85, S, S); c.restore();
    y = a.y + a.h + 74; c.font = `700 74px ${FONT}`; const nw = c.measureText(name).width, left = 360 - (nw + 86) / 2;
    shield(c, e.house, name, left + 32, y, .64); text(c, name, left + 86, y, {size:74, weight:700, color:ht, align:'left', max:9999}); y += 62;
    if (e.role) { text(c, e.role, 360, y + 4, {size:32, weight:700}); y += 50 }
    text(c, e.reason === 'uniform' ? `穿著${name}的標誌，帽子尊重這個選擇` : TRAIT[e.house], 360, y, {size:24, color:SOFT}); y += 58;
    if (r) { for (const k of Object.keys(HOUSE).sort((a, b) => r.totals[b] - r.totals[a])) { const v = +r.totals[k];
      text(c, HOUSE[k], 75, y, {size:25, weight:k === e.house ? 700 : 500, align:'left'}); round(c, 200, y - 8, 385, 16, 8); c.fillStyle = '#30244f'; c.fill();
      if (v > 0) { round(c, 200, y - 8, Math.max(16, 385 * v / 100), 16, 8); c.fillStyle = COLOR[k][0]; c.fill() } text(c, String(v), 645, y, {size:25, weight:700, align:'right'}); y += 44 } y += 20 }
    if (rows) text(c, e.comment, 75, y, {size:25, align:'left', max:570, gap:1.6});
  }
  return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('asset')), 'image/jpeg', .93));
}
