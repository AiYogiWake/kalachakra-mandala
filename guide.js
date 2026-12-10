// Guide: collapsed-by-default button (top-right). Click-only: it never opens, speaks, listens or moves the
// camera on its own. A tap on "Tap to talk" starts a live two-way voice conversation (xAI Voice Agent over a
// WebSocket, authorised by a short-lived token from the Cloudflare Worker in GUIDE_ENDPOINT). If live voice is
// unavailable it falls back to a hands-free loop (speech recognition → answer → spoken reply → listen again).
// Typing stays available as a second way to ask. Worker source: kalachakra-guide-worker.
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
  const INTRO = 'Tap to talk and speak with the guide, as in a conversation. It answers from this site and the highest yogic view, to help prepare for the dissolution of the elements and for death. You can also type below.';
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
  const bTalk = el('button', { class: 'g-talk', type: 'button', id: 'guideTalk', 'aria-pressed': 'false', 'aria-label': 'Tap to talk with the guide', text: 'Tap to talk' });
  const panel = el('section', { id: 'guidePanel', role: 'dialog', 'aria-label': 'Guide' }, [
    el('div', { class: 'g-head' }, [el('div', { class: 'g-title', text: 'Guide' }), bSpeak, bStop, bClose]),
    el('div', { class: 'g-talkrow' }, [bTalk]),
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
    if (endpoint && !isPhone()) bTalk.focus();
  }
  function close() {
    stopAll(); panel.classList.remove('open'); document.body.classList.remove('guide-open'); btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false');
  }
  btn.onclick = () => (panel.classList.contains('open') ? close() : open());
  bClose.onclick = close;
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); btn.focus(); } });

  function renderIntro() {
    log.appendChild(el('div', { class: 'g-note', text: endpoint ? INTRO : NOT_CONNECTED + '. The guide needs its server before it can answer.' }));
    if (!endpoint) { input.disabled = true; bSend.disabled = true; bMic.disabled = true; bTalk.disabled = true; return; }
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

  async function ask(text, opts) {
    opts = opts || {};
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text || busy || !endpoint) return null;
    if (!opts.speakAlways) stopAll();
    let replyOut = null;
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
        replyOut = data.reply;
        if (speakOn && !opts.speakAlways) speak(data.reply);
      }
    } catch (e) {
      b.classList.add('err'); b.textContent = e && e.name === 'AbortError' ? 'The guide took too long to answer. Please try again.' : 'Could not reach the guide. Check your connection and try again.';
      history.pop();
    } finally { clearTimeout(to); busy = false; bSend.disabled = false; scrollEnd(); }
    return replyOut;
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
  function stopAll() { if (synth) synth.cancel(); stopListening(); endConversation(); }
  bStop.onclick = () => { if (synth) synth.cancel(); stopListening(); endConversation(); say(''); };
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

  // ================================================================ live voice conversation
  // Path 1: xAI Voice Agent (realtime WebSocket, PCM16 24 kHz both ways, server VAD).
  // Path 2 (fallback): hands-free loop with the browser's speech recognition + always-spoken replies.
  const RATE = 24000;
  let conv = null;          // { kind:'realtime'|'loop', ... }
  const clean = (t) => String(t || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/\[(?:ref|site):[^\]]*\]/gi, '').replace(/#[0-9a-f]{6}\b/gi, '').replace(/\s+/g, ' ').trim();
  function talkUI(on, label) {
    bTalk.classList.toggle('live', on); bTalk.setAttribute('aria-pressed', String(on));
    bTalk.textContent = label || (on ? 'Tap to end' : 'Tap to talk');
    bTalk.setAttribute('aria-label', on ? 'End the conversation' : 'Tap to talk with the guide');
  }
  function b64FromPCM(f32) {
    const buf = new ArrayBuffer(f32.length * 2), v = new DataView(buf);
    for (let i = 0; i < f32.length; i++) { const x = Math.max(-1, Math.min(1, f32[i])); v.setInt16(i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    let bin = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function pcmFromB64(b64) {
    const bin = atob(b64), n = bin.length >> 1, out = new Float32Array(n);
    for (let i = 0; i < n; i++) { let x = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (x >= 0x8000) x -= 0x10000; out[i] = x / 0x8000; }
    return out;
  }

  async function startRealtime() {
    const res = await fetch(endpoint.replace(/\/+$/, '') + '/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context: { mode: (window.__state && window.__state.mode) || '' } }),
    });
    const sess = await res.json().catch(() => null);
    if (!res.ok || !sess || !sess.token) throw new Error('session ' + res.status);
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ sampleRate: RATE });
    if (ctx.state === 'suspended') await ctx.resume();
    const c = { kind: 'realtime', stream, ctx, ws: null, nextT: 0, sources: [], botBubble: null, botText: '', userBubble: null, opened: false };
    conv = c;
    const ws = new WebSocket(sess.url, ['xai-client-secret.' + sess.token]);
    c.ws = ws;
    await new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error('ws timeout')), 15000);
      ws.onopen = () => { clearTimeout(to); c.opened = true; resolve(); };
      ws.onerror = () => { clearTimeout(to); reject(new Error('ws error')); };
      ws.onclose = () => { clearTimeout(to); if (!c.opened) reject(new Error('ws closed')); };
    });
    ws.onmessage = (ev) => onRealtimeEvent(c, ev);
    ws.send(JSON.stringify({ type: 'session.update', session: Object.assign({}, sess.session, {
      audio: { input: { format: { type: 'audio/pcm', rate: RATE }, transcription: { model: 'grok-transcribe' } }, output: { format: { type: 'audio/pcm', rate: RATE } } },
    }) }));
    // mic → PCM16 → input_audio_buffer.append
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const mute = ctx.createGain(); mute.gain.value = 0;
    proc.onaudioprocess = (e) => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: b64FromPCM(e.inputBuffer.getChannelData(0)) })); };
    src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    c.src = src; c.proc = proc;
    ws.onerror = () => { if (conv === c) { say('The voice connection dropped.'); endConversation(); } };
    ws.onclose = () => { if (conv === c) endConversation(); };
    window.__guideVoice = { path: 'realtime', events: 0, audioChunks: 0 };
  }
  function stopPlayback(c) { for (const s of c.sources) { try { s.stop(); } catch (e) {} } c.sources = []; c.nextT = 0; }
  function onRealtimeEvent(c, ev) {
    if (typeof ev.data !== 'string') return;
    let e; try { e = JSON.parse(ev.data); } catch (x) { return; }
    const t = e.type || '';
    if (window.__guideVoice) window.__guideVoice.events++;
    if (t === 'response.output_audio.delta' || t === 'response.audio.delta') {
      if (!e.delta) return;
      const f = pcmFromB64(e.delta); const b = c.ctx.createBuffer(1, f.length, RATE); b.copyToChannel(f, 0);
      const s = c.ctx.createBufferSource(); s.buffer = b; s.connect(c.ctx.destination);
      const now = c.ctx.currentTime; c.nextT = Math.max(c.nextT, now + 0.04); s.start(c.nextT); c.nextT += b.duration;
      c.sources.push(s); s.onended = () => { c.sources = c.sources.filter((x) => x !== s); };
      if (window.__guideVoice) window.__guideVoice.audioChunks++;
      say('Speaking…');
    } else if (t === 'response.output_audio_transcript.delta' || t === 'response.audio_transcript.delta') {
      if (!c.botBubble) { c.botBubble = bubble('g-bot g-voice', ''); c.botText = ''; }
      c.botText += e.delta || ''; c.botBubble.textContent = clean(c.botText); scrollEnd();
    } else if (t === 'response.done') {
      if (c.botText) history.push({ role: 'assistant', content: clean(c.botText).slice(0, 1200) });
      c.botBubble = null; c.botText = ''; say('Listening…');
    } else if (t === 'input_audio_buffer.speech_started') {
      stopPlayback(c); say('Listening…');               // barge-in: the visitor speaks over the guide
    } else if (t === 'input_audio_buffer.speech_stopped') {
      say('Thinking…');
    } else if (t === 'conversation.item.input_audio_transcription.updated' || t === 'conversation.item.input_audio_transcription.completed') {
      const txt = clean(e.transcript || ''); if (!txt) return;
      if (!c.userBubble || c.userBubble.dataset.item !== (e.item_id || '')) { c.userBubble = bubble('g-user g-voice', txt); c.userBubble.dataset.item = e.item_id || ''; }
      else c.userBubble.textContent = txt;
      if (t.endsWith('completed')) history.push({ role: 'user', content: txt.slice(0, 500) });
    } else if (t === 'error') {
      say('Voice error: ' + ((e.error && e.error.message) || 'unknown'));
    }
  }

  // ---- fallback: hands-free loop (speech recognition → answer → always spoken → listen again)
  function startLoop() {
    if (!SR) throw new Error('no speech recognition');
    const c = { kind: 'loop', rec: null }; conv = c;
    window.__guideVoice = { path: 'loop' };
    const listen = () => {
      if (conv !== c) return;
      const r = new SR(); c.rec = r; r.lang = navigator.language || 'en-US'; r.interimResults = true; r.continuous = false;
      let fin = '';
      r.onresult = (ev) => { let inter = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const x = ev.results[i]; if (x.isFinal) fin += x[0].transcript; else inter += x[0].transcript; } say('Heard: ' + (fin + inter).trim()); };
      r.onerror = (ev) => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { say('Microphone access was blocked.'); endConversation(); } };
      r.onend = async () => {
        if (conv !== c) return;
        if (!fin.trim()) { listen(); return; }
        say('Thinking…');
        const reply = await ask(fin, { speakAlways: true });
        if (conv !== c) return;
        const resume = () => { if (conv === c) { say('Listening…'); listen(); } };
        if (reply && synth) { speakThen(reply, resume); } else resume();
      };
      try { r.start(); say('Listening…'); } catch (e) { setTimeout(listen, 400); }
    };
    listen();
  }
  function speakThen(text, done) {
    if (!synth) { done(); return; }
    synth.cancel();
    const parts = plain(clean(text)).match(/[^.!?]+[.!?]*\s*/g) || [plain(clean(text))];
    const voices = synth.getVoices ? synth.getVoices() : [];
    const best = voices.find((v) => /natural|neural|google us english|samantha|aria|jenny/i.test(v.name) && /^en/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)) || null;
    parts.forEach((p, i) => { const u = new SpeechSynthesisUtterance(p.trim()); u.rate = 0.97; if (best) u.voice = best; if (i === parts.length - 1) { u.onend = done; u.onerror = done; } synth.speak(u); });
  }

  function endConversation() {
    const c = conv; conv = null;
    if (c && c.kind === 'realtime') {
      try { c.proc && (c.proc.onaudioprocess = null); c.src && c.src.disconnect(); c.proc && c.proc.disconnect(); } catch (e) {}
      stopPlayback(c);
      try { c.ws && c.ws.readyState <= 1 && c.ws.close(); } catch (e) {}
      try { c.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      try { c.ctx.close(); } catch (e) {}
    } else if (c && c.kind === 'loop') {
      try { c.rec && c.rec.abort(); } catch (e) {}
      if (synth) synth.cancel();
    }
    talkUI(false);
    if (c) say('');
  }
  bTalk.onclick = async () => {
    if (conv) { endConversation(); return; }
    if (!endpoint) return;
    stopListening(); if (synth) synth.cancel();
    talkUI(true, 'Connecting…'); say('Connecting…');
    try {
      await startRealtime();
      talkUI(true); say('Listening… speak whenever you like.');
    } catch (e) {
      if (conv && conv.kind === 'realtime') endConversation();
      try { startLoop(); talkUI(true); say('Listening… (browser voice)'); }
      catch (e2) { talkUI(false); say(/Permission|NotAllowed/i.test(String(e && e.name || e)) ? 'Microphone access was blocked. You can type instead.' : 'Live voice isn’t available in this browser. You can type instead.'); }
    }
  };

  window.__guide = { open, close, ask, showMe, endpoint: () => endpoint, history };
})();
