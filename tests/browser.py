"""Browser regression tests with local fixtures. No real login or data requests."""
import csv
import hashlib
import io
import json
import os
import tempfile
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
VERSION = json.loads((ROOT/'src'/'manifest.json').read_text(encoding='utf-8-sig'))['version']
PROFILE = 'https://github.com/EXIST-D'
GBD = 'https://vizhub.healthdata.org/gbd-results/'
SAMPLE = '''
<!doctype html><meta charset="utf-8">
<div class="resizable-sider">
<select data-filter="Location"><option>China</option></select>
<select data-filter="Year"><option>2023</option></select>
<div class="action-controls"><button id="search" onclick="document.querySelector('.data-table').hidden=false">Search</button></div></div>
<div class="data-table" hidden>
<div class="ant-table-header"><table><thead><tr>
<th><strong>Cause</strong></th><th><strong>Value</strong></th>
<th><strong>Lower</strong></th><th><strong>Upper</strong></th>
<th class="ant-table-cell-scrollbar"></th></tr></thead></table></div>
<div class="ant-table-body"><table><tbody class="ant-table-tbody">
<tr class="ant-table-measure-row"><td></td></tr>
<tr class="ant-table-row" data-row-key="a"><td><span title="Test, 肺 &quot;A&quot;">Test, 肺…</span></td>
<td>−1,000.12</td><td>−1,001.00</td><td>0.00</td></tr></tbody></table></div>
<ul class="ant-pagination"><li class="ant-pagination-item ant-pagination-item-active">1</li>
<li class="ant-pagination-next ant-pagination-disabled"><button disabled>&gt;</button></li></ul></div>
'''
ACTIVATE = "url=>{const a=document.createElement('a');a.href=url;a.click()}"
DICTIONARY={
    'location':{'1234':['Mock country','模拟国家'],'21':['Mock twin A','同名区'],'22':['Mock twin B','同名区']},
    'cause':{'9001':['Example disease','测试疾病']},
    'age':{'200':['50-54 years','50-54岁']}
}


def metadata(route):
    column=1 if route.request.url.endswith('=zh') else 0
    payload={k:{code:{'name':names[column]} for code,names in values.items()} for k,values in DICTIONARY.items()}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'data':payload}))


def bilingual_page(zh):
    if zh:
        headers=['测量','指标','原因','地理位置','年龄','性别','年份','数值','上','降低']
        row=['伤残损失生命年','数量','测试疾病','模拟国家','50-54岁','女','2023','1,002.70','1,201.20','−0.15']
    else:
        headers=['Measure','Metric','Cause','Location','Age','Sex','Year','Value','Upper','Lower']
        row=['YLDs (Years Lived with Disability)','Number','Example disease','Mock country','50-54 years','Female','2023','1,002.70','1,201.20','−0.15']
    controls=''.join(f'<select multiple data-filter="{name}"><option selected>{val}</option></select>' for name,val in zip(headers[:7],row[:7]))
    head=''.join(f'<th>{name}</th>' for name in headers)
    cells=''.join(f'<td>{v}</td>' for v in row)
    return f"""<meta charset="utf-8"><div class="resizable-sider">{controls}
      <div class="action-controls"><button class="search">{'搜索' if zh else 'Search'}</button></div></div>
      <div class="data-table"><table><thead><tr>{head}</tr></thead>
      <tbody><tr class="ant-table-row">{cells}</tr></tbody></table>
      <ul class="ant-pagination"><li class="ant-pagination-item ant-pagination-item-active">1</li>
      <li class="ant-pagination-next ant-pagination-disabled">next</li></ul></div>"""


def channels(context,bookmarks=None):
    page=context.new_page()
    page.set_default_timeout(6500)
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html; charset=utf-8',
        body=bilingual_page('web=zh' in route.request.url)))
    page.route('**/php/metadata/**',metadata)
    for site in ['en','zh']:
        page.goto(GBD+'?web='+site)
        if not bookmarks:
            page.click('#choose')
            expect(page.locator('#planner')).to_be_visible(timeout=13000)
            preview=page.locator('#scope').inner_text()
            assert '测试疾病' in preview and '模拟国家' in preview and '50-54岁' in preview,preview
            assert page.locator('#choices input[value=YLDs]').is_checked()
            page.click('#close')
        for out in ['en','zh']:
            with page.expect_download() as dl:
                if bookmarks: page.evaluate(ACTIVATE,bookmarks[out])
                else:
                    page.click('#language [data-lang='+out+']')
                    page.click('#export')
            data=read(dl.value)
            assert data[1][-4:]==['2023','1002.70','1201.20','-0.15'], data
            if out=='en':
                assert data[0][-3:]==['Value','Upper','Lower'] and data[1][0].startswith('YLDs')
                assert data[1][1:6]==['Number','Example disease','Mock country','50-54 years','Female'],data
            else:
                assert data[0][-3:]==['估计值','上限','下限'] and data[1][0]=='伤残损失生命年'
                assert data[1][1:6]==['数量','测试疾病','模拟国家','50-54岁','女'],data
            with ZipFile(dl.value.path()) as z:
                text=z.read('筛选条件.txt').decode('utf-8-sig')
                assert '中文筛选条件' in text and '测试疾病' in text and '模拟国家' in text
    # A row outside the selected location must never be exported, even for a one-click job.
    page.evaluate("document.querySelector('tbody td:nth-child(4)').textContent='同名区'")
    if bookmarks: page.evaluate(ACTIVATE,bookmarks['en'])
    else: page.click('#export')
    expect(page.locator('#log')).to_contain_text('超出本批范围')
    # Test ambiguous translation separately, with the actual selected location matching the row.
    page.evaluate("document.querySelector('[data-filter=地理位置] option').textContent='同名区'")
    if not bookmarks:
        page.click('#choose')
        page.click('#planner [data-lang=en]')
        expect(page.locator('#ambiguous')).to_contain_text('同名区')
        page.click('#planner [data-lang=zh]')
        expect(page.locator('#ambiguous')).to_be_hidden()
        page.click('#close')
    with page.expect_download() as dl:
        if bookmarks: page.evaluate(ACTIVATE,bookmarks['en'])
        else:
            page.click('#language [data-lang=en]')
            page.click('#export')
    with ZipFile(dl.value.path()) as z:
        assert 'GBD_网页原文.csv' in z.namelist() and 'GBD.csv' not in z.namelist()
    print('PASS', 'bookmarks' if bookmarks else 'extension','EN/ZH websites -> EN/ZH files, Chinese summaries, ambiguous name detection')
    page.close()
ANT = '''
<meta charset="utf-8"><div class="resizable-sider">
<div><div>Measure</div><div class="ant-select" aria-label="Select one or more measures.">
<div class="ant-select-selector"><input role="combobox"><span id="tags"></span></div>
<div class="ant-select-dropdown" hidden></div></div></div>
<div><div>Year</div><div class="ant-select"><span class="ant-tag">2023</span></div></div>
<div class="action-controls"><div class="ant-alert ant-alert-warning">Unable to display search results. Select fewer options or use the Download button.</div>
<button id="search">Search</button></div></div>
<div id="result"></div>
<script>
const names=['Deaths','DALYs','YLDs','YLLs','Prevalence','Incidence','Maternal mortality ratio'];
const selected=new Set(names), menu=document.querySelector('.ant-select-dropdown');
const log=[],btn=document.querySelector('#search');
function render(){
 const values=[...selected];
 document.querySelector('#tags').innerHTML=values.slice(0,4).map(v=>'<span class="ant-tag">'+v+'</span>').join('');
 if(values.length>4){
   const rest=document.createElement('span');
   rest.className='trigger';rest.role='menu';
   rest.innerHTML='<span>+'+(values.length-4)+' more</span>';
   rest.firstChild.onmouseover=()=>{
     const pop=document.createElement('div');
     pop.className='omitted-values-container';
     pop.innerHTML=values.slice(4).map(v=>'<div class="omitted-value">'+v+'</div>').join('');
     document.body.append(pop);
   };
   rest.firstChild.onmouseout=()=>document.querySelector('.omitted-values-container')?.remove();
   document.querySelector('#tags').append(rest);
 }
 btn.disabled=values.length>3;
 document.querySelector('.ant-alert').hidden=!btn.disabled;
 menu.innerHTML='';
 for(const n of names){
   const opt=document.createElement('div');
   opt.className='ant-select-item-option'+(selected.has(n)?' ant-select-item-option-selected':'');
   opt.textContent=n;
   opt.onclick=()=>{if(selected.has(n))selected.delete(n);else selected.add(n);render()};
   menu.append(opt);
 }
}
document.querySelector('.ant-select-selector').onmousedown=()=>menu.hidden=false;
document.body.addEventListener('mousedown',e=>{if(e.target===document.body)menu.hidden=true});
btn.onclick=()=>{
  const pending=[...selected];log.push(pending);
  btn.classList.add('ant-btn-loading');
  setTimeout(()=>{
    document.querySelector('#result').innerHTML='<div class="data-table"><table><thead><tr><th>Measure</th><th>Value</th><th>Upper</th><th>Lower</th></tr></thead><tbody>'+
    pending.map(n=>'<tr class="ant-table-row"><td>'+n+'</td><td>5</td><td>6</td><td>4</td></tr>').join('')+
    '</tbody></table><ul class="ant-pagination"><li class="ant-pagination-item ant-pagination-item-active">1</li><li class="ant-pagination-next ant-pagination-disabled">next</li></ul></div>';
    btn.classList.remove('ant-btn-loading');
  },500);
};
render();
</script>'''


def read(download):
    with ZipFile(download.path()) as z:
        assert z.testzip() is None
        assert '筛选条件.txt' in z.namelist()
        data = z.read('GBD.csv')
    assert data.startswith(b'\xef\xbb\xbf')
    return list(csv.reader(io.StringIO(data.decode('utf-8-sig'))))


def fixture(page):
    page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html; charset=utf-8',body=SAMPLE))
    page.goto(GBD)
    page.set_default_timeout(5000)


def check_links(group):
    expect(group.locator('a')).to_have_count(2)
    for selector, label, url in [('.author-profile', 'EXIST-D', PROFILE),
                                 ('.project-repo', 'GitHub 仓库', PROFILE+'/GBD-Helper')]:
        link = group.locator(selector)
        expect(link).to_be_visible()
        expect(link).to_contain_text(label)
        expect(link).to_have_attribute('href',url)
        expect(link).to_have_attribute('target','_blank')
        assert {'noopener','noreferrer'} <= set(link.get_attribute('rel').split())


def check_license(page, selector):
    with page.context.expect_page(timeout=8000) as opened:
        page.locator(selector).click()
    license_page = opened.value
    try:
        license_page.wait_for_load_state()
        assert license_page.url.endswith('/license.html')
        assert license_page.evaluate('document.characterSet') == 'UTF-8'
        expected = (ROOT/'LICENSE').read_text(encoding='utf-8-sig').splitlines()
        assert license_page.locator('article > *').all_text_contents()==[s for s in expected if s.strip()]
        check_links(license_page.locator('header .author-links'))
        license_page.set_viewport_size({'width': 360, 'height': 650})
        assert license_page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    finally:
        license_page.close()
    print('PASS local UTF-8 license matches full license text, narrow layout, two distinct GitHub links')


def guide_test(page,root):
    check_links(page.locator('footer .author-links'))
    check_license(page, 'footer a[href="extension/license.html"]')
    page.set_viewport_size({'width':375,'height':690})
    page.emulate_media(color_scheme='dark',reduced_motion='reduce')
    page.click('#help')
    expect(page.locator('#address')).to_have_text('chrome://extensions/')
    expect(page.locator('#update')).to_contain_text(VERSION)
    page.click('#other')
    expect(page.locator('#address')).to_have_text('edge://extensions/')
    page.click('[data-mode=install]')
    expect(page.locator('#install')).to_be_visible()
    expect(page.locator('#update')).to_be_hidden()
    assert Path(page.locator('#directory').inner_text())==root/'extension'
    page.keyboard.press('Escape')
    page.click('#choose')
    expect(page.locator('#count')).to_contain_text('已选 2 项')
    page.click('#all')
    expect(page.locator('#count')).to_contain_text('预计 4 批')
    expect(page.locator('#plan span')).to_have_count(4)
    expect(page.locator('#start')).to_be_in_viewport()
    assert page.locator('#planner').evaluate('e=>e.scrollWidth<=e.clientWidth')
    page.click('#all')
    expect(page.locator('#start')).to_be_disabled()
    page.keyboard.press('Escape')
    expect(page.locator('#planner')).not_to_be_visible()
    page.emulate_media(color_scheme='light',reduced_motion='no-preference')
    print('PASS update and install guide, keyboard close, dark mobile layout, batch preview')


def chrome_test(browser,root):
    page = browser.new_page()
    page.set_default_timeout(9000)
    errors, downloads = [], []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('download',lambda d:downloads.append(d))
    page.goto((root/'打开使用.html').as_uri())
    guide_test(page,root)
    for width in (375,768,1440):
        page.set_viewport_size({'width':width,'height':900})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    bookmark = page.get_attribute('#bookmark','href')
    zh_bookmark=page.get_attribute('#bookmarkZh','href')
    assert bookmark.startswith('javascript:')
    assert page.locator('input:visible,form:visible').count()==0
    assert page.locator('#export').inner_text()=='批量下载'
    page.click('li.ant-pagination-item:has-text("29")')
    with page.expect_download() as event:
        page.click('#export')
    rows = read(event.value)
    assert len(rows)==2857 and rows[0][-3:]==['Value','Upper','Lower']
    assert len(set(tuple(row[:7]) for row in rows[1:]))==2856
    assert rows[1][2]=='Example, synthetic' and rows[-1][6]=='2023'
    for i,row in enumerate(rows[1:]):
        v=1080+i*.25
        assert row[-3:]==[f'{v:.2f}',f'{v+12:.2f}',f'{v-10:.2f}']
    print('PASS 29 pages / 2856 unique rows / estimates and intervals / BOM')
    page.click('#language [data-lang=zh]')
    page.click('#export')
    page.evaluate("""()=>{const box=document.createElement('div');box.className='ant-modal';
        box.innerHTML='Verifying your request <button id="manual">Manual verification simulation</button>';
        box.querySelector('button').onclick=()=>box.remove();document.body.prepend(box)}""")
    expect(page.locator('#log')).to_contain_text('已暂停')
    page.wait_for_timeout(700)
    assert len(downloads)==1 and page.locator('#manual').is_visible()
    with page.expect_download() as event:
        page.click('#manual')
    translated=read(event.value)
    assert len(rows)==len(translated)
    assert all(x[-4:]==y[-4:] for x,y in zip(rows[1:],translated[1:]))
    assert translated[1][2]=='示例病因（模拟）'
    print('PASS manual verification pause/resume / EN vs ZH 2856 rows')
    page.click('#export')
    page.click('#export')
    expect(page.locator('#log')).to_contain_text('停止')
    page.reload()
    page.evaluate("()=>{const t=document.querySelector('tbody');t.rows[1].innerHTML=t.rows[0].innerHTML}")
    page.click('#export')
    expect(page.locator('#log')).to_contain_text('重复')
    assert len(downloads)==2
    print('PASS cancel / duplicate rows / no partial output')
    page.reload()
    page.click('#choose')
    page.click('#all')
    assert page.locator('#choices input:checked').count()==7
    with page.expect_download(timeout=25000) as output:
        page.click('#start')
    merged=read(output.value)
    assert len(merged)==9045 and len({tuple(row[:7]) for row in merged[1:]})==9044
    with ZipFile(output.value.path()) as z:
        notes=z.read('筛选条件.txt').decode('utf-8-sig')
        assert 'Metric　Rate' in notes and 'Sex　Female' in notes and 'Year　1990–2023' in notes
        assert len(z.namelist())==6
        assert [n.split('_',1)[1] for n in z.namelist()[2:]]==['Deaths_YLDs.csv','YLLs_Prevalence.csv','DALYs_Incidence.csv','MMR.csv']
        batches=[list(csv.reader(io.StringIO(z.read(k).decode('utf-8-sig'))))[1:] for k in z.namelist()[2:]]
        assert merged[1:]==sum(batches,[])
    assert page.evaluate('selected()')==['Deaths','YLDs']
    print('PASS 7 measures / 4 batches / 9044 merged rows / filters / MMR / restoration')
    page.reload()
    page.evaluate("""() => {
      measure.onchange=()=>{search.disabled=selected().length>1;document.querySelector('#warning').hidden=!search.disabled};
      measure.onchange()
    }""")
    with page.expect_download(timeout=18000) as event:
        page.click('#export')
    with ZipFile(event.value.path()) as z:
        assert 'batches/01_Deaths.csv' in z.namelist() and 'batches/02_YLDs.csv' in z.namelist()
        assert '逐项搜索' in z.read('筛选条件.txt').decode('utf-8-sig')
    print('PASS oversized group retried as single measures')
    page.reload()
    page.evaluate("""()=>measure.addEventListener('change',()=>{
        if(selected().includes('YLLs')) document.querySelector('[data-filter=Location]').innerHTML='<option>Wrong area</option>'
    })""")
    page.click('#choose')
    page.click('#all')
    with page.expect_download(timeout=15000) as result:
        page.click('#start')
    with ZipFile(result.value.path()) as z:
        assert 'GBD_部分结果.csv' in z.namelist() and 'GBD.csv' not in z.namelist()
        assert '官网改变了 Location' in z.read('筛选条件.txt').decode('utf-8-sig')
    print('PASS changed scope stops and labels partial results')
    fixture(page)
    page.evaluate(ACTIVATE,bookmark)
    expect(page.locator('#log')).to_contain_text('Search')
    page.click('#search')
    for _ in range(2):
        with page.expect_download() as event:
            page.evaluate(ACTIVATE,bookmark)
        assert read(event.value)[1]==['Test, 肺 "A"','-1000.12','-1001.00','0.00']
    page.evaluate("""()=>document.querySelector('.ant-pagination').insertAdjacentHTML('beforeend','<li class="ant-pagination-total-text">共 12 条</li>')""")
    page.evaluate(ACTIVATE,bookmark)
    expect(page.locator('#log')).to_contain_text('网页标注 12 行')
    page.evaluate("""()=>document.body.insertAdjacentHTML('beforeend','<div class="ant-alert-error">You have reached your download limit for this GBD release.</div>')""")
    page.evaluate(ACTIVATE,bookmark)
    expect(page.locator('#log')).to_contain_text('额度')
    assert not errors and len(downloads)==7, (errors,len(downloads))
    assert page.evaluate('localStorage.length')==0
    print('PASS bookmark one click / repeated export / split headers / quotes / quota and total checks')
    channels(browser,{'en':bookmark,'zh':zh_bookmark})
    page.close()


def toolbar_test(context,ext):
    # Open our packaged popup in a background tab. Keep the fixture active so
    # tabs.query, content-script messages and downloads all use the real APIs.
    encoding='utf-16-le' if os.name=='nt' else 'utf8'
    digest=hashlib.sha256(ext.encode(encoding)).hexdigest()[:32]
    appid=''.join(chr(ord('a')+int(n,16)) for n in digest)
    def popup(target):
        ui=context.new_page()
        ui.set_default_timeout(5000)
        target.bring_to_front()
        ui.goto('chrome-extension://'+appid+'/popup.html')
        return ui
    site=context.new_page()
    ui=popup(site)
    expect(ui.locator('#intro')).to_be_visible()
    expect(ui.locator('a.primary')).to_have_attribute('href',GBD)
    manifest=ui.evaluate('chrome.runtime.getManifest()')
    assert manifest['version']==VERSION
    assert manifest['homepage_url']==PROFILE
    check_links(ui.locator('header .author-links'))
    check_license(ui, '#notice a[href="license.html"]')
    assert not ui.evaluate('chrome.runtime.getManifest().permissions || []')
    ui.close()
    site.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html; charset=utf-8',body=bilingual_page(False)))
    site.route('**/php/metadata/**',metadata)
    site.goto(GBD)
    expect(site.locator('#export')).to_be_visible()
    check_links(site.locator('.author-links'))
    ui=popup(site)
    check_links(ui.locator('header .author-links'))
    ui.click('#resume')
    expect(site.locator('#recovery')).to_be_visible()
    site.keyboard.press('Escape')
    ui=popup(site)
    ui.click('[data-lang=zh]')
    ui.click('#choose')
    expect(site.locator('#planner')).to_be_visible()
    expect(site.locator('#planner [data-lang=zh]')).to_have_attribute('aria-pressed','true')
    site.keyboard.press('Escape')
    ui=popup(site)
    expect(ui.locator('[data-lang=zh]')).to_have_attribute('aria-pressed','true')
    with site.expect_download(timeout=10000) as download:
        ui.click('#export')
    rows=read(download.value)
    assert rows[0][-3:]==['估计值','上限','下限'] and rows[1][2]=='测试疾病'
    site.close()
    print('PASS Edge toolbar -> planner, page language sync, Chinese CSV without extra permissions')


def edge_test(pw,root,tmp):
    ext = str(root/'extension')
    context = pw.chromium.launch_persistent_context(tmp/'profile',channel='msedge',headless=True,
        args=['--disable-extensions-except='+ext,'--load-extension='+ext],downloads_path=tmp/'out')
    try:
        page = context.new_page()
        fixture(page)
        expect(page.locator('#export')).to_be_attached()
        expect(page.locator('#export')).to_be_hidden()
        expect(page.locator('.author-links')).to_be_hidden()
        page.click('#search')
        expect(page.locator('.action-controls #export')).to_be_visible()
        with page.expect_download() as event:
            page.click('#export')
        assert read(event.value)[1][-3:]==['-1000.12','-1001.00','0.00']
        assert page.evaluate('localStorage.length')==0
        print('PASS Edge unpacked extension: search -> one click -> CSV')
        page.unroute('**/*')
        page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html; charset=utf-8',body=ANT))
        page.goto(GBD)
        expect(page.locator('#search')).to_be_disabled()
        expect(page.locator('#choose')).to_be_visible()
        page.click('#choose')
        expect(page.locator('#choices input:checked')).to_have_count(7)
        with page.expect_download(timeout=28000) as output:
            page.click('#start')
        assert len(read(output.value))==8
        assert page.evaluate('log')==[['Deaths','YLDs'],['YLLs','Prevalence'],['DALYs','Incidence'],['Maternal mortality ratio']]
        assert page.evaluate('selected.size')==7
        print('PASS Edge extension: Ant-style hidden selections / disabled Search / 4 asynchronous searches / restoration')
        channels(context)
        toolbar_test(context,ext)
    finally:
        context.close()


if __name__=='__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as directory, sync_playwright() as pw:
        tmp = Path(directory)
        with ZipFile(ROOT/'GBD-Helper.zip') as package:
            assert package.testzip() is None
            package.extractall(tmp)
        root = tmp/'GBD-Helper'
        browser = pw.chromium.launch(channel='chrome',headless=True)
        try:
            chrome_test(browser,root)
        finally:
            browser.close()
        standalone = tmp/'standalone'
        with ZipFile(ROOT/f'GBD-Helper-extension-{VERSION}.zip') as package:
            assert package.testzip() is None
            assert set(package.namelist())=={'extension/'+p.name for p in (root/'extension').iterdir()}
            for name in package.namelist():
                assert package.read(name)==(root/name).read_bytes(),name
            fallback = package.read('extension/LICENSE.txt')
            assert fallback.startswith(b'\xef\xbb\xbf')
            assert fallback.decode('utf-8-sig') == (ROOT/'LICENSE').read_text(encoding='utf-8-sig')
            package.extractall(standalone)
        edge_test(pw,standalone,tmp)
