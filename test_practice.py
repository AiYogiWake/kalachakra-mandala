#!/usr/bin/env python3
"""Practice layer: each clicked item shows distinct practice text; no console errors."""
import asyncio, os, sys
from playwright.async_api import async_playwright
URL = os.environ.get('KALA_URL', 'http://127.0.0.1:8811/')
OUT = os.environ.get('KALA_SHOTS', 'shots'); PFX = os.environ.get('PFX', 'practice-local')
os.makedirs(OUT, exist_ok=True)
fails = []
def check(n, c, d=''):
    print(('PASS ' if c else 'FAIL ') + n + ' ' + str(d)[:200], flush=True)
    if not c: fails.append(n)
PR = "() => [...document.querySelectorAll('#info details.pr')].map(d => d.innerText).join('\\n')"
async def run(width, height, phone):
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width':width,'height':height}, is_mobile=phone, has_touch=phone, device_scale_factor=2 if phone else 1)
        pg = await ctx.new_page(); errs = []
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        await pg.goto(URL + '#palace'); await pg.wait_for_function('window.__ready === true', timeout=120000)
        await pg.wait_for_function("() => __state.mode === 'palace'", timeout=20000)
        tag = f'{width}'
        texts = {}
        async def grab(key, js):
            await pg.evaluate(js); await pg.wait_for_timeout(150)
            t = await pg.evaluate(PR); texts[key] = t
            check(f'{tag} {key} has practice', len(t) > 200, len(t))
        for k in ['body', 'speech', 'mind', 'wisdom', 'bliss']:
            await grab('level:' + k, f"() => __app.activate({{userData:{{type:'level', key:'{k}'}}}})")
        for k in ['earth', 'fire', 'consc']:
            await grab('disk:' + k, f"() => __app.activate({{userData:{{type:'disk', key:'{k}'}}}})")
        for fi in [0, 2, 3, 7]:
            await grab(f'field:{fi}', f"() => __app.selectField({fi})")
        for si in [0, 13, 22, 30, 45, 59]:
            await grab(f'shakti:{si}', f"() => __app.selectShakti({si})")
        for nm in ['Dhūmā', 'Pradīpā', 'Kṛṣṇadīptā']:
            await grab('bliss:' + nm, f"() => __app.activate({{userData:{{type:'bliss', name:'{nm}', color:'#fff'}}}})")
        await grab('bindu', "() => __app.activate({userData:{type:'bindu'}})")
        await grab('deities', "() => __app.activate({userData:{type:'deities'}})")
        vals = list(texts.values()); check(f'{tag} palace items all distinct', len(set(vals)) == len(vals), len(set(vals)))
        # six yoga stages (stageText)
        st = []
        for n in range(1, 9):
            await pg.evaluate(f'() => __app.setStage({n})'); await pg.wait_for_timeout(100)
            st.append(await pg.evaluate("() => document.querySelector('#stageText details.pr')?.textContent || ''"))
        check(f'{tag} 8 stages distinct practice', len(set(st)) == 8 and all(len(x) > 200 for x in st), [len(x) for x in st])
        await pg.evaluate('() => __app.setStage(0)')
        # screenshot palace with shakti panel
        await pg.evaluate('() => __app.selectShakti(22)'); await pg.evaluate("() => document.querySelector('#info').classList.add('open')")
        await pg.wait_for_timeout(600); await pg.screenshot(path=f'{OUT}/{PFX}-{tag}-shakti.png')
        await pg.evaluate("() => __app.activate({userData:{type:'level', key:'wisdom'}})"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}/{PFX}-{tag}-floor.png')
        # wind
        await pg.evaluate("() => __app.setMode('wind')"); await pg.wait_for_timeout(400)
        wt, wi = [], []
        for i in range(12):
            await pg.evaluate(f'() => __app.setWindShift({i})'); await pg.wait_for_timeout(80)
            wt.append(await pg.evaluate("() => document.querySelector('#windExplainBody details.pr')?.textContent || ''"))
            wi.append(await pg.evaluate("() => document.querySelector('#windWarn')?.textContent || ''"))
        check(f'{tag} 12 wind shifts distinct practice', len(set(wt)) == 12 and all(len(x) > 300 for x in wt), [len(x) for x in wt])
        check(f'{tag} 12 wind interp notes distinct', len(set(wi)) == 12)
        # click real shift buttons (4) and capture drawer
        for i in [0, 2, 6, 9]:
            btn = pg.locator(f'.wshift[data-shift="{i}"]')
            if await btn.count() and await btn.first.is_visible():
                await btn.first.click()
            else:
                await pg.evaluate(f'() => __app.setWindShift({i})')
            await pg.wait_for_timeout(150)
            cur = await pg.evaluate('() => __state.windShift'); check(f'{tag} click shift {i}', cur == i, cur)
        for i in [2, 9]:
            await pg.evaluate(f'() => __app.setWindShift({i})')
            await pg.evaluate("() => { document.querySelector('#about').click(); }"); await pg.wait_for_timeout(500)
            t = await pg.evaluate(PR); check(f'{tag} wind drawer shift {i} practice', len(t) > 300, t[:80])
            await pg.screenshot(path=f'{OUT}/{PFX}-{tag}-wind-shift{i}.png')
        check(f'{tag} no console errors', not errs, errs[:5])
        await b.close()
async def main():
    await run(1440, 900, False); await run(390, 844, True)
    print('FAILS:', fails); sys.exit(1 if fails else 0)
asyncio.run(main())
