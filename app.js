// ============================================================
// ФИЗИКА · КВИЗ — логика приложения
// ============================================================

const TOTAL = QUESTIONS.length;
const STORE_KEY = 'physquiz_stats_v1';

// ---------- статистика (localStorage) ----------
function emptyStats() { return { pq: {}, best: null, tests: 0, seen: 0, ok: 0 }; }
function loadStats() {
  try { return Object.assign(emptyStats(), JSON.parse(localStorage.getItem(STORE_KEY)) || {}); }
  catch (e) { return emptyStats(); }
}
let stats = loadStats();
const saveStats = () => localStorage.setItem(STORE_KEY, JSON.stringify(stats));

const qstat = id => stats.pq[id] || { seen: 0, ok: 0, streak: 0 };
const isMastered = id => qstat(id).streak >= 2;
const needWorkIds = () => {
  const ids = [];
  for (let i = 0; i < TOTAL; i++) if (qstat(i).seen > 0 && !isMastered(i)) ids.push(i);
  return ids;
};

// ---------- сессия ----------
let S = null;           // текущая сессия
let screen = 'home';    // home | quiz | result | stats
let prevScreen = 'home';
const toggles = { shq: true, sho: true };

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startSession(mode, onlyIds) {
  let ids = (onlyIds || (mode === 'errors' ? needWorkIds() : [...Array(TOTAL).keys()])).slice();
  if (toggles.shq) shuffle(ids);
  const optOrder = {};
  ids.forEach(i => {
    const ord = [...QUESTIONS[i].o.keys()];
    if (toggles.sho) shuffle(ord);
    optOrder[i] = ord;
  });
  S = { mode, ids, optOrder, ans: {}, idx: 0, revealed: false, results: null };
  screen = 'quiz';
  render();
}

function goHome() { S = null; screen = 'home'; render(); }
const curQid = () => S.ids[S.idx];
const curQ = () => QUESTIONS[curQid()];
const selOf = id => S.ans[id] || [];

function isCorrect(qid) {
  const q = QUESTIONS[qid];
  const sel = selOf(qid).slice().sort((a, b) => a - b);
  return sel.length === q.c.length && sel.every((v, i) => v === q.c[i]);
}

function record(qid, correct) {
  const p = stats.pq[qid] || { seen: 0, ok: 0, streak: 0 };
  p.seen++; stats.seen++;
  if (correct) { p.ok++; p.streak++; stats.ok++; } else p.streak = 0;
  stats.pq[qid] = p;
  saveStats();
}

function toggleOpt(pos) {
  if (!S || S.revealed) return;
  const qid = curQid();
  const orig = S.optOrder[qid][pos];
  const sel = selOf(qid);
  S.ans[qid] = sel.includes(orig) ? sel.filter(x => x !== orig) : [...sel, orig];
  render();
}

function doAnswer() { // тренировка/ошибки: проверить и показать
  if (selOf(curQid()).length === 0) return;
  record(curQid(), isCorrect(curQid()));
  S.revealed = true;
  render();
}

function next() {
  if (S.idx < S.ids.length - 1) { S.idx++; S.revealed = false; render(); }
  else finish();
}

function finish() {
  let score = 0; const wrong = [];
  S.ids.forEach(qid => {
    const ok = selOf(qid).length > 0 && isCorrect(qid);
    if (ok) score++; else wrong.push(qid);
    record(qid, ok);
  });
  if (S.mode === 'test') {
    stats.tests++;
    if (!stats.best || score > stats.best.score)
      stats.best = { score, total: S.ids.length, date: new Date().toLocaleDateString('ru-RU') };
    saveStats();
  }
  S.results = { score, total: S.ids.length, wrong };
  screen = 'result';
  render();
}

function exitConfirm() {
  if (screen === 'quiz' && S.mode === 'test' && (S.idx > 0 || Object.keys(S.ans).length)) {
    if (confirm('Завершить тест сейчас? Неотвеченные вопросы засчитаются как ошибки.')) finish();
    else render();
  } else goHome();
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

// ---------- отрисовка ----------
const app = document.getElementById('app');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function topbar(title, back) {
  return `<div class="topbar">
    ${back ? '<button class="icon-btn" data-act="back">← Назад</button>' : ''}
    <h1>${title}</h1>
    <button class="icon-btn" data-act="stats">Статистика</button>
  </div>`;
}

function homeHTML() {
  const mastered = [...Array(TOTAL).keys()].filter(isMastered).length;
  const need = needWorkIds().length;
  const pct = Math.round(mastered / TOTAL * 100);
  return topbar('Физика <span>· Квиз</span>') + `
  <div class="mastery">
    <div class="row"><span>Освоено вопросов (2 верных подряд)</span><b>${mastered} / ${TOTAL}</b></div>
    <div class="pbar ${mastered === TOTAL ? 'ok' : ''}"><div style="width:${pct}%"></div></div>
  </div>
  <div class="toggles">
    <label class="toggle"><input type="checkbox" data-t="shq" ${toggles.shq ? 'checked' : ''}>Перемешивать вопросы</label>
    <label class="toggle"><input type="checkbox" data-t="sho" ${toggles.sho ? 'checked' : ''}>Перемешивать варианты</label>
  </div>
  <div class="modes">
    <button class="mode-card" data-act="start-test">
      <span class="m-title">📝 Тест — как на модуле</span>
      <span class="m-desc">Все ${TOTAL} вопросов. Без подсказок, в конце — счёт и разбор ошибок.</span>
      <span class="m-badge">${stats.best ? 'Лучший результат: ' + stats.best.score + '/' + stats.best.total + ' · ' + stats.best.date : 'Ещё не пройден'}</span>
    </button>
    <button class="mode-card" data-act="start-train">
      <span class="m-title">🎯 Тренировка</span>
      <span class="m-desc">Все вопросы с мгновенной проверкой после каждого ответа. Поднимает освоение.</span>
    </button>
    <button class="mode-card ${need === 0 ? 'disabled' : ''}" data-act="start-errors">
      <span class="m-title">🔁 Повторить ошибки</span>
      <span class="m-desc">Только вопросы, которые ещё не освоены. Отработай их до зелёного.</span>
      <span class="m-badge">${need === 0 ? 'Всё освоено 🎉' : need + ' ' + plural(need, 'вопрос', 'вопроса', 'вопросов') + ' в работе'}</span>
    </button>
  </div>
  <p class="hint-line" style="margin-top:14px">Клавиши 1–4 — выбор варианта, Enter — ответ/дальше.</p>`;
}

function quizHTML() {
  const q = curQ(), qid = curQid();
  const n = S.ids.length, i = S.idx;
  const sel = selOf(qid);
  const c = q.c.length;
  const tagClass = c === 1 ? 'c1' : c === 2 ? 'c2' : 'c3';
  const noun = c === 1 ? '1 вариант' : c === 2 ? '2 варианта' : c + ' варианта';
  const opts = S.optOrder[qid].map((orig, pos) => {
    let cls = 'opt';
    if (sel.includes(orig)) cls += ' sel';
    if (S.revealed) {
      cls += ' reveal';
      if (q.c.includes(orig)) cls += ' right';
      else if (sel.includes(orig)) cls += ' wrong';
    }
    return `<button class="${cls}" data-act="opt" data-pos="${pos}"><span class="box"></span><span>${esc(q.o[orig])}</span></button>`;
  }).join('');
  const verdict = S.revealed
    ? (isCorrect(qid)
      ? '<div class="verdict ok">✅ Верно!</div>'
      : '<div class="verdict bad">❌ Неверно<small>Правильные варианты подсвечены зелёным.</small></div>')
    : '<div class="verdict"></div>';
  const isTest = S.mode === 'test';
  const canAnswer = sel.length > 0 && !S.revealed && !isTest;
  let nav = '';
  if (S.revealed || isTest) {
    nav = `<div class="nav">
      ${i > 0 ? '<button class="btn ghost" data-act="prev">← Назад</button>' : ''}
      <button class="btn primary" data-act="next">${i === n - 1 ? 'Завершить ✓' : 'Дальше →'}</button>
    </div>`;
  } else {
    nav = `<div class="nav">
      ${i > 0 ? '<button class="btn ghost" data-act="prev">← Назад</button>' : ''}
      <button class="btn primary" data-act="answer" ${canAnswer ? '' : 'disabled'}>Ответить ✓</button>
    </div>`;
  }
  return `<div class="topbar">
      <button class="icon-btn" data-act="exit">✕ ${isTest ? 'Завершить' : 'Выход'}</button>
      <span class="count">${i + 1} / ${n}</span>
      <div class="pbar"><div style="width:${(i + 1) / n * 100}%"></div></div>
    </div>
    <div class="qcard">
      <div class="q-meta">
        <span class="tag">№${qid + 1}</span>
        <span class="tag ${tagClass}">Выбери: ${noun}</span>
        ${isTest ? '<span class="tag">режим теста</span>' : ''}
      </div>
      <div class="q-text">${esc(q.q)}</div>
    </div>
    <div class="opts">${opts}</div>
    ${verdict}
    ${nav}`;
}

function resultHTML() {
  const r = S.results;
  const pct = Math.round(r.score / r.total * 100);
  const msg = pct === 100 ? ['good', 'Идеально! 🎯 Так держать — пойдёшь на модуль уверенно.']
    : pct >= 90 ? ['good', 'Отлично! 🔥 Осталось дожать совсем немного.']
    : pct >= 75 ? ['mid', 'Хорошо, но есть пробелы — отработай ошибки 👇']
    : ['low', 'Ещё подучи. Проходи тренировку и возвращайся 💪'];
  const wrongList = r.wrong.map(qid => {
    const q = QUESTIONS[qid];
    const sel = selOf(qid);
    const yours = sel.length ? sel.map(i => q.o[i]).join(' · ') : '— (нет ответа)';
    const corr = q.c.map(i => q.o[i]).join(' · ');
    return `<div class="wrong-item">
      <div class="wq">№${qid + 1}. ${esc(q.q)}</div>
      <div class="ans">Ты: <b>${esc(yours)}</b></div>
      <div class="corr">Правильно: <b>${esc(corr)}</b></div>
    </div>`;
  }).join('');
  return topbar(S.mode === 'test' ? 'Результат теста' : 'Итог тренировки', true) + `
  <div class="result-hero">
    <div class="score">${r.score}<small> / ${r.total}</small></div>
    <div class="percent">${pct}%</div>
    <div class="msg ${msg[0]}">${msg[1]}</div>
  </div>
  <div class="nav" style="margin-bottom:6px">
    ${r.wrong.length ? '<button class="btn primary" data-act="retry-wrong">🔁 Повторить ошибки (' + r.wrong.length + ')</button>' : ''}
    <button class="btn" data-act="again">Ещё раз</button>
    <button class="btn ghost" data-act="home">Главная</button>
  </div>
  ${r.wrong.length ? '<div class="sec-title">Разбор ошибок</div>' + wrongList : ''}`;
}

function statsHTML() {
  const mastered = [...Array(TOTAL).keys()].filter(isMastered).length;
  const acc = stats.seen ? Math.round(stats.ok / stats.seen * 100) : 0;
  const boxes = `
  <div class="stat-grid">
    <div class="stat-box"><div class="sv">${stats.tests}</div><div class="sl">тестов пройдено</div></div>
    <div class="stat-box"><div class="sv">${stats.best ? stats.best.score + '/' + stats.best.total : '—'}</div><div class="sl">лучший результат${stats.best ? ' · ' + stats.best.date : ''}</div></div>
    <div class="stat-box"><div class="sv">${acc}%</div><div class="sl">точность (${stats.ok}/${stats.seen} ответов)</div></div>
    <div class="stat-box"><div class="sv">${mastered}/${TOTAL}</div><div class="sl">вопросов освоено</div></div>
  </div>`;
  const list = [...Array(TOTAL).keys()].map(i => {
    const p = qstat(i);
    const icon = p.seen === 0 ? '⚪' : isMastered(i) ? '🟢' : p.streak === 0 ? '🔴' : '🟡';
    const t = QUESTIONS[i].q.length > 90 ? QUESTIONS[i].q.slice(0, 90) + '…' : QUESTIONS[i].q;
    return `<div class="qstat"><span class="dot">${icon}</span><span class="qt">${esc(t)}</span><span class="qs">${p.seen} п., ${p.ok} в.</span></div>`;
  }).join('');
  return topbar('Статистика', true) + boxes + `
  <div class="sec-title">🟢 освоено · 🟡 почти · 🔴 есть ошибки · ⚪ не трогался</div>
  ${list}
  <div class="nav" style="margin-top:16px"><button class="btn danger" data-act="reset">Сбросить статистику</button></div>`;
}

function render() {
  app.innerHTML =
    screen === 'home' ? homeHTML() :
    screen === 'quiz' ? quizHTML() :
    screen === 'result' ? resultHTML() : statsHTML();
}

// ---------- события ----------
app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'opt') return toggleOpt(+el.dataset.pos);
  if (act === 'start-test') return startSession('test');
  if (act === 'start-train') return startSession('train');
  if (act === 'start-errors') return startSession('errors');
  if (act === 'answer') return doAnswer();
  if (act === 'next') return next();
  if (act === 'prev') { S.idx--; S.revealed = false; render(); return; }
  if (act === 'exit') return exitConfirm();
  if (act === 'retry-wrong') return startSession('errors', S.results.wrong);
  if (act === 'again') return startSession(S.mode, S.mode === 'errors' ? S.ids : undefined);
  if (act === 'home') return goHome();
  if (act === 'back') return screen = (prevScreen === 'quiz' && S) ? 'quiz' : (prevScreen === 'result' && S && S.results) ? 'result' : 'home', render();
  if (act === 'stats') { prevScreen = screen; screen = 'stats'; render(); return; }
  if (act === 'reset' && confirm('Сбросить всю статистику?')) { stats = emptyStats(); saveStats(); render(); }
});

app.addEventListener('change', e => {
  if (e.target.dataset.t) toggles[e.target.dataset.t] = e.target.checked;
});

document.addEventListener('keydown', e => {
  if (screen !== 'quiz' || !S) return;
  if (e.key >= '1' && e.key <= '4') toggleOpt(+e.key - 1);
  else if (e.key === 'Enter') {
    if (S.revealed || S.mode === 'test') next();
    else if (selOf(curQid()).length) doAnswer();
  }
});

render();
