(function () {
  'use strict';
  var API = (window.SPL_CONFIG && window.SPL_CONFIG.apiUrl) || '';
  var app = document.getElementById('app');
  var tip = document.getElementById('tip');
  var COUNT_SECONDS = 30;
  var ROUNDS = {
    1: { name: 'Calm', color: '#111111', intro: 'Alone, no stakes. Nobody watches your screen. Breathe slowly before you start.' },
    2: { name: 'Watched', color: '#111111', intro: 'Your partner watches. When you count, hand the screen to your partner: they see the right answers and check each one. Your first name and counting score appear on the class screen.' },
    3: { name: 'Memory load', color: '#111111', intro: 'You get a 6-digit number to keep in mind for the whole round. Your partner checks your counting, as in Round 2. Your first name and scores appear on the class screen.' }
  };

  /* ---------- helpers ---------- */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function store(k, v) {
    try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; }
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function hash(s) { var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
  function rng(seed) { var s = seed || 1; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  function startNumber(name, r) { var x = rng(hash(name.toLowerCase() + '|start|' + r)); var n; do { n = 300 + Math.floor(x() * 690); } while (n % 10 === 0); return n; }
  function memoryNumber(name) { var x = rng(hash(name.toLowerCase() + '|mem')); var s = String(1 + Math.floor(x() * 9)); while (s.length < 6) s += Math.floor(x() * 10); return s; }
  function feedbackGroup(name) { return hash(name.toLowerCase() + '|fb') % 2 === 0 ? 'feedback' : 'none'; }
  function sequence(n) { var a = []; for (var v = n; v >= 0 && a.length < 60; v -= 7) a.push(v); return a; }
  function qs(name) { var m = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search); return m ? decodeURIComponent(m[1]) : null; }

  var params = { session: qs('session'), results: /[?&]results\b/.test(location.search) };
  var S = store('spl') || {};
  var session = params.session || today();
  if (S.session !== session) { S = { name: S.name || '', session: session, rounds: {} }; }
  function save() { store('spl', S); }

  /* ---------- timers ---------- */
  var active = [];
  function stopAll() { active.forEach(function (f) { f(); }); active = []; }
  function every(fn) { var raf, alive = true; function loop(t) { if (!alive) return; fn(t); raf = requestAnimationFrame(loop); } raf = requestAnimationFrame(loop); var stop = function () { alive = false; cancelAnimationFrame(raf); }; active.push(stop); return stop; }

  /* ---------- views ---------- */
  function startView() {
    stopAll(); app.innerHTML = '';
    var input = h('input', { type: 'text', maxlength: '40', placeholder: 'Your first name', value: S.name || '', 'aria-label': 'Your name', autocomplete: 'given-name' });
    var go = function () { var v = input.value.trim().replace(/\s+/g, ' '); if (!v) { input.focus(); return; } if (v !== S.name) { S.name = v; S.rounds = {}; } save(); labView('r1'); };
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    app.appendChild(h('div', { class: 'wrap' }, [h('div', { class: 'start card' }, [
      h('h1', { text: 'Sport Psychology Lab' }),
      h('p', { class: 'sub', text: 'Arousal and performance: the pressure ladder' }),
      h('p', { text: 'Type your first name to get your own lab. Use the same name in every round. In Rounds 2 and 3 your name and score appear on the class screen, so you can use a nickname if you prefer.' }),
      input,
      h('button', { class: 'btn', text: 'Start my lab', onclick: go }),
      session !== today() ? h('p', { class: 'hint', text: 'Session: ' + session }) : null
    ])]));
    setTimeout(function () { input.focus(); }, 50);
  }

  var TABS = [['r1', 'Round 1'], ['r2', 'Round 2'], ['r3', 'Round 3'], ['breath', 'Breathing'], ['mine', 'My results']];
  function labView(tab) {
    stopAll(); app.innerHTML = '';
    var nav = h('nav', { role: 'tablist', 'aria-label': 'Lab sections' }, TABS.map(function (t) {
      var r = t[0][0] === 'r' ? t[0][1] : null;
      var done = r && S.rounds[r] && S.rounds[r].saved;
      return h('button', { role: 'tab', 'aria-selected': String(t[0] === tab), onclick: function () { labView(t[0]); } }, [t[1], done ? h('span', { class: 'done', text: ' (done)' }) : null]);
    }));
    var body = h('div');
    app.appendChild(h('div', { class: 'wrap' }, [
      h('header', { class: 'top' }, [h('h1', { text: 'Sport Psychology Lab' }), h('div', { class: 'who' }, ['Hi ' + S.name, h('button', { text: 'change name', onclick: startView })])]),
      nav, body]));
    if (tab === 'breath') breathView(body);
    else if (tab === 'mine') mineView(body);
    else roundView(body, +tab[1]);
    window.scrollTo(0, 0);
  }

  function ring(color) {
    var arc = h('circle'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<circle cx="100" cy="100" r="88" fill="none" stroke="#fff" stroke-width="14"/><circle cx="100" cy="100" r="88" fill="none" stroke="' + color + '" stroke-width="14" stroke-linecap="round" stroke-dasharray="553" stroke-dashoffset="0"/>';
    arc = svg.lastChild;
    var b = h('b', { text: '' }), sp = h('span', { text: '' });
    var el = h('div', { class: 'ring' }, [svg, h('div', { class: 'num', 'aria-live': 'polite' }, [b, sp])]);
    return { el: el, set: function (n, label, frac, col) { b.textContent = n; sp.textContent = label; sp.style.color = col || ''; arc.setAttribute('stroke', col || color); arc.setAttribute('stroke-dashoffset', String(553 * frac)); } };
  }

  function pulseTimer() {
    var PH = [{ n: 'Count', s: 15, c: '#111111' }, { n: 'Write it down', s: 10, c: '#8C8C8C' }];
    var r = ring('#111111'); r.set(15, 'Ready', 0);
    var stop = null;
    var start = h('button', { class: 'btn', text: 'Start', onclick: function () {
      if (stop) stop();
      var i = 0, t0 = performance.now();
      stop = every(function (now) {
        var p = PH[i], el = (now - t0) / 1000;
        if (el >= p.s) { i = (i + 1) % PH.length; t0 = now; p = PH[i]; el = 0; }
        r.set(Math.ceil(p.s - el), p.n, el / p.s, p.c);
      });
    } });
    var stopB = h('button', { class: 'btn alt', text: 'Stop', onclick: function () { if (stop) stop(); stop = null; r.set(15, 'Ready', 0); } });
    return h('div', { class: 'center' }, [r.el, h('div', { class: 'row' }, [start, stopB]),
      h('p', { class: 'hint', text: 'Two fingers on your wrist, below the thumb. Count the beats during Count, then type the number. It repeats until you press Stop.' })]);
  }

  function pulseInput(d, key, onChange) {
    var p = h('input', { class: 'field', type: 'number', inputmode: 'numeric', min: '5', max: '60', 'aria-label': 'Pulse, 15-second count', value: d[key] || '' });
    p.addEventListener('input', function () { onChange(+p.value); });
    return h('div', { class: 'row', style: 'justify-content:center' }, [p, h('span', { class: 'hint', text: 'beats in 15 seconds' })]);
  }

  function breathView(body) {
    var LEN = 60, stop = null;
    var circ = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    circ.setAttribute('viewBox', '0 0 200 200'); circ.setAttribute('aria-hidden', 'true');
    circ.innerHTML = '<circle cx="100" cy="100" r="92" fill="none" stroke="#fff" stroke-width="4"/><circle cx="100" cy="100" r="50" fill="#DADADA"/>';
    var dot = circ.lastChild, word = h('b', { text: 'Ready', style: 'font-size:min(14vw,60px);color:#111' }), sec = h('span', { text: 'In 4 seconds, out 6 seconds', style: 'color:#111' });
    var ringEl = h('div', { class: 'ring' }, [circ, h('div', { class: 'num', 'aria-live': 'polite' }, [word, sec])]);
    circ.style.transform = 'none';
    var go = h('button', { class: 'btn', text: 'Start', onclick: function () {
      if (stop) stop(); var t0 = performance.now();
      stop = every(function (now) {
        var el = (now - t0) / 1000;
        if (el >= LEN) { stop(); stop = null; word.textContent = 'Done'; sec.textContent = 'Count your pulse again'; dot.setAttribute('r', 50); return; }
        var ph = el % 10, inh = ph < 4, f = inh ? ph / 4 : 1 - (ph - 4) / 6; f = f * f * (3 - 2 * f);
        dot.setAttribute('r', String(50 + f * 38));
        word.textContent = inh ? 'In' : 'Out';
        var rem = Math.ceil(LEN - el);
        sec.textContent = Math.ceil(inh ? 4 - ph : 10 - ph) + ' s  |  ' + rem + ' s left';
      });
    } });
    var st = h('button', { class: 'btn alt', text: 'Stop', onclick: function () { if (stop) stop(); stop = null; word.textContent = 'Ready'; sec.textContent = 'In 4 seconds, out 6 seconds'; dot.setAttribute('r', 50); } });
    body.appendChild(h('div', { class: 'card center' }, [h('h2', { text: 'Breathing: 1 minute' }), ringEl, h('div', { class: 'row' }, [go, st]),
      h('p', { class: 'hint', text: 'Breathe out longer than you breathe in. When it ends, count your pulse again and compare it with Round 3.' })]));
  }

  /* ---------- rounds ---------- */
  function R(n) { if (!S.rounds[n]) S.rounds[n] = {}; return S.rounds[n]; }

  function roundView(body, n) {
    var info = ROUNDS[n], d = R(n);
    var start = startNumber(S.name, n);
    d.start_number = start;
    body.appendChild(h('div', { class: 'card dark' }, [h('h2', { text: 'Round ' + n + ': ' + info.name }), h('p', { text: info.intro, style: 'margin:0' })]));
    var steps = [['pre', 'Pulse before you start', preStep]];
    if (n === 3) steps.push(['memorize', 'Memorize your number', memorizeStep]);
    steps.push(['reaction', 'Reaction test: three trials', reactionStep]);
    steps.push(['counting', 'Count backward by 7', countingStep]);
    if (n === 3) steps.push(['recall', 'Type your number', recallStep]);
    steps.push(['state', 'Pulse and arousal after the tasks', stateStep]);
    steps.push(['save', 'Save', saveStep]);
    var firstOpen = steps.findIndex(function (s) { return !d['done_' + s[0]]; });
    steps.forEach(function (s, i) {
      var state = d['done_' + s[0]] ? 'done' : (i === firstOpen ? 'active' : 'locked');
      var box = h('div', { class: 'step ' + state }, [h('div', { class: 'tag', text: 'Step ' + (i + 1) + (state === 'done' ? ', done' : '') }), h('h3', { text: s[1] })]);
      body.appendChild(box);
      if (state !== 'locked') s[2](box, n, d, state === 'done', function () { d['done_' + s[0]] = true; save(); labView('r' + n); });
    });
    if (n === 3 && d.done_memorize && !d.done_recall) body.insertBefore(h('p', { class: 'mem', text: 'Keep your number in mind until you type it.' }), body.children[1]);
  }

  function preStep(box, n, d, done, next) {
    if (done) { box.appendChild(h('p', { text: 'Pulse ' + d.pulse_pre15 + ' in 15 seconds (' + d.pulse_pre15 * 4 + ' bpm).' })); return; }
    var val = d.pulse_pre15;
    var go = h('button', { class: 'btn', text: 'Continue', disabled: true, onclick: function () { d.pulse_pre15 = val; next(); } });
    box.appendChild(h('p', { text: 'Sit still. Press Start, count your pulse for 15 seconds, and type the count.' }));
    box.appendChild(pulseTimer());
    box.appendChild(pulseInput(d, 'pulse_pre15', function (v) { val = v; go.disabled = !(v >= 5 && v <= 60); }));
    box.appendChild(h('div', { class: 'center', style: 'margin-top:12px' }, [go]));
  }

  function memorizeStep(box, n, d, done, next) {
    if (done) { box.appendChild(h('p', { class: 'hint', text: 'Shown. Keep it in mind.' })); return; }
    var area = h('div', { class: 'center' });
    var btn = h('button', { class: 'btn', text: 'Show my number for 5 seconds', onclick: function () {
      var num = memoryNumber(S.name), big = h('div', { class: 'digits', text: num }), left = h('p', { class: 'hint', text: '5' });
      area.innerHTML = ''; area.appendChild(big); area.appendChild(left);
      var t0 = performance.now(), stop = every(function (now) {
        var el = (now - t0) / 1000; left.textContent = Math.ceil(5 - el) + ' s';
        if (el >= 5) { stop(); next(); }
      });
    } });
    area.appendChild(h('p', { text: 'You will see a 6-digit number once. Keep it in mind during the reaction test and the counting. You type it at the end.' }));
    area.appendChild(btn);
    box.appendChild(area);
  }

  function reactionStep(box, n, d, done, next) {
    if (done) { box.appendChild(h('p', { text: 'Average: ' + d.reaction_ms + ' ms (' + (d.trials || []).join(', ') + ')' })); return; }
    var trials = [], state = 'idle', t0 = 0, timer = null;
    var pad = h('button', { class: 'react idle', type: 'button' });
    var info = h('p', { class: 'hint', text: 'Tap the box to begin. Red means wait. When it turns green, tap as fast as you can.' });
    function show(cls, txt) { pad.className = 'react ' + cls; pad.textContent = txt; }
    show('idle', 'Tap to start trial 1');
    function arm() { state = 'wait'; show('wait', 'Wait for green...'); timer = setTimeout(function () { state = 'go'; t0 = performance.now(); show('go', 'TAP!'); }, 1200 + Math.random() * 2600); }
    pad.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (state === 'idle' || state === 'early' || state === 'between') arm();
      else if (state === 'wait') { clearTimeout(timer); state = 'early'; show('early', 'Too soon. Tap to try again'); }
      else if (state === 'go') {
        var ms = Math.round(performance.now() - t0); trials.push(ms);
        if (trials.length >= 3) {
          state = 'end'; var avg = Math.round(trials.reduce(function (a, b) { return a + b; }, 0) / 3);
          d.reaction_ms = avg; d.trials = trials; show('idle', 'Average: ' + avg + ' ms');
          if (n === 2 && feedbackGroup(S.name) === 'feedback') {
            setTimeout(function () {
              box.appendChild(h('div', { class: 'card dark center', style: 'margin-top:12px' }, [
                h('p', { text: 'Your average was ' + avg + ' ms.', style: 'margin:0;font-size:20px' }),
                h('p', { text: 'That is slower than most of the class so far.', style: 'margin:0;font-size:24px;font-weight:700' }),
                h('button', { class: 'btn ghost', text: 'Continue', onclick: next })]));
            }, 600);
          } else setTimeout(next, 1200);
        } else { state = 'between'; show('idle', ms + ' ms. Tap for trial ' + (trials.length + 1)); }
      }
    });
    active.push(function () { clearTimeout(timer); });
    box.appendChild(info); box.appendChild(pad);
  }

  function countingStep(box, n, d, done, next) {
    var seq = sequence(d.start_number);
    if (done) { box.appendChild(h('p', { text: 'From ' + d.start_number + ': ' + d.counting + ' correct steps.' })); return; }
    var area = h('div', { class: 'center' });
    box.appendChild(area);
    var partner = n > 1;
    function intro() {
      area.innerHTML = '';
      area.appendChild(h('p', { text: partner
        ? 'Hand the screen to your partner. Partner: press Start. Each time the answer is right, tap Correct. If it is wrong, wait until it is corrected.'
        : 'Count backward by 7, out loud, for 30 seconds. Afterwards you mark how far you got.' }));
      area.appendChild(h('div', { class: 'big', text: String(d.start_number) }));
      area.appendChild(h('p', { class: 'hint', text: 'Start number' }));
      area.appendChild(h('button', { class: 'btn', text: 'Start 30 seconds', onclick: run }));
    }
    function run() {
      area.innerHTML = '';
      var clock = h('div', { class: 'big', text: String(COUNT_SECONDS) });
      var count = 0;
      if (!partner) {
        area.appendChild(h('p', { text: 'Count backward by 7 from' }));
        area.appendChild(h('div', { class: 'big', text: String(d.start_number), style: 'color:#111' }));
        area.appendChild(h('p', { class: 'hint', text: 'Seconds left' }));
        area.appendChild(clock);
      } else {
        var exp = h('div', { class: 'big', style: 'color:#111' }), cnt = h('p', { class: 'status' });
        var chips = h('div', { class: 'chips' });
        var paint = function () {
          exp.textContent = String(seq[count + 1] !== undefined ? seq[count + 1] : '-');
          cnt.textContent = 'Correct so far: ' + count;
          chips.innerHTML = '';
          seq.slice(0, Math.min(seq.length, count + 8)).forEach(function (v, i) { chips.appendChild(h('button', { type: 'button', class: i <= count ? 'ok' : (i === count + 1 ? 'next' : ''), text: String(v), tabindex: '-1' })); });
        };
        area.appendChild(h('div', { class: 'row', style: 'justify-content:center' }, [h('span', { class: 'hint', text: 'Seconds left' }), clock]));
        area.appendChild(h('p', { text: 'Next right answer' }));
        area.appendChild(exp);
        area.appendChild(h('div', { class: 'row', style: 'justify-content:center' }, [
          h('button', { class: 'btn teal', text: 'Correct', style: 'font-size:24px;padding:14px 40px', onclick: function () { if (count < seq.length - 1) { count++; paint(); } } }),
          h('button', { class: 'btn ghost', text: 'Undo', onclick: function () { if (count > 0) { count--; paint(); } } })]));
        area.appendChild(cnt); area.appendChild(chips);
        paint();
      }
      var t0 = performance.now(), stop = every(function (now) {
        var left = COUNT_SECONDS - (now - t0) / 1000;
        clock.textContent = String(Math.max(0, Math.ceil(left)));
        if (left <= 0) { stop(); partner ? finishPartner(count) : mark(); }
      });
    }
    function finishPartner(count) {
      d.counting = count;
      area.innerHTML = '';
      area.appendChild(h('p', { class: 'status ok', text: 'Time. ' + count + ' correct steps.' }));
      area.appendChild(h('p', { text: 'Hand the screen back.' }));
      area.appendChild(h('button', { class: 'btn', text: 'Continue', onclick: next }));
    }
    function mark() {
      area.innerHTML = '';
      area.appendChild(h('p', { text: 'Time. These are the right answers. Tap the last number you reached correctly.' }));
      var chips = h('div', { class: 'chips' });
      seq.slice(1, 40).forEach(function (v, i) { chips.appendChild(h('button', { type: 'button', text: String(v), onclick: function () { choose(i + 1, v); } })); });
      area.appendChild(chips);
      area.appendChild(h('button', { class: 'btn ghost', text: 'I did not get any right', onclick: function () { choose(0, null); } }));
    }
    function choose(k, v) {
      d.counting = k;
      area.innerHTML = '';
      area.appendChild(h('p', { class: 'status ok', text: k ? 'You reached ' + v + ': ' + k + ' correct steps.' : '0 correct steps.' }));
      area.appendChild(h('div', { class: 'row', style: 'justify-content:center' }, [h('button', { class: 'btn', text: 'Continue', onclick: next }), h('button', { class: 'btn ghost', text: 'Change', onclick: mark })]));
    }
    intro();
  }

  function recallStep(box, n, d, done, next) {
    if (done) { box.appendChild(h('p', { text: d.recall_digits + ' of 6 digits right (your number was ' + memoryNumber(S.name) + ').' })); return; }
    var inp = h('input', { class: 'field', style: 'width:200px;letter-spacing:.2em', inputmode: 'numeric', maxlength: '6', 'aria-label': 'Your 6-digit number' });
    var go = h('button', { class: 'btn', text: 'Check', onclick: function () {
      var v = inp.value.replace(/\D/g, ''), m = memoryNumber(S.name), k = 0;
      for (var i = 0; i < 6; i++) if (v[i] === m[i]) k++;
      d.recall_digits = k; next();
    } });
    box.appendChild(h('p', { text: 'Type the number you memorized. Each digit in the right place counts.' }));
    box.appendChild(h('div', { class: 'row' }, [inp, go]));
    setTimeout(function () { inp.focus(); }, 50);
  }

  function stateStep(box, n, d, done, next) {
    if (done) { box.appendChild(h('p', { text: 'Pulse ' + d.pulse15 + ' in 15 seconds (' + d.pulse15 * 4 + ' bpm). Arousal ' + d.arousal + ' of 10.' })); return; }
    var val = d.pulse15, pick = d.arousal;
    var scale = h('div', { class: 'scale', style: 'justify-content:center' });
    for (var i = 0; i <= 10; i++) (function (v) { scale.appendChild(h('button', { type: 'button', text: String(v), 'aria-pressed': String(pick === v), onclick: function () { pick = v; Array.prototype.forEach.call(scale.children, function (b, j) { b.setAttribute('aria-pressed', String(j === v)); }); check(); } })); })(i);
    var go = h('button', { class: 'btn', text: 'Continue', disabled: true, onclick: function () { d.pulse15 = val; d.arousal = pick; next(); } });
    function check() { go.disabled = !(val >= 5 && val <= 60 && pick !== undefined && pick !== null); }
    box.appendChild(h('p', { text: 'Right away: count your pulse for 15 seconds and type the count.' }));
    box.appendChild(pulseTimer());
    box.appendChild(pulseInput(d, 'pulse15', function (v) { val = v; check(); }));
    box.appendChild(h('p', { text: 'How activated do you feel right now? 0 is very calm, 10 is extremely activated.', style: 'text-align:center' }));
    box.appendChild(scale); box.appendChild(h('div', { class: 'center', style: 'margin-top:12px' }, [go]));
    check();
  }

  function saveStep(box, n, d, done, next) {
    var st = h('p', { class: 'status' });
    var summary = 'Pulse before ' + d.pulse_pre15 + ', reaction ' + d.reaction_ms + ' ms, counting ' + d.counting + ', pulse ' + d.pulse15 + ', arousal ' + d.arousal + (n === 3 ? ', memory ' + d.recall_digits + '/6' : '');
    var send = function () {
      if (!API) { st.className = 'status err'; st.textContent = 'Saving is not set up. Tell your teacher: ' + summary; return; }
      st.className = 'status'; st.textContent = 'Saving...'; btn.disabled = true;
      fetch(API, { method: 'POST', body: JSON.stringify({ session: session, name: S.name, round: n, pulse15: d.pulse15, arousal: d.arousal, reaction_ms: d.reaction_ms, counting: d.counting, recall_digits: n === 3 ? d.recall_digits : '', start_number: d.start_number, pulse_pre15: d.pulse_pre15, feedback_group: feedbackGroup(S.name) }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j.ok) throw new Error(j.error || 'error');
          d.saved = true; save(); st.className = 'status ok'; st.textContent = 'Saved.';
          box.appendChild(h('button', { class: 'btn alt', text: n < 3 ? 'Go to Round ' + (n + 1) : 'See my results', onclick: function () { labView(n < 3 ? 'r' + (n + 1) : 'mine'); } }));
        })
        .catch(function () { btn.disabled = false; st.className = 'status err'; st.textContent = 'Could not save. Check your connection and try again.'; });
    };
    var btn = h('button', { class: 'btn', text: d.saved ? 'Saved. Send again' : 'Save my round', onclick: send });
    box.appendChild(h('p', { text: summary }));
    box.appendChild(h('div', { class: 'row' }, [btn, h('button', { class: 'btn ghost', text: 'Redo this round', onclick: function () { S.rounds[n] = {}; save(); labView('r' + n); } })]));
    box.appendChild(st);
    if (d.saved) { st.className = 'status ok'; st.textContent = 'Saved.'; }
  }

  function mineView(body) {
    var rows = [['Pulse before (15 s)', 'pulse_pre15'], ['Pulse after (15 s)', 'pulse15'], ['Beats per minute after', 'bpm'], ['Arousal (0 to 10)', 'arousal'], ['Reaction (ms, lower is better)', 'reaction_ms'], ['Counting (correct steps)', 'counting'], ['Memory (digits of 6)', 'recall_digits']];
    var t = h('table'), head = h('tr', null, [h('th', { text: '' })]);
    [1, 2, 3].forEach(function (n) { head.appendChild(h('th', { text: 'Round ' + n + ': ' + ROUNDS[n].name })); });
    t.appendChild(h('thead', null, [head]));
    var tb = h('tbody');
    rows.forEach(function (r) {
      var tr = h('tr', null, [h('td', { text: r[0] })]);
      [1, 2, 3].forEach(function (n) {
        var d = S.rounds[n] || {}, v = r[1] === 'bpm' ? (d.pulse15 ? d.pulse15 * 4 : '') : d[r[1]];
        if (r[1] === 'recall_digits' && n < 3) v = '';
        tr.appendChild(h('td', { text: v === undefined || v === null ? '' : String(v) }));
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    body.appendChild(h('div', { class: 'card' }, [h('h2', { text: 'My results' }), t,
      h('p', { class: 'hint', text: 'Which round was best for the reaction test, and which for counting? Was it the same round?' })]));
    if (S.rounds[3] && S.rounds[3].saved) {
      var fb = feedbackGroup(S.name) === 'feedback';
      body.appendChild(h('div', { class: 'card dark' }, [h('h2', { text: 'About the feedback in Round 2' }),
        h('p', { text: 'Half of the class was told after the reaction test in Round 2 that they were slower than most of the class. It was not true: it was assigned at random and had nothing to do with your result.' }),
        h('p', { text: fb ? 'You were in the group that got this feedback.' : 'You were in the group that got no feedback.', style: 'font-weight:700;margin-bottom:0' })]));
    }
  }

  /* ---------- class results ---------- */
  var ROUND_NAMES = ['Calm', 'Watched', 'Memory load'];
  var COL = { simple: '#111111', complex: '#7A7A7A', mean: '#111111', pre: '#BDBDBD', grey: '#DDDDDD' };
  function showTip(e, html) { tip.innerHTML = html; tip.style.display = 'block'; var x = e.clientX + 14; if (x + 270 > innerWidth) x = e.clientX - 274; tip.style.left = x + 'px'; tip.style.top = (e.clientY + 14) + 'px'; }
  function hideTip() { tip.style.display = 'none'; }
  function yS(lo, hi, top, bot) { return function (v) { return bot - (v - lo) / (hi - lo) * (bot - top); }; }
  function axisY(lo, hi, top, bot, left, right, step, fmt) { var y = yS(lo, hi, top, bot), s = '<g class="axis">'; for (var v = lo; v <= hi + 1e-9; v += step) s += '<line x1="' + left + '" x2="' + right + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#E6E6E6"/><text x="' + (left - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + (fmt ? fmt(v) : v) + '</text>'; return s + '</g>'; }
  function mean(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }
  function isNum(v) { return v !== '' && v !== null && v !== undefined && isFinite(+v); }

  function lineChart(el, series, means, lo, color, tipFn) {
    var W = 520, H = 300, L = 44, Rr = 104, T = 16, B = 252, xs = function (i) { return L + 30 + i * ((W - L - Rr - 60) / 2); }, y = yS(lo, 100, T, B);
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + axisY(lo, 100, T, B, L, W - Rr, 10);
    ROUND_NAMES.forEach(function (r, i) { s += '<text x="' + xs(i) + '" y="' + (B + 24) + '" text-anchor="middle" style="font-size:15px;font-weight:700;fill:#111">' + r + '</text>'; });
    series.forEach(function (d) { s += '<polyline fill="none" stroke="' + COL.grey + '" stroke-width="1.5" points="' + d.idx.map(function (v, i) { return xs(i) + ',' + y(v); }).join(' ') + '"/>'; });
    s += '<polyline fill="none" stroke="' + color + '" stroke-width="3.5" stroke-linejoin="round" points="' + means.map(function (v, i) { return xs(i) + ',' + y(v); }).join(' ') + '"/>';
    means.forEach(function (v, i) { s += '<circle cx="' + xs(i) + '" cy="' + y(v) + '" r="6" fill="' + color + '" stroke="#fff" stroke-width="2"/>'; });
    var ly = Math.min(B - 40, Math.max(T + 10, y(means[2]) + 5));
    s += '<text class="lbl" x="' + (xs(2) + 14) + '" y="' + ly + '" fill="' + color + '">Class mean</text><text x="' + (xs(2) + 14) + '" y="' + (ly + 20) + '" style="font-size:13px;fill:#666">Grey lines:</text><text x="' + (xs(2) + 14) + '" y="' + (ly + 36) + '" style="font-size:13px;fill:#666">one per student</text>';
    ROUND_NAMES.forEach(function (r, i) { s += '<rect x="' + (xs(i) - 50) + '" y="' + T + '" width="100" height="' + (B - T) + '" fill="transparent" data-h="' + i + '"/>'; });
    el.innerHTML = s + '</svg>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-h]'), function (r) { r.onmousemove = function (e) { showTip(e, tipFn(+r.getAttribute('data-h'))); }; r.onmouseleave = hideTip; });
  }
  function barChart(el, vals, ns, hi, step, color, fmt) {
    var W = 520, H = 280, L = 44, Rr = 20, T = 24, B = 232, y = yS(0, hi, T, B), bw = 90;
    if (vals.some(function (v) { return v === null; })) { el.innerHTML = '<p class="hint">Waiting for data from all three rounds.</p>'; return; }
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + axisY(0, hi, T, B, L, W - Rr, step, fmt);
    vals.forEach(function (v, i) { var x = L + 40 + i * ((W - L - Rr - 80 - bw) / 2), yy = y(v);
      s += '<rect x="' + x + '" y="' + yy + '" width="' + bw + '" height="' + (B - yy) + '" rx="4" fill="' + color + '" data-b="' + i + '"/><text x="' + (x + bw / 2) + '" y="' + (yy - 7) + '" text-anchor="middle" class="lbl" fill="#111">' + fmt(v) + '</text><text x="' + (x + bw / 2) + '" y="' + (B + 24) + '" text-anchor="middle" style="font-size:15px;font-weight:700;fill:#111">' + ROUND_NAMES[i] + '</text>'; });
    el.innerHTML = s + '</svg>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-b]'), function (r) { var i = +r.getAttribute('data-b'); r.onmousemove = function (e) { showTip(e, ROUND_NAMES[i] + ': ' + fmt(vals[i]) + '<br>n = ' + ns[i]); }; r.onmouseleave = hideTip; });
  }
  function groupBars(el, cats, series, hi, step, fmt) {
    var W = 520, H = 290, L = 44, Rr = 20, T = 24, B = 236, y = yS(0, hi, T, B), bw = 46, gap = 6, k = series.length;
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + axisY(0, hi, T, B, L, W - Rr, step, fmt);
    var slot = (W - L - Rr) / cats.length;
    cats.forEach(function (c, ci) {
      var gx = L + slot * ci + slot / 2 - (k * bw + (k - 1) * gap) / 2;
      series.forEach(function (sr, si) {
        var v = sr.vals[ci]; if (v === null || v === undefined) return;
        var x = gx + si * (bw + gap), yy = y(v);
        s += '<rect x="' + x + '" y="' + yy + '" width="' + bw + '" height="' + (B - yy) + '" rx="4" fill="' + sr.color + '" data-q="' + si + '-' + ci + '"/><text x="' + (x + bw / 2) + '" y="' + (yy - 7) + '" text-anchor="middle" class="lbl" fill="#111">' + fmt(v) + '</text>';
      });
      s += '<text x="' + (L + slot * ci + slot / 2) + '" y="' + (B + 24) + '" text-anchor="middle" style="font-size:15px;font-weight:700;fill:#111">' + c + '</text>';
    });
    el.innerHTML = s + '</svg>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-q]'), function (r) { var p = r.getAttribute('data-q').split('-'), sr = series[+p[0]]; r.onmousemove = function (e) { showTip(e, sr.name + ', ' + cats[+p[1]] + ': ' + fmt(sr.vals[+p[1]]) + '<br>n = ' + sr.ns[+p[1]]); }; r.onmouseleave = hideTip; });
  }
  function legend(items) { return h('div', { class: 'legend' }, items.map(function (it) { return h('span', null, [h('i', { style: 'background:' + it[1] + ';height:12px;width:12px;border-radius:3px' }), it[0]]); })); }

  function bestBars(el, a, b) {
    var W = 900, H = 300, L = 44, Rr = 20, T = 24, B = 250, mx = Math.max(4, Math.max.apply(null, a.best.concat(b.best))), hi = Math.ceil(mx / 2) * 2, y = yS(0, hi, T, B), bw = 70;
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + axisY(0, hi, T, B, L, W - Rr, hi > 12 ? 4 : 2);
    for (var r = 0; r < 3; r++) { var gx = L + 60 + r * ((W - L - Rr - 120) / 3);
      [[a, COL.simple, 0], [b, COL.complex, 1]].forEach(function (p) { var n = p[0].best[r], x = gx + p[2] * (bw + 6), yy = y(n);
        s += '<rect x="' + x + '" y="' + yy + '" width="' + bw + '" height="' + (B - yy) + '" rx="4" fill="' + p[1] + '" data-g="' + p[2] + '-' + r + '"/><text x="' + (x + bw / 2) + '" y="' + (yy - 7) + '" text-anchor="middle" class="lbl" fill="#111">' + n + '</text>'; });
      s += '<text x="' + (gx + bw + 3) + '" y="' + (B + 26) + '" text-anchor="middle" style="font-size:16px;font-weight:700;fill:#111">' + ROUND_NAMES[r] + '</text>'; }
    el.innerHTML = s + '</svg>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-g]'), function (rc) { var p = rc.getAttribute('data-g').split('-'), Sx = p[0] === '0' ? a : b; rc.onmousemove = function (e) { showTip(e, (p[0] === '0' ? 'Reaction test' : 'Counting') + ', best in ' + ROUND_NAMES[+p[1]] + ': ' + Sx.best[+p[1]] + ' of ' + Sx.n); }; rc.onmouseleave = hideTip; });
  }

  function resultsView() {
    stopAll(); app.innerHTML = '';
    var tab = store('spl_results_tab') || 'board';
    var sessIn = h('input', { class: 'field', style: 'width:170px', value: session, 'aria-label': 'Session' });
    var upd = h('span', { class: 'hint' });
    var content = h('div');
    var nav = h('nav', { role: 'tablist', 'aria-label': 'Results views' });
    var sub = h('p', { class: 'sub' });
    app.appendChild(h('div', { class: 'wrap' }, [
      h('header', { class: 'top' }, [h('div', null, [h('h1', { text: 'Sport Psychology Lab: results' }), sub]),
        h('div', { class: 'row' }, [h('span', { class: 'hint', text: 'Session' }), sessIn, h('button', { class: 'btn ghost', text: 'Load', onclick: function () { session = sessIn.value.trim() || today(); start(); } })])]),
      nav, upd, content]));
    if (!API) { content.appendChild(h('div', { class: 'banner', text: 'Saving is not set up yet: add the Apps Script URL to config.js.' })); return; }
    var iv = null;
    function paintNav() {
      nav.innerHTML = '';
      [['board', 'Live leaderboard'], ['class', 'Class results']].forEach(function (t) {
        nav.appendChild(h('button', { role: 'tab', 'aria-selected': String(t[0] === tab), text: t[1], onclick: function () { tab = t[0]; store('spl_results_tab', tab); start(); } }));
      });
      sub.textContent = tab === 'board' ? 'Rounds 2 and 3. Updates every 5 seconds.' : 'All rounds. Updates every 10 seconds. Names are not shown.';
    }
    function load() {
      var url = API + '?session=' + encodeURIComponent(session) + (tab === 'board' ? '&board=1' : '');
      fetch(url).then(function (r) { return r.json(); }).then(function (j) {
        if (tab === 'board') renderBoard(content, j.rows || []); else render(content, j.rows || []);
        upd.textContent = 'Last updated ' + new Date().toLocaleTimeString();
      }).catch(function () { upd.textContent = 'Could not load results. Retrying...'; });
    }
    function start() {
      if (iv) clearInterval(iv);
      paintNav(); content.innerHTML = ''; upd.textContent = 'Loading...';
      load(); iv = setInterval(load, tab === 'board' ? 5000 : 10000);
    }
    active.push(function () { if (iv) clearInterval(iv); });
    start();
  }

  function renderBoard(el, rows) {
    el.innerHTML = '';
    var now = Date.now();
    var BOARDS = [
      { round: 2, title: 'Round 2: Watched', lists: [['counting', 'Counting: most correct steps', false, ' steps']] },
      { round: 3, title: 'Round 3: Memory load', lists: [['reaction_ms', 'Reaction test: fastest', true, ' ms'], ['counting', 'Counting: most correct steps', false, ' steps']] }
    ];
    var grid = h('div', { class: 'grid' });
    BOARDS.forEach(function (bd) {
      var mine = rows.filter(function (r) { return +r.round === bd.round; });
      var card = h('div', { class: 'card' }, [h('h2', { text: bd.title }), h('p', { class: 'hint', text: mine.length + ' saved' })]);
      bd.lists.forEach(function (ls) {
        var f = ls[0], low = ls[2];
        var list = mine.filter(function (r) { return isNum(r[f]) && +r[f] > 0; }).sort(function (a, b) { return low ? a[f] - b[f] : b[f] - a[f]; }).slice(0, 10);
        card.appendChild(h('h3', { text: ls[1], style: 'margin-top:14px' }));
        if (!list.length) { card.appendChild(h('p', { class: 'hint', text: 'Waiting for the first results.' })); return; }
        var t = h('table', { class: 'board' });
        var tb = h('tbody');
        list.forEach(function (r, i) {
          var fresh = r.ts && now - new Date(r.ts).getTime() < 60000;
          tb.appendChild(h('tr', fresh ? { class: 'fresh' } : null, [
            h('td', { text: String(i + 1), style: 'width:40px;font-weight:700' }),
            h('td', { text: String(r.name || ''), style: 'text-align:left' }),
            h('td', { text: Math.round(+r[f]) + ls[3], style: 'text-align:right;font-weight:700' }),
            h('td', { text: fresh ? 'new' : '', class: 'newtag' })]));
        });
        t.appendChild(tb); card.appendChild(t);
      });
      grid.appendChild(card);
    });
    el.appendChild(grid);
  }

  function render(el, rows) {
    var by = {};
    rows.forEach(function (r) { (by[r.id] = by[r.id] || {})[r.round] = r; });
    var students = Object.keys(by).map(function (k) { return by[k]; });
    function series(field, lowerBetter) {
      var out = [];
      students.forEach(function (s) {
        var v = [1, 2, 3].map(function (r) { return s[r] && isNum(s[r][field]) ? +s[r][field] : null; });
        if (v.some(function (x) { return x === null || x <= 0; })) return;
        var best = lowerBetter ? Math.min.apply(null, v) : Math.max.apply(null, v);
        out.push({ raw: v, idx: v.map(function (x) { return lowerBetter ? best / x * 100 : x / best * 100; }), best: v.indexOf(best) });
      });
      return out;
    }
    var A = series('reaction_ms', true), Bc = series('counting', false);
    var roundMeans = function (field, mult) { return [1, 2, 3].map(function (r) { var a = []; students.forEach(function (s) { if (s[r] && isNum(s[r][field])) a.push(+s[r][field] * (mult || 1)); }); return { m: a.length ? mean(a) : null, n: a.length }; }); };
    var rec = []; students.forEach(function (s) { if (s[3] && isNum(s[3].recall_digits)) rec.push(+s[3].recall_digits); });
    var nRound = [1, 2, 3].map(function (r) { return students.filter(function (s) { return s[r]; }).length; });
    el.innerHTML = '';
    var tiles = h('div', { class: 'tiles' }, [
      h('div', { class: 'tile' }, [h('b', { text: String(students.length) }), h('span', { text: 'students' })]),
      h('div', { class: 'tile' }, [h('b', { text: nRound.join(' / ') }), h('span', { text: 'saved Round 1 / 2 / 3' })]),
      h('div', { class: 'tile' }, [h('b', { text: rec.length ? mean(rec).toFixed(1) + ' of 6' : '-' }), h('span', { text: 'digits remembered in Round 3' })])]);
    el.appendChild(tiles);
    var grid = h('div', { class: 'grid' });
    function card(title, sub) { var c = h('div', { class: 'chart' }); var box = h('div', { class: 'card chart' }, [h('h3', { text: title }), h('p', { text: sub }), c]); grid.appendChild(box); return c; }
    var c1 = card('Simple task: reaction test', 'Performance index: 100 is each student’s own best round. Higher is better.');
    var c2 = card('Complex task: counting backward by 7', 'Performance index: 100 is each student’s own best round. Higher is better.');
    var c3 = card('Pulse before and after the tasks', 'Beats per minute, class mean per round.');
    var c3leg = c3.parentNode; c3leg.appendChild(legend([['Before', COL.pre], ['After', COL.mean]]));
    var c4 = card('Arousal self-rating', '0 to 10, class mean per round.');
    var c5w = h('div', { class: 'card chart', style: 'grid-column:1/-1' }, [h('h3', { text: 'Which round was each student’s best?' }), h('p', { text: 'Number of students whose best round was Calm, Watched or Memory load.' })]);
    var c5 = h('div'); c5w.appendChild(c5); c5w.appendChild(h('div', { class: 'legend' }, [h('span', null, [h('i', { style: 'background:' + COL.simple }), 'Simple task (reaction)']), h('span', null, [h('i', { style: 'background:' + COL.complex }), 'Complex task (counting)'])]));
    grid.appendChild(c5w);
    el.appendChild(grid);
    function idxMeans(S) { return [0, 1, 2].map(function (r) { return mean(S.map(function (d) { return d.idx[r]; })); }); }
    function lo(S) { var m = Math.min.apply(null, S.map(function (d) { return Math.min.apply(null, d.idx); })); var l = Math.max(0, Math.floor((m - 2) / 10) * 10); return Math.min(l, 80); }
    function empty(c) { c.innerHTML = '<p class="hint">Waiting for students who have saved all three rounds.</p>'; }
    if (A.length) { var ma = idxMeans(A), ra = [0, 1, 2].map(function (r) { return mean(A.map(function (d) { return d.raw[r]; })); }); lineChart(c1, A, ma, lo(A), COL.simple, function (i) { return '<b>' + ROUND_NAMES[i] + '</b><br>Mean index ' + ma[i].toFixed(0) + '<br>Mean reaction ' + ra[i].toFixed(0) + ' ms<br>n = ' + A.length; }); } else empty(c1);
    if (Bc.length) { var mb = idxMeans(Bc), rb = [0, 1, 2].map(function (r) { return mean(Bc.map(function (d) { return d.raw[r]; })); }); lineChart(c2, Bc, mb, lo(Bc), COL.complex, function (i) { return '<b>' + ROUND_NAMES[i] + '</b><br>Mean index ' + mb[i].toFixed(0) + '<br>Mean steps ' + rb[i].toFixed(1) + '<br>n = ' + Bc.length; }); } else empty(c2);
    var pre = roundMeans('pulse_pre15', 4), post = roundMeans('pulse15', 4), a = roundMeans('arousal');
    var allP = pre.concat(post).map(function (x) { return x.m; }).filter(function (v) { return v !== null; });
    if (allP.length) { var hiP = Math.ceil(Math.max.apply(null, allP) / 20) * 20 + 20; groupBars(c3, ROUND_NAMES, [{ name: 'Before', color: COL.pre, vals: pre.map(function (x) { return x.m; }), ns: pre.map(function (x) { return x.n; }) }, { name: 'After', color: COL.mean, vals: post.map(function (x) { return x.m; }), ns: post.map(function (x) { return x.n; }) }], hiP, hiP > 140 ? 40 : 20, function (v) { return String(Math.round(v)); }); } else empty(c3);
    barChart(c4, a.map(function (x) { return x.m; }), a.map(function (x) { return x.n; }), 10, 2, COL.mean, function (v) { return v.toFixed(1); });
    // feedback comparison (Round 2)
    var G = { feedback: [], none: [] };
    students.forEach(function (s) { var g = (s[2] && s[2].feedback_group) || (s[1] && s[1].feedback_group); if (G[g] && s[1] && s[2]) G[g].push(s); });
    function gm(arr, f) { var v = []; arr.forEach(function (s) { var x = f(s); if (x !== null && isFinite(x)) v.push(x); }); return { m: v.length ? mean(v) : null, n: v.length }; }
    function rise(s) { var a1 = s[2]; return isNum(a1.pulse_pre15) && isNum(a1.pulse15) ? (a1.pulse15 - a1.pulse_pre15) * 4 : null; }
    function cnt12(s) { return isNum(s[1].counting) && isNum(s[2].counting) && +s[1].counting > 0 ? s[2].counting / s[1].counting * 100 : null; }
    function rt12(s) { return isNum(s[1].reaction_ms) && isNum(s[2].reaction_ms) && +s[2].reaction_ms > 0 ? s[1].reaction_ms / s[2].reaction_ms * 100 : null; }
    function ar2(s) { return isNum(s[2].arousal) ? +s[2].arousal : null; }
    var fbw = h('div', { class: 'card chart', style: 'grid-column:1/-1' }, [h('h3', { text: 'Round 2: fake feedback or no feedback' }), h('p', { text: 'Counting and reaction in Round 2 as a percentage of each student\u2019s own Round 1 (100 = same as Round 1, higher is better).' })]);
    var fbc = h('div', { style: 'max-width:560px' }); fbw.appendChild(fbc); fbw.appendChild(legend([['Told they were slower', COL.mean], ['No feedback', COL.pre]]));
    var tbl = h('table', { style: 'margin-top:10px;max-width:640px' });
    grid.appendChild(fbw);
    var F = G.feedback, N = G.none;
    if (F.length && N.length) {
      var cf = gm(F, cnt12), cn = gm(N, cnt12), rf = gm(F, rt12), rn = gm(N, rt12);
      var top = Math.max(120, Math.ceil(Math.max(cf.m || 0, cn.m || 0, rf.m || 0, rn.m || 0) / 20) * 20 + 20);
      groupBars(fbc, ['Counting', 'Reaction test'], [{ name: 'Told they were slower', color: COL.mean, vals: [cf.m, rf.m], ns: [cf.n, rf.n] }, { name: 'No feedback', color: COL.pre, vals: [cn.m, rn.m], ns: [cn.n, rn.n] }], top, 20, function (v) { return String(Math.round(v)); });
      var pf = gm(F, rise), pn = gm(N, rise), af = gm(F, ar2), an = gm(N, ar2);
      var f1 = function (x, d) { return x.m === null ? '-' : x.m.toFixed(d); };
      tbl.appendChild(h('thead', null, [h('tr', null, [h('th', { text: '' }), h('th', { text: 'Told they were slower' }), h('th', { text: 'No feedback' })])]));
      tbl.appendChild(h('tbody', null, [
        h('tr', null, [h('td', { text: 'Students' }), h('td', { text: String(F.length) }), h('td', { text: String(N.length) })]),
        h('tr', null, [h('td', { text: 'Pulse rise in Round 2 (bpm)' }), h('td', { text: f1(pf, 1) }), h('td', { text: f1(pn, 1) })]),
        h('tr', null, [h('td', { text: 'Arousal after Round 2 (0 to 10)' }), h('td', { text: f1(af, 1) }), h('td', { text: f1(an, 1) })])]));
      fbw.appendChild(tbl);
    } else fbc.innerHTML = '<p class="hint">Waiting for students in both groups who have saved Rounds 1 and 2.</p>';
    var cnt = function (S) { var b = [0, 0, 0]; S.forEach(function (d) { b[d.best]++; }); return { best: b, n: S.length }; };
    if (A.length || Bc.length) bestBars(c5, cnt(A), cnt(Bc)); else empty(c5);
  }

  /* ---------- boot ---------- */
  if (params.results) resultsView();
  else if (S.name) labView('r1');
  else startView();
})();
