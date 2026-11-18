#!/usr/bin/env node
/*
 * Motor testi. Oyun dosyasındaki <script id="engine"> bloğunu (kopyasını değil, aynı
 * kaynağı) Node'da çalıştırır; app bloğunun sözdizimini de denetler.
 *
 *   node dogrulama/motor-testi.js            # 1.000.000 el
 *   node dogrulama/motor-testi.js --el=3000000
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HTML_PATH = path.join(__dirname, '..', 'wong-halves-blackjack.html');
const html = fs.readFileSync(HTML_PATH, 'utf8');
function block(id) {
  const m = html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'));
  if (!m || !m[1].trim()) throw new Error('<script id="' + id + '"> bulunamadı ya da boş');
  return m[1];
}
const ctx = vm.createContext({});
vm.runInContext(block('engine'), ctx, { filename: 'engine' });
const BJ = ctx.WongBJ;
if (!BJ || typeof BJ.Table !== 'function') throw new Error('WongBJ yüklenmedi');
new vm.Script(block('app'), { filename: 'app' }); // yalnızca sözdizimi

let fails = 0, checks = 0;
function ok(cond, msg) { checks++; if (!cond) { fails++; console.log('  HATA:', msg); } }
const arg = process.argv.find(a => a.startsWith('--el='));
const N = arg ? Number(arg.slice(5)) : 1000000;

// ------------------------------------------------------------------ 1. etiketler
const SPEC = { '2': 0.5, '7': 0.5, '3': 1, '4': 1, '6': 1, '5': 1.5, '8': 0, '9': -0.5, '10': -1, J: -1, Q: -1, K: -1, A: -1 };
for (const r of BJ.RANKS) ok(BJ.TAG2[r] / 2 === SPEC[r], 'etiket ' + r);
ok(BJ.RANKS.reduce((a, r) => a + BJ.TAG2[r], 0) === 0, 'bir destenin etiket toplamı 0');

// ------------------------------------------------------------------ 2. el değeri
const C = (...rs) => rs.map(r => ({ rank: r, suit: '♠' }));
const hv = (...rs) => BJ.handValue(C(...rs));
ok(hv('A', '6').total === 17 && hv('A', '6').soft, 'A,6 yumuşak 17');
ok(hv('A', '6', '10').total === 17 && !hv('A', '6', '10').soft, 'A,6,10 sert 17');
ok(hv('A', 'A').total === 12 && hv('A', 'A').soft, 'A,A yumuşak 12');
ok(hv('A', 'A', '9').total === 21, 'A,A,9 = 21');
ok(hv('10', 'K', '2').total === 22, '10,K,2 = 22');
ok(hv('A', 'K').total === 21, 'A,K = 21');

// ------------------------------------------------------------------ 3. deste ve TC
ok(BJ.decksLeftEstimate(311) === 6, '311 kart ≈ 6 deste');
ok(BJ.decksLeftEstimate(234) === 4.5, '234 kart = 4.5 deste');
ok(BJ.decksLeftEstimate(10) === 0.5, 'en az yarım deste');
ok(BJ.trueCount(12, 156) === 2, 'RC +6 ÷ 3 deste = +2');
ok(BJ.betUnits(1.9) === 1 && BJ.betUnits(2) === 2 && BJ.betUnits(3.2) === 4 && BJ.betUnits(4) === 6 &&
   BJ.betUnits(7) === 8 && BJ.betUnits(-3) === 1, 'bahis rampası');

// ------------------------------------------------------------------ 4. strateji ve sapmalar
const bs = (cards, up) => BJ.basicStrategy(C(...cards), up, true, true);
ok(bs(['10', '6'], '10') === 'H', '16 v 10 Hit');
ok(bs(['10', '2'], '4') === 'S', '12 v 4 Stand');
ok(bs(['10', '2'], '3') === 'H', '12 v 3 Hit');
ok(bs(['6', '5'], 'A') === 'H', '11 v A Hit (S17, 6 deste)');
ok(bs(['6', '5'], '10') === 'D', '11 v 10 Double');
ok(bs(['5', '4'], '2') === 'H' && bs(['5', '4'], '3') === 'D', '9 v 2 Hit, 9 v 3 Double');
ok(bs(['A', '7'], '2') === 'S' && bs(['A', '7'], '6') === 'D' && bs(['A', '7'], '9') === 'H', 'A,7 v 2/6/9');
ok(BJ.basicStrategy(C('A', '4', '3'), '6', false, false) === 'S', 'A,7 (3 kart) v 6 Stand');
ok(bs(['A', '8'], '6') === 'S', 'A,8 v 6 Stand (S17)');
ok(bs(['8', '8'], '10') === 'P' && bs(['A', 'A'], 'A') === 'P', '8,8 ve A,A hep Split');
ok(bs(['9', '9'], '7') === 'S' && bs(['9', '9'], '8') === 'P', '9,9 v 7 Stand, v 8 Split');
ok(bs(['4', '4'], '5') === 'P' && bs(['4', '4'], '4') === 'H', '4,4 v 5 Split (DAS), v 4 Hit');
ok(bs(['6', '6'], '2') === 'P' && bs(['6', '6'], '7') === 'H', '6,6 v 2 Split, v 7 Hit');
ok(bs(['5', '5'], '9') === 'D' && bs(['10', 'K'], '6') === 'S', '5,5 Double, 10,10 Stand');
for (const d of BJ.DEVIATIONS) {
  if (d.insurance) continue;
  const hand = BJ.canonicalHand(d);
  const b = BJ.basicStrategy(hand, d.up, true, true);
  ok(b === d.hi || b === d.lo, 'sapma ' + d.key + ': temel strateji (' + b + ') hi/lo içinde');
  ok(BJ.findDeviation(hand, d.up, true, true) === d, 'sapma ' + d.key + ': eşleşme');
}
ok(BJ.findDeviation(C('8', '8'), '10', true, true) === null, '8,8 v 10 bölünebiliyorsa 16v10 sapması yok');
const f88 = BJ.findDeviation(C('8', '8'), '10', true, false);
ok(f88 && f88.key === '16v10', '8,8 bölünemiyorsa 16v10 geçerli');
ok(BJ.findDeviation(C('6', '4'), '10', false, false) === null, '10 v 10, Double yoksa sapma yok');
ok(BJ.advise(C('10', '6'), 'K', true, true, 0).move === 'S', '16 v 10, TC 0 → Stand');
ok(BJ.advise(C('10', '6'), 'K', true, true, -0.5).move === 'H', '16 v 10, TC −0.5 → Hit');
// HTML'deki eşikler, dogrulama/sapma-analizi.js ölçümüyle aynı olmalı
const RES_FILE = path.join(__dirname, 'sapma-sonuclari.json');
if (fs.existsSync(RES_FILE)) {
  const res = JSON.parse(fs.readFileSync(RES_FILE, 'utf8'));
  ok(res.passed === true, 'sapma analizi Hi-Lo doğrulamasını geçmiş');
  for (const pl of res.plays) {
    const d = BJ.DEVIATIONS.find(x => x.key === pl.key);
    ok(d && d.tc === pl.halves.idx, 'sapma ' + pl.key + ': HTML eşiği ' + (d && d.tc) + ', ölçüm ' + pl.halves.idx);
  }
  ok(BJ.INSURANCE_TC === res.plays.find(p => p.key === 'ins').halves.idx, 'sigorta eşiği ölçümle aynı');
} else {
  ok(false, 'dogrulama/sapma-sonuclari.json yok (önce sapma-analizi.js çalıştır)');
}

// ------------------------------------------------------------------ 5. ödeme senaryoları
function rig(ranks, nSeats, bets) {
  const t = new BJ.Table({ seed: 7 });
  for (let i = 0; i < (nSeats || 1); i++) {
    const s = t.addSeat({ name: 'S' + i, bankroll: 1000 });
    s.bet = bets ? bets[i] : 10;
  }
  t.shoe.stackFront(ranks);
  return t;
}
const bsDecide = (t, ev) => {
  const h = t.seats[ev.seat].hands[ev.hand];
  return BJ.basicStrategy(h.cards, t.dealer[0].rank, ev.options.D, ev.options.P);
};
function play(t, decide, ins) {
  const types = [];
  const g = t.playRound();
  let r = g.next();
  while (!r.done) {
    const ev = r.value;
    types.push(ev.type);
    ok(t.counter.rc2 + t.unseenTag2() === 0, 'sayım dengesi (senaryo, ' + ev.type + ')');
    let ans;
    if (ev.type === 'decide') ans = decide(t, ev);
    else if (ev.type === 'insurance') ans = ins ? ins(t, ev) : false;
    r = g.next(ans);
  }
  return types;
}
{
  const t = rig(['A', 'A', 'T', 'T']);
  const ev = play(t, bsDecide);
  const s = t.seats[0];
  ok(s.net === 0 && s.hands[0].result === 'push', 'BJ v krupiye BJ = berabere');
  ok(ev.includes('insurance') && ev.includes('peek') && t.dealer[1].up, 'As açıkken sigorta + peek, kapalı kart açıldı');
}
{
  const t = rig(['A', '9', 'T', '7']);
  play(t, bsDecide);
  ok(t.seats[0].net === 15 && t.seats[0].hands[0].result === 'blackjack', 'BJ 3:2 = +15');
  ok(t.dealer.length === 2 && t.dealer[1].up, 'yalnız BJ kalınca krupiye çekmez ama kapalı kartı açar');
}
{
  const t = rig(['A', 'T', 'A', 'Q', 'T', '5']);
  play(t, bsDecide);
  const s = t.seats[0];
  ok(s.hands.length === 2 && s.hands.every(h => h.cards.length === 2), 'bölünen aslara tek kart');
  ok(s.hands[0].result === 'win' && s.hands[0].net === 10, 'bölünen As + 10 = 21, 1:1 öder (BJ değil)');
  ok(s.hands[1].result === 'lose' && s.net === 0, 'A,5 bölünmüş el 20’ye kaybeder; net 0');
}
{
  const t = rig(['8', 'T', '8', '7', '3', 'T', 'K']);
  play(t, bsDecide);
  const s = t.seats[0];
  ok(s.hands.length === 2 && s.hands[0].doubled && s.hands[0].net === 20, 'bölme sonrası Double, 21 → +20');
  ok(s.hands[1].net === 10 && s.net === 30 && s.bankroll === 1030, 'ikinci el +10, toplam +30');
}
{
  const t = rig(['T', 'T', 'T', '5', '6', '6', '6', 'T', 'T', 'T', 'T'], 3, [10, 10, 10]);
  play(t, () => 'H');
  ok(t.seats.every(s => s.hands[0].busted && s.net === -10), 'herkes battı, her biri −10');
  ok(t.dealer.length === 2 && t.dealer[1].up, 'herkes batınca krupiye çekmez, kapalı kartı açar');
}
{
  const t = rig(['9', 'A', '9', 'K']);
  play(t, bsDecide, () => true);
  const s = t.seats[0];
  ok(s.insuranceNet === 10 && s.net === 0 && s.bankroll === 1000, 'sigorta 2:1 öder, el kaybıyla net 0');
}
{
  const t = rig(['A', 'A', 'K', 'K']);
  play(t, bsDecide, () => true);
  ok(t.seats[0].net === 10, 'even money, krupiye BJ: +10');
}
{
  const t = rig(['A', 'A', 'K', '7']);
  play(t, bsDecide, () => true);
  ok(t.seats[0].net === 10, 'even money, krupiye BJ değil: +10');
}
{
  const t = rig(['9', 'T', '9', 'A']);
  const ev = play(t, bsDecide);
  ok(!ev.includes('insurance') && ev.includes('peek') && t.seats[0].net === -10, '10 açıkken sigorta yok; peek BJ → −10');
}
{
  const t = rig(['T', '8', '8', 'T']);
  play(t, bsDecide);
  ok(t.seats[0].net === 0 && t.seats[0].hands[0].result === 'push', '18 v 18 berabere');
}
{
  const t = rig(['T', 'A', '7', '6']);
  play(t, bsDecide);
  ok(t.dealer.length === 2 && t.seats[0].hands[0].result === 'push', 'S17: krupiye yumuşak 17’de durur');
}
{
  const t = rig(['8', '6', '8', 'T', '8', '8', '8', 'T', 'T', 'T', 'T']);
  play(t, bsDecide);
  const s = t.seats[0];
  ok(s.hands.length === 4, '4 ele kadar bölme');
  ok(BJ.handValue(s.hands[0].cards).total === 16 && s.hands[0].cards.length === 2, '4 elden sonra yeniden bölme yok');
  ok(s.net === 40 && s.bankroll === 1040, '4 el × +10');
}

// ------------------------------------------------------------------ 6. simülasyon
function simulate(n, seed) {
  const t = new BJ.Table({ seed });
  const seats = [0, 1, 2].map(i => t.addSeat({ name: 'S' + i, bankroll: 1e12 }));
  const edge = new Map(), ins = new Map();
  const st = { net: 0, net2: 0, hands: 0, bj: 0, drew: 0, bust: 0, shuffles: 0, invChecks: 0, invFails: 0, maxUsed: 0 };
  for (let k = 0; k < n; k++) {
    for (const s of seats) s.bet = 1;
    const tc0 = BJ.trueCount(t.counter.rc2, t.cardsLeft());
    const key = Math.max(-4, Math.min(7, Math.floor(tc0)));
    const posStart = t.shoe.pos;
    const full = k < 20000;
    const g = t.playRound();
    let r = g.next();
    while (!r.done) {
      const ev = r.value;
      let ans;
      if (full) { st.invChecks++; if (t.counter.rc2 + t.unseenTag2() !== 0) st.invFails++; }
      if (ev.type === 'decide') {
        const h = t.seats[ev.seat].hands[ev.hand];
        ans = BJ.basicStrategy(h.cards, t.dealer[0].rank, ev.options.D, ev.options.P);
      } else if (ev.type === 'insurance') {
        if (ev.seat === 0) { // her As durumu bir kez: görülmemiş bileşimden tam sigorta beklentisi
          let tens = 0, m = 0;
          const c = t.shoe.cards;
          for (let i = t.shoe.pos; i < c.length; i++) { m++; if (BJ.isTen(c[i].rank)) tens++; }
          for (const b of t.burned) { m++; if (BJ.isTen(b.rank)) tens++; }
          m++; if (BJ.isTen(t.dealer[1].rank)) tens++;
          const tcI = BJ.trueCount(t.counter.rc2, t.cardsLeft());
          const bin = Math.max(-3, Math.min(7, Math.floor(tcI * 2) / 2));
          const a = ins.get(bin) || [0, 0];
          a[0]++; a[1] += 3 * tens / m - 1;
          ins.set(bin, a);
        }
        ans = false;
      } else if (ev.type === 'dealer-done' && ev.drew) {
        st.drew++;
        if (ev.total > 21) st.bust++;
      }
      r = g.next(ans);
    }
    if (!full && t.counter.rc2 + t.unseenTag2() !== 0) st.invFails++;
    const s1 = seats[1];
    st.net += s1.net; st.net2 += s1.net * s1.net; st.hands++;
    if (BJ.isBlackjack(s1.hands[0])) st.bj++;
    st.maxUsed = Math.max(st.maxUsed, t.shoe.pos - posStart);
    const e = edge.get(key) || [0, 0, 0];
    e[0]++; e[1] += s1.net; e[2] += s1.net * s1.net;
    edge.set(key, e);
    if (t.clearTable()) st.shuffles++;
  }
  return { st, edge, ins };
}

const t0 = Date.now();
const { st, edge, ins } = simulate(N, 20261118);
const secs = ((Date.now() - t0) / 1000).toFixed(1);
const pct = x => (x * 100).toFixed(2) + '%';
const mean = st.net / st.hands;
const sd = Math.sqrt(st.net2 / st.hands - mean * mean);
const se = sd / Math.sqrt(st.hands);
console.log('\nSimülasyon: ' + st.hands.toLocaleString('tr-TR') + ' el (orta koltuk, sabit 1 birim, temel strateji), ' + secs + ' sn');
console.log('  Oyuncu getirisi: ' + pct(mean) + ' ± ' + pct(1.96 * se) + ' (95%)');
console.log('  Blackjack sıklığı: ' + pct(st.bj / st.hands) + ' · krupiye batma (çektiğinde): ' + pct(st.bust / st.drew));
console.log('  Karıştırma: ' + st.shuffles + ' · bir elde en çok kart: ' + st.maxUsed);
console.log('  Sayım dengesi denetimi: ' + st.invChecks.toLocaleString('tr-TR') + ' olay + her el sonu, hata ' + st.invFails);
ok(st.invFails === 0, 'sayım dengesi her olayda korunur');
ok(mean > -0.0075 && mean < -0.001, 'temel strateji getirisi makul aralıkta (−%0.75 … −%0.1)');
ok(Math.abs(st.bj / st.hands - 0.0475) < 0.002, 'blackjack sıklığı ≈ %4.75');

console.log('\n  Başlangıç TC (aşağı yuvarlı) → oyuncu getirisi');
const keys = [...edge.keys()].sort((a, b) => a - b);
for (const k of keys) {
  const [n, s, s2] = edge.get(k);
  const m = s / n, e = Math.sqrt(Math.max(0, s2 / n - m * m) / n);
  console.log('   ' + (k <= -4 ? '≤−4' : k >= 7 ? '≥+7' : (k > 0 ? '+' : '') + k).padStart(4) + '  ' + pct(m).padStart(8) +
    '  ± ' + pct(1.96 * e).padStart(6) + '   (' + (n / st.hands * 100).toFixed(1) + '% el)');
}
const lo = keys.filter(k => k <= -1).reduce((a, k) => { const e = edge.get(k); return [a[0] + e[0], a[1] + e[1]]; }, [0, 0]);
const hi = keys.filter(k => k >= 3).reduce((a, k) => { const e = edge.get(k); return [a[0] + e[0], a[1] + e[1]]; }, [0, 0]);
ok(hi[1] / hi[0] > 0 && lo[1] / lo[0] < hi[1] / hi[0], 'TC ≥ +3 iken oyuncu avantajlı, TC ≤ −1’den iyi');

console.log('\n  Krupiye As açınca TC (yarım adım) → sigortanın tam beklentisi (1 birim sigorta)');
const ib = [...ins.keys()].sort((a, b) => a - b);
let prev = null, cross = null;
for (const b of ib) {
  const [n, s] = ins.get(b);
  const m = s / n;
  if (n >= 200) console.log('   TC ' + (b >= 0 ? '+' : '') + b.toFixed(1).padStart(4) + ' … ' + pct(m).padStart(8) + '   (n=' + n + ')');
  if (n >= 200 && prev && prev.m < 0 && m >= 0 && cross === null) cross = prev.b + 0.5 * (-prev.m / (m - prev.m));
  if (n >= 200) prev = { b: b + 0.25, m };
}
console.log('  Sigorta başabaş noktası ≈ TC ' + (cross === null ? '?' : cross.toFixed(2)) + ' (motordaki eşik: ' + BJ.INSURANCE_TC + ')');

console.log('\n' + (fails ? fails + ' / ' + checks + ' denetim BAŞARISIZ' : checks + ' denetimin hepsi geçti'));
process.exit(fails ? 1 : 0);
