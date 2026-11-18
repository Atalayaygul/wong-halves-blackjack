#!/usr/bin/env node
/*
 * Sapma eşikleri (Illustrious 18 durumları): Wong Halves için hesap, Hi-Lo ile doğrulama.
 *
 * İki yöntem:
 *  1) Doğrusal (karşılaştırma için): sonsuz deste modeli + kart çıkarma etkisi; tek bir iki kartlık
 *     temsilî el, shoe başında.  eşik = TC(p0) − ΔEV(p0)/β,  β = Cov(ΔEV,TC)/Var(TC).
 *  2) Ölçüm (kullanılan): oyunun kendi motoru (wong-halves-blackjack.html içindeki engine bloğu)
 *     temel stratejiyle oynatılır. Bir oyuncu bir sapma durumuna geldiği her an (çok kartlı eller
 *     ve shoe'nun her derinliği dahil) görülmemiş kartların tam bileşimi p alınır, ΔEV(p) hesaplanır
 *     (sonsuz deste, peek koşullu) ve E[ΔEV | TC] = 0 olduğu TC yerel doğrusal regresyonla bulunur.
 *  ΔEV = sapma hamlesi − temel hamle (Stand−Hit, Double−Hit, Split−Stand, sigorta: 3·p10 − 1).
 *  TC(p) = −52 · Σ etiket·p  (görülmemiş kartlara göre, dengeli sayım).
 *
 * Doğrulama: aynı yöntemle bulunan Hi-Lo eşikleri yayımlanmış Illustrious 18 ile
 * karşılaştırılır. Kaynak: countingedge.com "The Illustrious 18 Card Counting Indices"
 * (Wizard of Odds'tan; D. Schlesinger, Blackjack Attack; 6 deste, S17, DAS).
 * Geçme ölçütü çalıştırmadan önce sabitlendi: 18 durumun en az 15'i ±1 içinde VE
 * sigorta ile 16 v 10 tam eşleşmeli. Geçmezse Halves sonuçları kullanılmaz.
 *
 *   node dogrulama/sapma-analizi.js [--el=1500000]   → sapma-sonuclari.json yazar
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DECKS = 6;
const VAL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];                 // grup sırası: A,2,3,4,5,6,7,8,9,T
const FULL = [4, 4, 4, 4, 4, 4, 4, 4, 4, 16].map(x => x * DECKS);
const TAGS = {
  halves: [-1, 0.5, 1, 1, 1.5, 1, 0.5, 0, -0.5, -1],
  hilo: [-1, 1, 1, 1, 1, 1, 0, 0, 0, -1]
};
const G = { A: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, T: 9 };

// kind: ins = sigorta · SH = Stand mı Hit mi · DH = Double mı Hit mi · PS = Split mi Stand mi
const PLAYS = [
  { key: 'ins', kind: 'ins', up: 'A', ref: 3 },
  { key: '16v10', kind: 'SH', cards: ['T', '6'], up: 'T', ref: 0 },
  { key: '15v10', kind: 'SH', cards: ['T', '5'], up: 'T', ref: 4 },
  { key: 'TTv5', kind: 'PS', cards: ['T', 'T'], up: '5', ref: 5 },
  { key: 'TTv6', kind: 'PS', cards: ['T', 'T'], up: '6', ref: 4 },
  { key: '10v10', kind: 'DH', cards: ['6', '4'], up: 'T', ref: 4 },
  { key: '12v3', kind: 'SH', cards: ['T', '2'], up: '3', ref: 2 },
  { key: '12v2', kind: 'SH', cards: ['T', '2'], up: '2', ref: 3 },
  { key: '11vA', kind: 'DH', cards: ['6', '5'], up: 'A', ref: 1 },
  { key: '9v2', kind: 'DH', cards: ['5', '4'], up: '2', ref: 1 },
  { key: '10vA', kind: 'DH', cards: ['6', '4'], up: 'A', ref: 4 },
  { key: '9v7', kind: 'DH', cards: ['5', '4'], up: '7', ref: 3 },
  { key: '16v9', kind: 'SH', cards: ['T', '6'], up: '9', ref: 5 },
  { key: '13v2', kind: 'SH', cards: ['T', '3'], up: '2', ref: -1 },
  { key: '12v4', kind: 'SH', cards: ['T', '2'], up: '4', ref: 0 },
  { key: '12v5', kind: 'SH', cards: ['T', '2'], up: '5', ref: -2 },
  { key: '12v6', kind: 'SH', cards: ['T', '2'], up: '6', ref: -1 },
  { key: '13v3', kind: 'SH', cards: ['T', '3'], up: '3', ref: -2 }
];

// Krupiyenin son toplam dağılımı [17,18,19,20,21,batma]; S17; peek koşullu.
function dealerDist(p, up) {
  const memo = new Map();
  function fin(total, ace) {
    const k = total * 2 + (ace ? 1 : 0);
    if (memo.has(k)) return memo.get(k);
    const out = [0, 0, 0, 0, 0, 0];
    if (total > 21) out[5] = 1;
    else {
      const eff = ace && total + 10 <= 21 ? total + 10 : total;
      if (eff >= 17) out[eff - 17] = 1;
      else {
        for (let c = 0; c < 10; c++) {
          if (!p[c]) continue;
          const sub = fin(total + VAL[c], ace || c === 0);
          for (let i = 0; i < 6; i++) out[i] += p[c] * sub[i];
        }
      }
    }
    memo.set(k, out);
    return out;
  }
  const hole = p.slice();
  if (up === 0) hole[9] = 0; // As açık: kapalı kart 10 değil (blackjack yok)
  if (up === 9) hole[0] = 0; // 10 açık: kapalı kart As değil
  const hs = hole.reduce((a, b) => a + b, 0);
  const res = [0, 0, 0, 0, 0, 0];
  for (let c = 0; c < 10; c++) {
    if (!hole[c]) continue;
    const sub = fin(VAL[up] + VAL[c], up === 0 || c === 0);
    for (let i = 0; i < 6; i++) res[i] += (hole[c] / hs) * sub[i];
  }
  return res;
}

function playerEV(p, D) {
  const eff = (t, a) => (a && t + 10 <= 21 ? t + 10 : t);
  function stand(e) {
    if (e > 21) return -1;
    let ev = D[5];
    for (let d = 17; d <= 21; d++) ev += D[d - 17] * (e > d ? 1 : e === d ? 0 : -1);
    return ev;
  }
  const memo = new Map();
  function best(t, a) { // Double'sız en iyi devam
    if (t > 21) return -1;
    const k = t * 2 + (a ? 1 : 0);
    if (memo.has(k)) return memo.get(k);
    const v = Math.max(stand(eff(t, a)), hit(t, a));
    memo.set(k, v);
    return v;
  }
  function hit(t, a) {
    let ev = 0;
    for (let c = 0; c < 10; c++) if (p[c]) ev += p[c] * best(t + VAL[c], a || c === 0);
    return ev;
  }
  function dbl(t, a) {
    let ev = 0;
    for (let c = 0; c < 10; c++) {
      if (!p[c]) continue;
      const nt = t + VAL[c];
      ev += p[c] * (nt > 21 ? -1 : stand(eff(nt, a || c === 0)));
    }
    return 2 * ev;
  }
  return { eff, stand, hit, dbl };
}

// Sert toplamlar için (sapma durumlarının hepsi serttir; sert 9–16'da As 11 sayılamaz).
function deltaEVt(p, kind, up, total) {
  if (kind === 'ins') return 3 * p[9] - 1; // 1 birim sigortanın beklentisi
  const E = playerEV(p, dealerDist(p, up));
  if (kind === 'SH') return E.stand(total) - E.hit(total, false);
  if (kind === 'DH') return E.dbl(total, false) - E.hit(total, false);
  // PS: her el bir 10 ile başlar, bir kart alır, sonra Stand/Hit/Double (DAS); yeniden bölme yok sayılır.
  let ev = 0;
  for (let c = 0; c < 10; c++) {
    if (!p[c]) continue;
    const nt = 10 + VAL[c], na = c === 0;
    ev += p[c] * Math.max(E.stand(E.eff(nt, na)), E.hit(nt, na), E.dbl(nt, na));
  }
  return 2 * ev - E.stand(20);
}
const totalOf = play => (play.cards || []).reduce((a, r) => a + VAL[G[r]], 0);
const tcOf = (p, tags) => -52 * tags.reduce((acc, t, i) => acc + t * p[i], 0);

// ---------------------------------------------------------------- 1) doğrusal yöntem
function linearIndex(play, tags) {
  const n0 = FULL.slice();
  for (const r of (play.cards || []).concat([play.up])) n0[G[r]]--;
  const N0 = n0.reduce((a, b) => a + b, 0);
  const p0 = n0.map(x => x / N0);
  const f = p => deltaEVt(p, play.kind, G[play.up], totalOf(play));
  const d0 = f(p0), h = 1e-4, g = [];
  for (let r = 0; r < 10; r++) {
    const pp = p0.slice(); pp[r] += h;
    const pm = p0.slice(); pm[r] -= h;
    for (let i = 0; i < 10; i++) { pp[i] /= 1 + h; pm[i] /= 1 - h; }
    g.push((f(pp) - f(pm)) / (2 * h));
  }
  const C = (r, s) => (r === s ? p0[r] : 0) - p0[r] * p0[s];
  let cov = 0, vr = 0;
  for (let r = 0; r < 10; r++) {
    for (let s = 0; s < 10; s++) {
      cov += g[r] * -52 * tags[s] * C(r, s);
      vr += 52 * 52 * tags[r] * tags[s] * C(r, s);
    }
  }
  return tcOf(p0, tags) - d0 / (cov / vr);
}

// ---------------------------------------------------------------- 2) motor üzerinde ölçüm
function loadEngine() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'wong-halves-blackjack.html'), 'utf8');
  const m = html.match(/<script id="engine">([\s\S]*?)<\/script>/);
  if (!m || !m[1].trim()) throw new Error('<script id="engine"> bulunamadı ya da boş');
  const ctx = vm.createContext({});
  vm.runInContext(m[1], ctx, { filename: 'engine' });
  return ctx.WongBJ;
}
function measure(BJ, rounds, seed) {
  const grp = r => (r === 'A' ? 0 : BJ.isTen(r) ? 9 : Number(r) - 1);
  const t = new BJ.Table({ seed });
  const seats = [0, 1, 2].map(i => t.addSeat({ name: 'S' + i, bankroll: 1e12 }));
  const byKey = new Map(PLAYS.map(p => [p.key, []]));
  const playOf = new Map(PLAYS.map(p => [p.key, p]));
  function record(key, total) {
    const cnt = new Array(10).fill(0), c = t.shoe.cards;
    for (let i = t.shoe.pos; i < c.length; i++) cnt[grp(c[i].rank)]++;
    for (const b of t.burned) cnt[grp(b.rank)]++;
    for (const d of t.dealer) if (!d.up) cnt[grp(d.rank)]++;
    const n = cnt.reduce((a, b) => a + b, 0);
    const p = cnt.map(x => x / n), play = playOf.get(key);
    byKey.get(key).push([tcOf(p, TAGS.hilo), tcOf(p, TAGS.halves), deltaEVt(p, play.kind, G[play.up], total)]);
  }
  for (let k = 0; k < rounds; k++) {
    for (const s of seats) s.bet = 1;
    const g = t.playRound();
    let r = g.next();
    while (!r.done) {
      const ev = r.value;
      let ans;
      if (ev.type === 'insurance') {
        if (ev.seat === 0) record('ins', 0);
        ans = false;
      } else if (ev.type === 'decide') {
        const h = t.seats[ev.seat].hands[ev.hand], up = t.dealer[0].rank;
        const dv = BJ.findDeviation(h.cards, up, ev.options.D, ev.options.P);
        if (dv && byKey.has(dv.key)) record(dv.key, BJ.handValue(h.cards).total);
        ans = BJ.basicStrategy(h.cards, up, ev.options.D, ev.options.P); // oyun temel stratejiyle sürer
      }
      r = g.next(ans);
    }
    t.clearTable();
  }
  return byKey;
}
// E[ΔEV | TC] = 0 noktası: başlangıç tahmini çevresinde yerel doğrusal regresyon, üç tur.
function crossing(samples, col, x0) {
  let x = x0, used = 0;
  for (let it = 0; it < 3; it++) {
    let w = 1.5, sel;
    for (;;) {
      sel = samples.filter(s => Math.abs(s[col] - x) <= w);
      if (sel.length >= 400 || w > 6) break;
      w *= 1.5;
    }
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    const n = sel.length;
    for (const s of sel) { sx += s[col]; sy += s[2]; sxx += s[col] * s[col]; sxy += s[col] * s[2]; }
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n;
    x = -a / b;
    used = n;
  }
  return { x, used };
}

const arg = process.argv.find(a => a.startsWith('--el='));
const ROUNDS = arg ? Number(arg.slice(5)) : 1500000;
const BJ = loadEngine();
const t0 = Date.now();
const data = measure(BJ, ROUNDS, 4242);
const secs = ((Date.now() - t0) / 1000).toFixed(1);

const round = x => { const r = Math.round(x); return r === 0 ? 0 : r; };
const out = [];
let within1 = 0, exactKey = 0;
console.log('Motor ölçümü: ' + ROUNDS.toLocaleString('tr-TR') + ' el, ' + secs + ' sn\n');
console.log('Durum    örnek | Hi-Lo doğr. ölçüm yuvarlı yayımlanan | Halves doğr. ölçüm yuvarlı');
for (const play of PLAYS) {
  const s = data.get(play.key);
  const linHL = linearIndex(play, TAGS.hilo), linHV = linearIndex(play, TAGS.halves);
  const mHL = crossing(s, 0, linHL), mHV = crossing(s, 1, linHV);
  const hlr = round(mHL.x), hvr = round(mHV.x);
  if (Math.abs(hlr - play.ref) <= 1) within1++;
  if ((play.key === 'ins' || play.key === '16v10') && hlr === play.ref) exactKey++;
  const mark = hlr === play.ref ? '  ' : Math.abs(hlr - play.ref) <= 1 ? ' ~' : ' ✗';
  console.log(play.key.padEnd(7) + String(s.length).padStart(7) + ' |' + linHL.toFixed(2).padStart(9) + mHL.x.toFixed(2).padStart(7) +
    String(hlr).padStart(8) + String(play.ref).padStart(11) + mark + ' |' + linHV.toFixed(2).padStart(10) + mHV.x.toFixed(2).padStart(7) +
    String(hvr).padStart(8));
  out.push({
    key: play.key, samples: s.length,
    hilo: { linear: +linHL.toFixed(3), measured: +mHL.x.toFixed(3), idx: hlr, ref: play.ref },
    halves: { linear: +linHV.toFixed(3), measured: +mHV.x.toFixed(3), idx: hvr }
  });
}
const pass = within1 >= 15 && exactKey === 2;
console.log('\nHi-Lo doğrulaması (ölçüm): ' + within1 + '/18 durum ±1 içinde; sigorta ve 16 v 10 tam eşleşme: ' + exactKey +
  '/2 → ' + (pass ? 'GEÇTİ' : 'GEÇMEDİ'));
const file = path.join(__dirname, 'sapma-sonuclari.json');
fs.writeFileSync(file, JSON.stringify({
  method: 'motor üzerinde ölçüm: gerçek karar anlarında görülmemiş bileşimle ΔEV (sonsuz deste, peek), E[ΔEV|TC]=0; 6 deste, S17, DAS',
  reference: 'countingedge.com (Wizard of Odds / Blackjack Attack Illustrious 18, Hi-Lo, 6 deste S17 DAS)',
  passBar: 'en az 15/18 ±1 ve sigorta + 16v10 tam',
  rounds: ROUNDS, passed: pass, within1, plays: out
}, null, 2) + '\n');
console.log('Yazıldı: ' + path.relative(process.cwd(), file));
process.exit(pass ? 0 : 1);
