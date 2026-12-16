"""Edge recovery tests. All pages and queries are served by local fixtures.
Optional arguments: directory of public metadata, path of a legacy sample ZIP.
No test records are written to a user's downloads folder.
"""
import csv
import io
import json
import re
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect
from ant_groups import URL, ROOT

PAGE="""<!doctype html><meta charset="utf-8">
<vizhub-template release-text="GBD 2023"></vizhub-template>
<div class="resizable-sider"><div id="fields"></div>
<div class="action-controls"><button id="go">搜索</button></div></div>
<div id="result"></div>
<script>
const source=FILTERS_JSON, big=!!source['年龄'];
const track=[];
for(const [k,values] of Object.entries(source)){
 const el=document.createElement(k==='总百分比变化'?'button':'select');
 el.dataset.filter=k;
 if(el.tagName==='BUTTON'){el.setAttribute('role','switch');el.textContent=k;}
 else{
   el.multiple=true;
   for(const v of values) el.add(new Option(v,v,true,true));
 }
 fields.append(el);
}
go.onclick=()=>{
 const q=Object.fromEntries([...document.querySelectorAll('select')].map(el=>[el.dataset.filter,[...el.selectedOptions].map(o=>o.text)]));
 track.push(q);
 if(window.outage===track.length){result.innerHTML='<div class="ant-alert-error">模拟中断</div>';return;}
 const headers=big?['人口组','测量','指标','原因','地理位置','年龄','性别','年份','数值','上限','下限']:['Measure','Location','Year','Value','Upper','Lower'];
 const rows=big?q['年龄'].map((age,i)=>['全部人群',q['测量'][i%2],q['指标'][i%3],q['原因'][i%3],q['地理位置'][i%3],age,q['性别'][i%3],q['年份'][0]]):
 q.Measure.map(m=>[m,'Global',q.Year[0]]);
 result.innerHTML='<div class="data-table"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(r=>'<tr class="ant-table-row">'+r.concat([5,6,4]).map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+
 '</tbody></table><ul class="ant-pagination"><li class="ant-pagination-item ant-pagination-item-active">1</li>'+
 '<li class="ant-pagination-next ant-pagination-disabled">next</li></ul></div>';
};
</script>"""

def setup(ctx,filters,metadata=None):
    p=ctx.new_page()
    p.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',
        body=PAGE.replace('FILTERS_JSON',json.dumps(filters))))
    if metadata:
        p.route('**/php/metadata/**',lambda r:r.fulfill(path=metadata/('labels-'+r.request.url[-2:]+'.json')))
        p.route('**/php/hierarchy/**',lambda r:r.fulfill(path=metadata/'gbd-hierarchy.json'))
    p.on('pageerror',lambda e:print('ERROR',e))
    p.goto(URL)
    return p

def preview(p,path=None):
    p.click('#resume')
    if path:
        p.locator('#resumeFile').set_input_files(path)
    else:
        p.locator('#savedRuns button').first.click()
    expect(p.locator('#resumeStatus')).to_have_text(re.compile('待补|无法续传'),timeout=120000)
    print(p.locator('#resumeStatus').inner_text(),p.locator('#resumeSummary').inner_text()[:180])
    assert p.locator('#continueRun').is_enabled()

def download(p,selector,timeout=30000):
    try:
        with p.expect_download(timeout=timeout) as saved:
            p.click(selector)
        print(saved.value.suggested_filename,p.locator('#log').inner_text()[:220])
        return saved.value.path()
    except Exception:
        print('ERROR',p.locator('#log').inner_text(),len(p.evaluate('track')))
        raise

def records(pack,name):
    return csv.reader(io.TextIOWrapper(pack.open(name),encoding='utf-8-sig',newline=''))

def legacy(ctx,metadata,path):
    with ZipFile(path) as pack:
        text=pack.read('筛选条件.txt').decode('utf-8-sig').replace('\r','')
        initial_rows=sum(1 for _ in records(pack,'GBD_部分结果.csv'))-1
    block=text.split('【计划筛选组合】\n')[1].split('\n\n')[0]
    filters={k:v.split(' | ') for k,v in (row.split('　',1) for row in block.splitlines())}
    filters['年份']=[str(y) for y in range(1980,2024)]
    p=setup(ctx,filters,metadata)
    preview(p,path)
    expect(p.locator('#resumeStatus')).to_contain_text(f'{initial_rows:,} 行。待补 66 批')
    expect(p.locator('#resumeSummary')).to_contain_text('原计划第 57 批')
    expect(p.locator('#resumeSummary')).to_contain_text('1992–2023 年，32 批')
    expect(p.locator('#resumeSummary')).to_contain_text('1990–2023 年，34 批')
    p.locator('#recovery').screenshot(path=metadata/'recovery62.png')
    pending=download(p,'#saveList')
    with pending.open(encoding='utf-8-sig') as fp:
        rows=list(csv.reader(fp))
        assert [int(r[0]) for r in rows[1:]]==list(range(57,89))+list(range(99,133))
    assert not p.evaluate('track')
    print('PASS legacy verification and exact 66 remaining requests')
    if '--preview' not in sys.argv:
        previous=[]
        if '--interrupt' in sys.argv:
            p.evaluate('window.outage=2')
            partial=download(p,'#continueRun',60000)
            with ZipFile(partial) as z:
                assert z.testzip() is None
                assert len(json.loads(z.read('续传.json'))['parts'])==57
                assert len(list(records(z,'待补批次.csv')))==66
            previous=p.evaluate('track.slice(0,1)')
            p.reload()
            preview(p,partial)
            expect(p.locator('#resumeStatus')).to_contain_text(f'{initial_rows+52:,} 行。待补 65 批')
            p.click('#closeRecovery')
            preview(p)
            expect(p.locator('#resumeStatus')).to_contain_text(f'{initial_rows+52:,} 行。待补 65 批')
            print('PASS legacy task interrupted again, checkpoint verified via ZIP and local database')
        result=download(p,'#continueRun',275000)
        reqs=previous+p.evaluate('track')
        expected=[(measures,[str(y)]) for measures,start in [(['YLLs','Prevalence'],1992),(['DALYs','Incidence'],1990)] for y in range(start,2024)]
        assert [(r['测量'],r['年份']) for r in reqs]==expected,len(reqs)
        with ZipFile(result) as pack,ZipFile(path) as old:
            assert pack.testzip() is None
            assert pack.read('GBD.csv').startswith(old.read('GBD_部分结果.csv'))
            data=records(pack,'GBD.csv')
            assert len(next(data))==11
            assert sum(1 for r in data)==initial_rows+52*66
        print('PASS original CSV unchanged as prefix + 66 simulated batches merged')
    p.close()

def small(ctx,folder):
    p=setup(ctx,dict(Measure=['Deaths','YLDs','YLLs','Prevalence'],Location=['Global'],Year=['2023']))
    p.evaluate('window.outage=2')
    path=download(p,'#export')
    with ZipFile(path) as z:
        assert len(list(records(z,'GBD_部分结果.csv')))==3
        assert json.loads(z.read('续传.json'))['steps']=='d'
        assert len(list(records(z,'待补批次.csv')))==2
    for source in [None,path]:
        p.reload()
        preview(p,source)
        expect(p.locator('#resumeStatus')).to_contain_text('2 行。待补 1 批')
        result=download(p,'#continueRun')
        with ZipFile(result) as z:
            rows=list(records(z,'GBD.csv'))
            assert len(rows)==5 and len({r[0] for r in rows[1:]})==4,rows
        assert [q['Measure'] for q in p.evaluate('track')]==[['YLLs','Prevalence']]
        print('PASS local storage' if not source else 'PASS ZIP import','and one-batch resume after reload')
    # A corrupted payload must not enable any search, even if the JSON is intact.
    bad=bytearray(path.read_bytes())
    i=bad.index(b'"Deaths"')
    bad[i+1]^=1
    broken=Path(folder)/'broken.zip'
    broken.write_bytes(bad)
    p.reload()
    p.click('#resume')
    p.locator('#resumeFile').set_input_files(broken)
    expect(p.locator('#resumeStatus')).to_contain_text('校验失败')
    expect(p.locator('#continueRun')).to_be_disabled()
    assert not p.evaluate('track')
    print('PASS damaged CSV rejected before search')
    p.close()

def crash(ctx):
    filters=dict(Measure=['Deaths','YLDs','YLLs','Prevalence'],Location=['Global'],Year=['2023'])
    p=setup(ctx,filters)
    p.evaluate("""() => {
        const m=document.querySelector('select');
        const note=document.createElement('div');
        note.className='ant-alert-warning';
        note.textContent='Unable to display search results. Select fewer options';
        document.body.append(note);
        m.onchange=()=>note.hidden=m.selectedOptions.length!==2 || m.value!=='Deaths';
        const real=go.onclick;
        go.onclick=()=>{ if(track.length===1){track.push('hang');result.replaceChildren();} else real(); };
    }""")
    p.click('#export')
    p.wait_for_function("track.includes('hang')",timeout=12000)
    assert p.evaluate('track[0].Measure')==['Deaths']
    p.close()
    p=setup(ctx,filters)
    preview(p)
    expect(p.locator('#resumeStatus')).to_contain_text('1 行。待补 2 批')
    result=download(p,'#continueRun')
    assert [q['Measure'] for q in p.evaluate('track')]==[['YLDs'],['YLLs','Prevalence']]
    with ZipFile(result) as z:
        rows=list(records(z,'GBD.csv'))
        assert len(rows)==5 and [r[0] for r in rows[1:]]==filters['Measure']
    print('PASS close tab without ZIP, reopen and recover after automatic split')
    p.close()

def stalled_page(ctx):
    filters=dict(Measure=['Deaths','YLDs','YLLs','Prevalence'],Location=['Global'],Year=['2023'])
    p=setup(ctx,filters)
    p.evaluate("""() => {
        const real=go.onclick;
        go.onclick=()=>{
          real();
          if(track.length!==1)return;
          const next=document.querySelector('.ant-pagination-next');
          next.classList.remove('ant-pagination-disabled');
          next.insertAdjacentHTML('beforebegin','<li class="ant-pagination-item">2</li>');
        };
    }""")
    result=download(p,'#export',36000)
    with ZipFile(result) as z:
        assert len(list(records(z,'GBD.csv')))==5
        notes=z.read('筛选条件.txt').decode('utf-8-sig')
        assert '第 2 页等待超时' in notes and '仍显示上一页内容' in notes and '整批重试一次' in notes
    assert [q['Measure'] for q in p.evaluate('track')]==[['Deaths','YLDs']]*2+[['YLLs','Prevalence']]
    print('PASS stuck page detected, whole batch retried once, no duplicate rows')
    p.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder,sync_playwright() as pw:
        with ZipFile(ROOT/'GBD-Helper.zip') as z:z.extractall(folder)
        ext=str(Path(folder)/'GBD-Helper'/'extension')
        ctx=pw.chromium.launch_persistent_context(Path(folder)/'profile',channel='msedge',headless=True,
            args=['--disable-extensions-except='+ext,'--load-extension='+ext])
        try:
            if len(sys.argv)>2:legacy(ctx,Path(sys.argv[1]),Path(sys.argv[2]))
            else:
                small(ctx,folder)
                crash(ctx)
                stalled_page(ctx)
        finally:ctx.close()
