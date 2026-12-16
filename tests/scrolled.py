"""Edge regression for a clipped, oversized Chinese GBD selection.

Pass a directory containing labels-en.json, labels-zh.json, gbd-hierarchy.json
to also validate a locally saved public taxonomy. No site data requests.
"""
import io
import csv
import json
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect
from ant_groups import URL, ROOT


def fixtures():
    if len(sys.argv)>1:
        folder=Path(sys.argv[1])
        def read(name):
            return json.loads((folder/name).read_bytes())['data']
        return read('labels-en.json'),read('labels-zh.json'),read('gbd-hierarchy.json')
    def node(key,*children):
        return dict(id=key,children=list(children))
    tree={'locations':[node(1,node(4,node(5,node(6,node(901)),node(7))))],
          'causes':[node(294,node(409,node(410,node(414))))]}
    def labels(cn):
        def data(values):
            return {str(i):dict(id=i,name=zh if cn else en) for i,en,zh in values}
        return dict(location=data([(1,'Global','全球'),(4,'Region group','超级区域'),(5,'East Asia','东亚'),
                                   (6,'China','中国'),(7,'Other','其他'),(901,'Province','省份')]),
                    cause=data([(294,'All causes','所有原因'),(409,'Non-communicable diseases','非传染性疾病'),
                                (410,'Neoplasms','肿瘤'),(414,'Stomach cancer','胃癌')]),
                    age=data([(i,'Age '+str(i),str(i)+'岁') for i in range(1,53)]),
                    sex=data([(1,'Male','男'),(2,'Female','女'),(3,'Both','合计')]))
    return labels(False),labels(True),tree


PAGE="""<!doctype html><html lang=zh><meta charset="utf-8">
<style>
body{margin:0;font:14px sans-serif;background:#f5f6f7}
.resizable-sider{padding:20px;width:360px;background:white}
#selectors{height:145px;overflow:auto}
.filter{height:98px}.ant-select-selector{padding:4px;border:1px solid gray}
.ant-select input{width:14px}
.ant-tag{display:inline-block;padding:2px}
.ant-select-dropdown{position:fixed;left:400px;top:80px;height:180px;overflow:auto;background:white}
.omitted-values-container{position:fixed;left:600px;top:50px}
</style>
<div class="resizable-sider"><div id="selectors"></div>
<div class="action-controls"><div role="alert" class="ant-alert ant-alert-error">
Too many parameters selected to process within a reasonable time. Select fewer options in order to use the Download button.
</div><button id="go">搜索</button></div></div><div id="results"></div>
<script>
const allYears=Array.from({length:44},(_,i)=>String(1980+i));
const lists={'GBD 估计':['死亡或受伤原因'],'测量':['死亡','YLDs','YLLs','DALYs','患病率','发病率','孕产妇死亡比'],
 '指标':['数量','百分比','率'],'原因':['所有原因','胃癌'],'地理位置':['全球','中国'],
 '年龄':AGES_FIXTURE,'性别':['男','女','合计'],'年份':allYears};
const q=JSON.parse(JSON.stringify(lists));
q['年份']=allYears.slice(10);q['测量'].pop();
const track=[],opens=[],clip=[],selectors=document.querySelector('#selectors');
const go=document.querySelector('#go');
function update(){
  const big=q['测量'].length*q['年份'].length>4;
  document.querySelector('.ant-alert').hidden=!big;
  go.disabled=big;
}
for (const [k,options] of Object.entries(lists)){
 if(k==='年份')selectors.insertAdjacentHTML('beforeend','<div><span class=label-with-tooltip>总百分比变化</span><button role=switch aria-checked=false>切换</button></div>');
 const holder=document.createElement('div');
 holder.className='filter';
 holder.innerHTML='<div class=label-with-tooltip>'+k+'</div><div class="ant-select"><div class="ant-select-selector"><span class="tags"></span><input role=combobox aria-expanded=false></div></div>';
 selectors.append(holder);
 const input=holder.querySelector('input'), target=holder.querySelector('.ant-select-selector');
 input.id='rc_select_'+selectors.childElementCount;
 const menu=document.createElement('div');
 menu.className='ant-select-dropdown'; menu.hidden=true;
 document.body.append(menu);
 let timer, ignoreFirst=k==='年份';
 function paint(){
   const tags=holder.querySelector('.tags');
   tags.replaceChildren();
   for (const name of q[k].slice(0,4)){
     const span=document.createElement('span');
     span.className='ant-tag';span.textContent=name;tags.append(span);
     if(k==='年份' && q[k].length>4){
       const remove=document.createElement('i');
       remove.className='ant-tag-close-icon';
       remove.onclick=()=>{q[k]=q[k].filter(v=>v!==name);paint();update()};
       span.append(remove);
     }
   }
   if(q[k].length>4){
     const rest=document.createElement('span');
     rest.className='trigger';rest.role='menu';rest.textContent='+'+(q[k].length-4)+' more';tags.append(rest);
     let pop;
     rest.onmouseover=()=>{
       pop=document.createElement('div');pop.className='omitted-values-container';
       for(const name of q[k].slice(4)){
         const item=document.createElement('span');item.className='omitted-value';item.textContent=name;pop.append(item)
       }
       document.body.append(pop);
     };
     rest.onmouseout=()=>pop?.remove();
   }
   const owner=document.createElement('div');owner.id=input.id+'_list';menu.replaceChildren(owner);
   for (const name of options) {
     const el=document.createElement('div');
     el.className='ant-select-item-option'+(q[k].includes(name)?' ant-select-item-option-selected':'');
     el.textContent=name;
     el.onclick=()=>{
       const next=q[k].includes(name)?q[k].filter(v=>v!==name):[...q[k],name];
       if(next.length)q[k]=next;
       paint();update();
     };
     menu.append(el);
   }
 }
 function open(method){
   if(window.suppress?.includes(k)) return;
   const box=target.getBoundingClientRect(), side=selectors.getBoundingClientRect();
   if(box.top<side.top-1||box.bottom>side.bottom+1){clip.push(k);return}
   if(ignoreFirst){ignoreFirst=false;return}
   opens.push([k,method]);
   clearTimeout(timer);
   menu.hidden=false;
   menu.classList.remove('ant-slide-up-leave');
   input.setAttribute('aria-controls',input.id+'_list');
   input.setAttribute('aria-expanded','true');
 }
 target.onmousedown=()=>open('mouse');
 input.onkeydown=e=>{if(e.key==='ArrowDown')open('keyboard')};
 document.body.addEventListener('mousedown',e=>{
   if(e.target!==document.body||menu.hidden||input.getAttribute('aria-expanded')==='false')return;
   input.setAttribute('aria-expanded','false');menu.classList.add('ant-slide-up-leave');
   timer=setTimeout(()=>menu.hidden=true,180);
 });
 paint();
}
update();
go.onclick=()=>{
 const current=JSON.parse(JSON.stringify(q));
 track.push(current);
 go.classList.add('ant-btn-loading');
 setTimeout(()=>{
   const names=['测量','指标','原因','地理位置','年龄','性别','年份'];
   const rows=Array.from({length:52},(_,i)=>'<tr class="ant-table-row">'+names.map(k=>'<td>'+current[k][i%current[k].length]+'</td>').join('')+'<td>2</td><td>3</td><td>1</td></tr>').join('');
   document.querySelector('#results').innerHTML='<div class="data-table"><table><thead><tr>'+names.concat(['数值','上','降低']).map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table><ul class="ant-pagination"><li class="ant-pagination-item ant-pagination-item-active">1</li><li class="ant-pagination-next ant-pagination-disabled">next</li></ul></div>';
   go.classList.remove('ant-btn-loading')
 },100);
}
</script></html>"""


def check(ctx):
    en,zh,tree=fixtures()
    rules=zh.get('validAgesByBaseContextMeasure',{})
    ids=next(iter(rules.values()))['multi']['cause']['1']['ages'] if rules else range(1,53)
    ages=[zh['age'][str(i)] for i in ids if str(i) in zh['age']]
    ages=[v['name'] for v in sorted(ages,key=lambda v:v.get('sort',0))]
    assert len(ages)==52
    page=ctx.new_page()
    page.set_default_timeout(11000)
    page.set_viewport_size({'width':1150,'height':685})
    page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html; charset=utf-8',
        body=PAGE.replace('AGES_FIXTURE',json.dumps(ages))))
    page.route('**/php/metadata/**',lambda r:r.fulfill(json={'data':zh if r.request.url.endswith('=zh') else en}))
    page.route('**/php/hierarchy/**',lambda r:r.fulfill(json={'data':tree}))
    page.on('pageerror',lambda err:print('ERROR',err))
    page.goto(URL)
    page.click('#choose')
    expect(page.locator('#planner')).to_be_visible()
    expect(page.locator('#scope button:enabled')).to_have_count(9)
    for key,n in [('measure',7),('age',52),('sex',3),('year',44)]:
        page.click('[data-group='+key+']')
        expect(page.locator('#choices input')).to_have_count(n)
    expect(page.locator('#choices input:checked')).to_have_count(34)
    expect(page.locator('#count')).to_contain_text('51 批')
    assert page.evaluate("opens.some(([k,m])=>k==='年份'&&m==='keyboard')")
    assert not page.evaluate('clip')
    def shot(name):
        if len(sys.argv)>1:
            page.locator('#planner').screenshot(animations='disabled',path=Path(sys.argv[1])/('tree61-'+name+'.png'))
    shot('years')
    page.click('[data-group=cause]')
    page.fill('#query','stomach')
    expect(page.locator('#choices')).to_contain_text('胃癌')
    expect(page.locator('#choices')).to_contain_text('非传染性疾病')
    shot('cause')
    page.click('[data-group=location]')
    page.click('#levels button:first-of-type')
    expect(page.locator('#optionCount')).to_contain_text(('204' if len(sys.argv)>1 else '2')+' /')
    page.fill('#query','China')
    expect(page.locator('#choices input[data-ref="6"]')).to_be_checked()
    page.fill('#query','')
    page.click('[data-open="location#4"]')
    page.click('[data-open="location#5"]')
    shot('levels')
    page.fill('#query','China')
    shot('locations')
    page.fill('#query','')
    page.click('[data-branch="location#5"]')
    expect(page.locator('#choices input[data-ref="6"]')).not_to_be_checked()
    page.click('[data-group=cause]')
    page.fill('#query','stomach')
    expect(page.locator('#choices')).to_contain_text('胃癌')
    expect(page.locator('#choices')).to_contain_text('非传染性疾病')
    page.click('#close')
    page.click('#choose')
    expect(page.locator('#count')).to_contain_text('51 批')
    page.click('#planner [data-lang=zh]')
    page.click('#start')
    try:
        page.wait_for_function("track.length>=2",timeout=35000)
        searches=page.evaluate('track')
        assert searches[0]['年份']==['1990','1991'] and searches[1]['年份']==['1992','1993'],searches
        assert all(s['测量']==['死亡','YLDs'] and len(s['年龄'])==52 and len(s['性别'])==3 for s in searches[:2])
        assert not page.evaluate('clip')
        with page.expect_download() as saved:
            page.click('#export')
        with ZipFile(saved.value.path()) as z:
            assert 'GBD_部分结果.csv' in z.namelist()
            rows=list(csv.reader(io.TextIOWrapper(z.open('GBD_部分结果.csv'),encoding='utf-8-sig')))
            assert len(rows)>=53
    except Exception:
        print('ERROR',page.locator('#log').inner_text(),page.evaluate("({opens,clip,years:q['年份']})"))
        raise
    if len(sys.argv)>1:
        page.reload()
        page.evaluate("window.suppress=['年龄','性别','年份']")
        page.click('#choose')
        expect(page.locator('#planner')).to_be_visible(timeout=27500)
        for key,n in [('age',52),('sex',3),('year',44)]:
            page.click('[data-group='+key+']')
            expect(page.locator('#choices input')).to_have_count(n)
            expect(page.locator('#advice')).to_contain_text('词表')
        print('PASS unavailable Age/Sex/Year menus recover with official metadata, 52/3/44 choices')
    print('PASS 9 visible groups, clipped portal + retry, 52 ages, 34 years, 3 sexes, 51-batch plan, two searches, hierarchy, partial ZIP')
    page.close()


if __name__=='__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder,sync_playwright() as pw:
        with ZipFile(ROOT/'GBD-Helper.zip') as z:z.extractall(folder)
        ext=str(Path(folder)/'GBD-Helper'/'extension')
        ctx=pw.chromium.launch_persistent_context(Path(folder)/'profile',channel='msedge',headless=True,
            args=['--disable-extensions-except='+ext,'--load-extension='+ext])
        try:check(ctx)
        finally:ctx.close()
