# Voice conversation tests: mocked realtime WebSocket + fake mic, and the hands-free loop fallback.
import json, sys
from playwright.sync_api import sync_playwright
SITE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'
W = 'https://kalachakra-guide.aiyogiwake.workers.dev/'
ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('PASS', name, extra)
    else: fail += 1; print('FAIL', name, extra)

MOCK = r"""
window.__fake = { sent: [], sessions: 0 };
class FakeWS {
  constructor(url, protocols) { this.readyState = 0; window.__fake.ws = this; window.__fake.url = url; window.__fake.protocols = protocols;
    setTimeout(() => { this.readyState = 1; this.onopen && this.onopen({}); }, 50); }
  send(d) { window.__fake.sent.push(d); }
  close() { this.readyState = 3; this.onclose && this.onclose({}); }
}
window.WebSocket = FakeWS;
navigator.mediaDevices = navigator.mediaDevices || {};
navigator.mediaDevices.getUserMedia = async () => { const a = new AudioContext(); const o = a.createOscillator(); const d = a.createMediaStreamDestination(); o.connect(d); o.start(); return d.stream; };
window.__emit = (obj) => window.__fake.ws.onmessage({ data: JSON.stringify(obj) });
"""
SESSION = {'token': 'test-token', 'url': 'wss://api.x.ai/v1/realtime?model=grok-voice-latest',
           'session': {'voice': 'Eve', 'instructions': 'x', 'turn_detection': {'type': 'server_vad'}}}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    for vp, name in [((1440, 900), 'desktop'), ((390, 844), 'phone')]:
        ctx = b.new_context(viewport={'width': vp[0], 'height': vp[1]})
        pg = ctx.new_page(); pg.add_init_script(MOCK)
        errs = []; pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/kalachakra-guide.aiyogiwake.workers.dev/session', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(SESSION)))
        pg.goto(SITE, wait_until='load'); pg.wait_for_timeout(4000)
        check(f'{name}: talk button hidden while collapsed', not pg.locator('#guideTalk').is_visible())
        pg.locator('#guideBtn').click(); pg.wait_for_timeout(600)
        t = pg.locator('#guideTalk'); check(f'{name}: big talk button visible when open', t.is_visible() and t.inner_text() == 'Tap to talk')
        box = t.bounding_box(); check(f'{name}: talk button is big', box['height'] >= 52, str(round(box['height'])))
        pb = pg.locator('#guidePanel').bounding_box()
        if name == 'desktop': check('desktop: panel stays top-right, clear of centre', pb['x'] > 720 and pb['x'] + pb['width'] > 1000, str(pb))
        pg.screenshot(path=f'shots/voice-{name}-ready.png')
        t.click(); pg.wait_for_timeout(1500)
        f = pg.evaluate('({p: window.__fake.protocols, n: window.__fake.sent.length, voice: window.__guideVoice})')
        check(f'{name}: realtime socket opened with ephemeral-token subprotocol', f['p'] == ['xai-client-secret.test-token'], str(f['p']))
        sent = [json.loads(x) for x in pg.evaluate('window.__fake.sent')]
        check(f'{name}: session.update sent with transcription', any(m['type'] == 'session.update' and m['session'].get('audio', {}).get('input', {}).get('transcription') for m in sent))
        check(f'{name}: button becomes Tap to end', t.inner_text() == 'Tap to end')
        pg.evaluate("window.__emit({type:'conversation.item.input_audio_transcription.updated', item_id:'u1', transcript:'What happens when the earth element dissolves'})")
        pg.evaluate("window.__emit({type:'input_audio_buffer.speech_stopped'})")
        pg.evaluate("window.__emit({type:'response.output_audio_transcript.delta', delta:'Earth dissolves into water: the mirage-like sign. Rest in that shimmering without grasping.'})")
        pg.evaluate("window.__emit({type:'response.output_audio.delta', delta:'" + ('AAAA' * 600) + "'})")
        pg.evaluate("window.__emit({type:'response.done'})")
        pg.wait_for_timeout(500)
        log = pg.locator('#guidePanel').inner_text()
        check(f'{name}: live transcript shows spoken question', 'earth element dissolves' in log)
        check(f'{name}: live transcript shows guide reply', 'mirage-like sign' in log)
        v = pg.evaluate('window.__guideVoice'); check(f'{name}: reply audio scheduled for playback', v and v.get('audioChunks', 0) >= 1, str(v))
        pg.screenshot(path=f'shots/voice-{name}-talking.png')
        t.click(); pg.wait_for_timeout(400)
        check(f'{name}: tap to end resets button', t.inner_text() == 'Tap to talk')
        check(f'{name}: no console errors', not errs, str(errs[:3]))
        ctx.close()

    # fallback: /session fails → hands-free loop with fake SpeechRecognition
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    pg.add_init_script(r"""
      window.WebSocket = class { constructor() { throw new Error('no ws'); } };
      class FakeSR { constructor(){ this.onresult=null; this.onend=null; this.onerror=null; window.__sr = this; window.__srStarts=(window.__srStarts||0)+1; }
        start(){ } abort(){ } stop(){ if(this.onend) this.onend(); } }
      window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
      window.__spoken = []; const sp = window.speechSynthesis;
      if (sp) { sp.speak = (u) => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend({}), 50); }; sp.cancel = () => {}; }
    """)
    pg.route('**/kalachakra-guide.aiyogiwake.workers.dev/**', lambda r: r.fulfill(status=503, content_type='application/json', body='{"error":"x"}') if r.request.url.endswith('/session') else (r.continue_() if 'github.io' in SITE else r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'reply': 'No lama ranks above another once the elements dissolve; rest in rigpa.', 'sources': []}))))
    pg.goto(SITE, wait_until='load'); pg.wait_for_timeout(4000)
    pg.locator('#guideBtn').click(); pg.wait_for_timeout(500)
    pg.locator('#guideTalk').click(); pg.wait_for_timeout(1500)
    v = pg.evaluate('window.__guideVoice'); check('fallback: loop path started when realtime unavailable', v and v.get('path') == 'loop', str(v))
    pg.evaluate("""() => { const r = window.__sr; r.onresult({resultIndex:0, results:[{isFinal:true, 0:{transcript:'Who is the best lama?'}}]}); r.onend(); }""")
    pg.wait_for_timeout(25000)
    log = pg.locator('#guidePanel').inner_text()
    spoken = pg.evaluate('window.__spoken')
    check('fallback: question answered (live Worker)', 'No lama ranks' in log or 'rigpa' in log, log[-300:].replace('\n', ' | '))
    check('fallback: reply spoken aloud automatically', len(spoken) > 0, str(spoken)[:200])
    starts = pg.evaluate('window.__srStarts'); check('fallback: listening resumes after reply', starts >= 2, str(starts))
    pg.screenshot(path='shots/voice-desktop-fallback.png')
    b.close()
print(f'\n{ok}/{ok + fail} passed')
