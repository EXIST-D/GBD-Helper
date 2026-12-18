"""Edge regression for all countries, translated titles and stale filter controls.

Runs against the standalone ZIP. No login, search or network access required.
"""
import json
import tempfile
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from scrolled import PAGE, ROOT, URL


def fixture():
    # 204 countries, plus 24 deliberately selected subnational rows. The
    # additional items are synthetic and not an assumption about user data.
    def node(key, *children):
        return dict(id=key, children=list(children))

    countries = [node(i, *([node(i+500)] if i < 34 else [])) for i in range(10, 214)]
    tree = dict(locations=[node(1, node(2, node(3, *countries)))], causes=[node(42)])
    ids = [1, 2, 3, *range(10, 214), *range(510, 534)]
    names = {i: f'Area {i}' for i in ids}
    data = dict(location={str(i): dict(id=i, name=names[i]) for i in ids},
                cause={'42': dict(id=42, name="Parkinson's disease")}, age={})
    ages = ['Age-standardized', 'Under 5'] + [f'{i}-{i+4}' for i in range(5, 100, 5)]
    html = PAGE.replace('AGES_FIXTURE', json.dumps(ages)).replace('q[\'测量\'].pop();', """
        q['测量']=['Deaths','Prevalence','DALYs','Incidence'];
        q['指标']=['Number','Percent','Rate'];
        q['原因']=["Parkinson's disease"];
        q['年份']=['1990'];
        q['地理位置']=LOCATIONS;
    """.replace('LOCATIONS', json.dumps([names[i] for i in ids[3:]])))
    html = html.replace('</script>', """
        const titles=['GBD Estimate','Measure','Metric','Cause','Location','Age','Sex','Year'];
        const prompts=['a type of GBD Estimate', 'one or more measures', 'one or more metrics',
                       'one or more causes','one or more locations','one or more ages',
                       'one or more sexes','one or more years'];
        const boxes=[...selectors.querySelectorAll('.filter')];
        boxes.forEach((box,i)=>{
          box.firstChild.textContent=titles[i];
          box.querySelector('input').setAttribute('aria-label','Select '+prompts[i]+'.');
        });
        function cloneMeasure() {
          const clone=boxes[1].cloneNode(true);
          clone.querySelector('input').id='rc_select_extra';
          selectors.append(clone);
          return clone;
        }
    </script>""")
    return html, data, tree


def check(ctx):
    page = ctx.new_page()
    html, data, tree = fixture()
    page.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=html))
    page.route('**/php/metadata/**', lambda r: r.fulfill(json={'data': data}))
    page.route('**/php/hierarchy/**', lambda r: r.fulfill(json={'data': tree}))
    page.goto(URL)
    for case, setup in [
        ('plain', ''),
        ('inactive', "cloneMeasure().setAttribute('aria-hidden','true');cloneMeasure().inert=true"),
        ('translated', """boxes[2].firstChild.textContent='Measure';
                          boxes[4].firstChild.textContent='度量';
                          boxes[4].querySelector('input').setAttribute('aria-label','选择一个或多个位置。')"""),
        ('transient', 'const extra=cloneMeasure();setTimeout(()=>extra.remove(),300)'),
    ]:
        if setup:
            page.reload()
            page.evaluate('()=>{'+setup+'}')
        page.click('#choose')
        try:
            expect(page.locator('#planner')).to_be_visible(timeout=9000)
        except AssertionError:
            print(case, page.locator('#log').inner_text())
            raise
        expect(page.locator('#scope button:enabled')).to_have_count(9)
        for key, count in [('measure',4),('metric',3),('location',228),('age',21),('sex',3)]:
            expect(page.locator(f'[data-group={key}] b')).to_have_text(str(count))
        expect(page.locator('#estimateRows')).to_contain_text('172,368')
        expect(page.locator('#count')).to_contain_text('18 批')
        page.click('[data-group=location]')
        expect(page.locator('#advice')).to_contain_text('已选 228 项，超过国家和地区层级的 204 项')
        page.get_by_role('button', name='国家和地区 204', exact=True).click()
        expect(page.locator('#advice')).not_to_contain_text('超过')
        expect(page.locator('#optionCount')).to_contain_text('204 /')
        expect(page.locator('#estimateRows')).to_contain_text('154,224')
        expect(page.locator('#count')).to_contain_text('16 批')
        expect(page.locator('#start')).to_be_enabled()
        page.click('#close')
        assert page.evaluate('track.length') == 0
        print('PASS', case, '228 -> 204, 18 -> 16 batches')
    page.reload()
    page.evaluate('cloneMeasure()')
    for button in ('#choose', '#export'):
        page.click(button)
        expect(page.locator('#log')).to_contain_text('2 个')
        expect(page.locator('#log')).to_contain_text('Measure')
        expect(page.locator('#planner')).not_to_be_visible()
        assert page.evaluate('track.length') == 0
    print('PASS ambiguous live Measure controls block planning and direct search')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as pw:
        version = json.loads((ROOT/'src'/'manifest.json').read_bytes())['version']
        with ZipFile(ROOT/f'GBD-Helper-extension-{version}.zip') as z:
            z.extractall(folder)
        ext = str(Path(folder)/'extension')
        ctx = pw.chromium.launch_persistent_context(Path(folder)/'profile', channel='msedge', headless=True,
            args=['--disable-extensions-except='+ext, '--load-extension='+ext])
        try:
            check(ctx)
        finally:
            ctx.close()
