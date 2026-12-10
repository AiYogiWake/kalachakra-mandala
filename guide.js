// Guide: collapsed-by-default chat button (top-right). Click-only: it never opens, speaks, listens
// or moves the camera on its own. Answers come from the Cloudflare Worker in GUIDE_ENDPOINT,
// which answers only from this site's own data. Source: /kalachakra-guide-worker (not deployed from here).
(function () {
  'use strict';

  // ---- the ONE setting to change after the Worker is deployed, e.g.
  //      'https://kalachakra-guide.<your-subdomain>.workers.dev/'
  const GUIDE_ENDPOINT = 'https://kalachakra-guide.aiyogiwake.workers.dev/';

  // Local testing only: ?guide=http://localhost:8787/ is honoured when the page itself is on localhost.
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  let endpoint = GUIDE_ENDPOINT;
  if (LOCAL) { try { const g = new URLSearchParams(location.search).get('guide'); if (g !== null) endpoint = g === 'off' ? '' : (g || endpoint); } catch (e) {} } // ?guide=<mock url> or ?guide=off (localhost only)

  const FIELD_INDEX = { earth: 0, water: 1, fire: 2, desire: 3, ether: 4, mind: 5, air: 6, light: 7 };
  const MAX_HISTORY = 6;
  const NOT_CONNECTED = 'Guide not connected yet';
  const INTRO = 'Ask about the palace floors and hasta, the eight elemental fields, the 64 śaktis and their manifestation forms, the dissolution stages or the wind map. I answer only from this site’s own material, name the source, and say when something is interpretive or metaphor.';
  const SUGGEST = ['How big is each palace floor in hasta?', 'What are the eight elemental fields?', 'Which parts are interpretive?'];

  const el = (tag, props, kids) => {
    const n = document.createElement(tag);
    if (props) for (const k in props) { if (k === 'text') n.textContent = props[k]; else if (k === 'class') n.className = props[k]; else n.setAttribute(k, props[k]); }
    (kids || []).forEach((c) => c && n.appendChild(c));
    return n;
  };
  const svgIcon = () => {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const r = document.createElementNS(ns, 'circle'); r.setAttribute('class', 'gring'); r.setAttribute('cx', 12); r.setAttribute('cy', 12); r.setAttribute('r', 8.5);
    const d = document.createElementNS(ns, 'circle'); d.setAttribute('class', 'gdot'); d.setAttribute('cx', 12); d.setAttribute('cy', 12); d.setAttribute('r', 2.6);
    s.appendChild(r); s.appendChild(d); return s;
  };

  // ---------------------------------------------------------------- DOM
  const btn = el('button', { id: 'guideBtn', type: 'button', 'aria-label': endpoint ? 'Open the guide' : NOT_CONNECTED, 'aria-expanded': 'false', 'aria-controls': 'guidePanel', title: endpoint ? 'Guide' : NOT_CONNECTED }, [svgIcon()]);
  const bSpeak = el('button', { class: 'g-ib', type: 'button', id: 'guideSpeak', 'aria-pressed': 'false', 'aria-label': 'Read answers aloud (off)', title: 'Read answers aloud (off)', text: '🔈' });
  const bStop = el('button', { class: 'g-ib', type: 'button', id: 'guideStop', 'aria-label': 'Stop speaking and listening', title: 'Stop speaking / listening', text: '⏹' });
  const bClose = el('button', { class: 'g-ib', type: 'button', id: 'guideClose', 'aria-label': 'Close the guide', title: 'Close', text: '✕' });
  const log = el('div', { id: 'guideLog', role: 'log', 'aria-live': 'polite' });
  const status = el('div', { id: 'guideStatus', role: 'status' });
  const input = el('textarea', { id: 'guideInput', rows: '1', maxlength: '500', placeholder: 'Ask about the mandala…', 'aria-label': 'Your question' });
  const bMic = el('button', { class: 'g-ib', type: 'button', id: 'guideMic', 'aria-label': 'Speak your question', title: 'Speak your question', text: '🎤' });
  const bSend = el('button', { class: 'g-ib', type: 'button', id: 'guideSend', 'aria-label': 'Send', title: 'Send', text: '➤' });
  const panel = el('section', { id: 'guidePanel', role: 'dialog', 'aria-label': 'Guide' }, [
    el('div', { class: 'g-head' }, [el('div', { class: 'g-title', text: 'Guide' }), bSpeak, bStop, bClose]),
    log, status,
    el('div', { class: 'g-foot' }, [input, bMic, bSend]),
  ]);
  document.body.appendChild(btn);
  document.body.appendChild(panel);

  // ---------------------------------------------------------------- state
  const history = [];
  let busy = false, speakOn = false, rec = null, listening = false, aborter = null;
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const say = (t) => { status.textContent = t || ''; };
  const isPhone = () => window.matchMedia('(max-width: 700px)').matches;

  function open() {
    panel.classList.add('open'); document.body.classList.add('guide-open'); btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true');
    if (!log.childElementCount) renderIntro();
    if (endpoint && !isPhone()) input.focus();
  }
  function close() {
    stopAll(); panel.classList.remove('open'); document.body.classList.remove('guide-open'); btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false');
  }
  btn.onclick = () => (panel.classList.contains('open') ? close() : open());
  bClose.onclick = close;
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); btn.focus(); } });

  function renderIntro() {
    log.appendChild(el('div', { class: 'g-note', text: endpoint ? INTRO : NOT_CONNECTED + '. The guide needs its server before it can answer.' }));
    if (!endpoint) { input.disabled = true; bSend.disabled = true; bMic.disabled = true; return; }
    const sug = el('div', { class: 'g-sug' });
    SUGGEST.forEach((q) => sug.appendChild(el('button', { class: 'g-btn', type: 'button', text: q })));
    sug.querySelectorAll('button').forEach((b) => { b.onclick = () => ask(b.textContent); });
    log.appendChild(sug);
  }

  // ---------------------------------------------------------------- send / render
  function scrollEnd() { log.scrollTop = log.scrollHeight; }
  function bubble(cls, text) { const b = el('div', { class: 'g-msg ' + cls, text }); log.appendChild(b); scrollEnd(); return b; }

  function safeUrl(u) { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } }
  function renderAnswer(b, data) {
    b.textContent = data.reply;
    if (data.sources && data.sources.length) {
      const s = el('div', { class: 'g-src' }, [el('div', { text: 'Sources' })]);
      data.sources.forEach((x) => {
        const row = el('div'); row.appendChild(document.createTextNode(`[${x.n}] `));
        const u = safeUrl(x.url);
        if (u) row.appendChild(el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: x.label })); else row.appendChild(document.createTextNode(x.label));
        s.appendChild(row);
      });
      b.appendChild(s);
    }
    if (data.actions && data.actions.length) {
      const a = el('div', { class: 'g-acts' });
      data.actions.forEach((act) => { const sb = el('button', { class: 'g-btn', type: 'button', text: act.label || 'Show me' }); sb.onclick = () => showMe(act); a.appendChild(sb); });
      b.appendChild(a);
    }
  }

  async function ask(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text || busy || !endpoint) return;
    stopAll();
    busy = true; bSend.disabled = true; input.value = '';
    bubble('g-user', text);
    history.push({ role: 'user', content: text });
    const b = bubble('g-bot', 'Looking through the mandala’s notes…');
    say('');
    aborter = new AbortController();
    const to = setTimeout(() => aborter.abort(), 45000);
    try {
      const mode = (window.__state && window.__state.mode) || '';
      const res = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: aborter.signal,
        body: JSON.stringify({ messages: history.slice(-MAX_HISTORY), context: { mode } }),
      });
      let data = null; try { data = await res.json(); } catch (e) {}
      if (!res.ok || !data || !data.reply) {
        b.classList.add('err'); b.textContent = (data && data.message) || 'The guide could not answer just now. Please try again in a moment.';
        history.pop();
      } else {
        renderAnswer(b, data); history.push({ role: 'assistant', content: data.reply });
        if (speakOn) speak(data.reply);
      }
    } catch (e) {
      b.classList.add('err'); b.textContent = e && e.name === 'AbortError' ? 'The guide took too long to answer. Please try again.' : 'Could not reach the guide. Check your connection and try again.';
      history.pop();
    } finally { clearTimeout(to); busy = false; bSend.disabled = false; scrollEnd(); }
  }
  bSend.onclick = () => ask(input.value);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });

  // ---------------------------------------------------------------- Show me (explicit click only)
  function showMe(a) {
    const app = window.__app;
    if (!app || typeof app.setMode !== 'function') { say('The mandala is still loading — try again in a moment.'); return; }
    try {
      if (a.type === 'tab') app.setMode(a.id);
      else if (a.type === 'shakti') { app.setMode('palace'); app.selectShakti(+a.id); app.focusShakti(+a.id); }
      else if (a.type === 'field') { app.setMode('palace'); app.selectField(FIELD_INDEX[a.id]); }
      else if (a.type === 'stage') { app.setMode('palace'); app.setStage(+a.id); }
      else if (a.type === 'wind') { app.setMode('wind'); app.setWindShift(+a.id); }
      say('');
      if (isPhone()) close();   // bottom sheet would hide the view
    } catch (e) { say('Could not show that part just now.'); }
  }

  // ---------------------------------------------------------------- voice output (off by default)
  function plain(t) { return String(t).replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim(); }
  function speak(text) {
    if (!synth) return;
    synth.cancel();
    const parts = plain(text).match(/[^.!?]+[.!?]*\s*/g) || [plain(text)];
    parts.forEach((p) => { const u = new SpeechSynthesisUtterance(p.trim()); u.rate = 0.95; synth.speak(u); });
  }
  if (!synth) { bSpeak.disabled = true; bSpeak.title = 'Reading aloud isn’t supported in this browser'; bSpeak.setAttribute('aria-label', bSpeak.title); }
  bSpeak.onclick = () => {
    speakOn = !speakOn; bSpeak.setAttribute('aria-pressed', String(speakOn));
    const t = 'Read answers aloud (' + (speakOn ? 'on' : 'off') + ')'; bSpeak.title = t; bSpeak.setAttribute('aria-label', t); bSpeak.textContent = speakOn ? '🔊' : '🔈';
    if (!speakOn && synth) synth.cancel();
  };

  // ---------------------------------------------------------------- voice input
  function stopListening() { if (rec && listening) { try { rec.stop(); } catch (e) {} } listening = false; bMic.classList.remove('live'); }
  function stopAll() { if (synth) synth.cancel(); stopListening(); if (aborter && busy) { /* let an in-flight answer finish */ } }
  bStop.onclick = () => { if (synth) synth.cancel(); stopListening(); say(''); };
  bMic.onclick = () => {
    if (!SR) { say('Voice input isn’t supported in this browser. You can type your question instead.'); return; }
    if (listening) { stopListening(); return; }
    if (synth) synth.cancel();
    try {
      rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
      let finalText = '';
      rec.onresult = (ev) => {
        let interim = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const r = ev.results[i]; if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; }
        input.value = (finalText + interim).trim();
      };
      rec.onerror = (ev) => {
        listening = false; bMic.classList.remove('live');
        say(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'Microphone access was blocked. You can allow it in the browser, or type instead.' : ev.error === 'no-speech' ? 'I didn’t hear anything. Try again, or type.' : 'Voice input stopped (' + ev.error + '). You can type instead.');
      };
      rec.onend = () => { listening = false; bMic.classList.remove('live'); if (finalText.trim()) ask(finalText); };
      say('Listening…'); listening = true; bMic.classList.add('live'); rec.start();
      rec.addEventListener('end', () => { if (status.textContent === 'Listening…') say(''); });
    } catch (e) { listening = false; bMic.classList.remove('live'); say('Could not start voice input. You can type instead.'); }
  };
  if (!SR) { bMic.title = 'Voice input isn’t supported in this browser'; }

  window.__guide = { open, close, ask, showMe, endpoint: () => endpoint, history };
})();
