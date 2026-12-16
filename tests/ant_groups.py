"""Simulated Ant Select, TreeSelect, toggle and one-measure display warnings."""
import io
import csv
import json
import tempfile
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
URL='https://vizhub.healthdata.org/gbd-results/'
MOCK="""<!doctype html><meta charset="utf-8">
<div class="resizable-sider">
<div id="selectors"></div>
<div class="action-controls"><div class="ant-alert-warning">Unable to display search results. Select fewer options or use the Download button.</div>
<button id="doSearch">Search</button></div></div>
<div id="data"></div>
<script>
const lists={
 'GBD Estimate':['Cause of death or injury','Risk factor'],Measure:['Deaths','YLLs'],Metric:['Rate'],
 Cause:['All causes','Test cause'],Location:['Japan','China'],Age:['All ages','Age-standardized'],Sex:['Female','Male','Both'],Year:['2021','2022']
};
const track=[],q={};
let delta=false;
const controls=document.querySelector('#selectors');
function update(){
 const tooMany=q.Location.length*q.Year.length>1;
 document.querySelector('.ant-alert-warning').hidden=!tooMany;
 document.querySelector('#doSearch').disabled=tooMany;
}
function paint(){
 controls.replaceChildren();
 for(const [key,options] of Object.entries(lists)){
   if(key==='Year'){
     const div=document.createElement('div');
     div.innerHTML='<span class="label-with-tooltip">Total percentage change</span><button role="switch" aria-checked="'+delta+'">Change</button>';
     div.querySelector('button').onclick=()=>{delta=!delta;paint()};
     controls.append(div);
   }
   const tree=['Cause','Location'].includes(key);
   if(!q[key])q[key]=key==='Year'?options.slice():[options[0]];
   const name=key==='Year'&&delta?'Year Range':key;
   const f=document.createElement('div');
   f.innerHTML='<div class="label-with-tooltip">'+name+'</div><div class="ant-select"><div class="ant-select-selector"><input role="combobox" aria-controls="menu-'+key.replaceAll(' ','')+'"><span class="tags"></span></div></div>';
   const field=f.querySelector('.ant-select-selector');
   const input=f.querySelector('input');
   const menu=document.createElement('div');
   menu.className='ant-select-dropdown';
   menu.id=input.getAttribute('aria-controls');
   menu.hidden=true;
   document.body.append(menu);
   function render(){
     const chosen=q[key];
     f.querySelector('.tags').innerHTML=chosen.map(x=>'<span class="ant-tag">'+x+'</span>').join('');
     menu.replaceChildren();
     for(const x of options){
       if(tree && input.value!==x) continue;
       const row=document.createElement('div');
       if(tree){
         row.className='ant-select-tree-treenode';
         row.innerHTML='<span class="ant-select-tree-checkbox '+(chosen.includes(x)?'ant-select-tree-checkbox-checked':'')+'"></span><span class="ant-select-tree-title">'+x+'</span>';
       }else{
         row.className='ant-select-item-option'+(chosen.includes(x)?' ant-select-item-option-selected':'');
         row.innerHTML='<div class="ant-select-item-option-content">'+x+'</div>';
       }
       const activate=()=>{
         q[key]=chosen.includes(x)?chosen.filter(y=>y!==x):[...chosen,x];
         render();
         update();
       };
       (tree?row.firstChild:row).onclick=activate;
       menu.append(row);
     }
   }
   let timer;
   input.setAttribute('aria-expanded','false');
   field.onmousedown=()=>{
     clearTimeout(timer);
     input.setAttribute('aria-expanded','true');
     menu.classList.remove('ant-slide-up-leave');
     menu.hidden=false;render()
   };
   input.oninput=render;
   document.body.addEventListener('mousedown',e=>{
     if(e.target!==document.body || input.getAttribute('aria-expanded')==='false') return;
     input.setAttribute('aria-expanded','false');
     menu.classList.add('ant-slide-up-leave');
     timer=setTimeout(()=>{menu.hidden=true},200)
   });
   render();
   controls.append(f);
 }
 update();
}
paint();
document.querySelector('#doSearch').onclick=e=>{
 const keys=['Measure','Metric','Cause','Location','Age','Sex','Year'];
 track.push(JSON.parse(JSON.stringify(q)));
 const td=q.Cause.map(cause=>'<tr class="ant-table-row">'+keys.map(k=>'<td>'+(k==='Cause'?cause:q[k][0])+'</td>').join('')+'<td>2</td><td>3</td><td>1</td></tr>').join('');
 const btn=e.target;
 btn.classList.add('ant-btn-loading');
 setTimeout(()=>{
   document.querySelector('#data').innerHTML='<div class="data-table"><table><thead><tr>'+keys.concat(['Value','Upper','Lower']).map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+td+'</tbody></table><ul class="ant-pagination"><li class="ant-pagination-item ant-pagination-item-active">1</li><li class="ant-pagination-next ant-pagination-disabled">next</li></ul></div>';
   btn.classList.remove('ant-btn-loading');
 },90)
};
</script>"""


def labels(route):
    zh=route.request.url.endswith('=zh')
    data={'cause':[['All causes','所有原因'],['Test cause','测试病因']],
          'location':[['Japan','日本'],['China','中国']],'age':[['All ages','全年龄']]}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'data':{
        k:{str(i):{'id':i,'name':v[int(zh)]} for i,v in enumerate(values,1)} for k,values in data.items()}}))


def check(context):
    page=context.new_page()
    page.set_default_timeout(7000)
    page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html; charset=utf-8',body=MOCK))
    page.route('**/php/metadata/**',labels)
    page.on('pageerror',lambda err:print('ERROR',err))
    page.goto(URL)
    page.click('#choose')
    expect(page.locator('#scope button:enabled')).to_have_count(9)
    expect(page.locator('#scope')).to_contain_text('日本')
    for key,n in [('measure',2),('sex',3),('year',2)]:
        page.click('[data-group='+key+']')
        expect(page.locator('#choices input')).to_have_count(n)
        assert 'Risk factor' not in page.locator('#choices').inner_text()
        assert 'Age-standardized' not in page.locator('#choices').inner_text()
    for key in ['cause','location']:
        page.click('[data-group='+key+']')
        page.click('#all')
        expect(page.locator('#choices input:checked')).to_have_count(2)
    page.click('#planner [data-lang=zh]')
    try:
        with page.expect_download(timeout=40000) as dl:
            page.click('#start')
    except Exception:
        print('Status',page.locator('#log').inner_text(), page.evaluate('q'), page.evaluate('track'))
        raise
    with ZipFile(dl.value.path()) as z:
        assert 'GBD.csv' in z.namelist(),z.read('筛选条件.txt').decode('utf-8-sig')
        rows=list(csv.reader(io.TextIOWrapper(z.open('GBD.csv'),encoding='utf-8-sig')))
        assert len(rows)==9,rows
        assert len(set(tuple(r[:7]) for r in rows[1:]))==8
        assert {r[3] for r in rows[1:]}=={'中国','日本'}
        assert {r[2] for r in rows[1:]}=={'测试病因','所有原因'}
        notes=z.read('筛选条件.txt').decode('utf-8-sig')
        assert '更小的分组' in notes
    assert len(page.evaluate('track'))==4
    assert page.evaluate('q.Location')==['Japan'] and page.evaluate('q.Cause')==['All causes']
    print('PASS Ant menus and searchable trees, one measure -> 2 years x 2 places, 4 searches and 8 rows')


if __name__=='__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as pw:
        with ZipFile(ROOT/'GBD-Helper.zip') as z:
            z.extractall(folder)
        ext=str(Path(folder)/'GBD-Helper'/'extension')
        ctx=pw.chromium.launch_persistent_context(Path(folder)/'test',channel='msedge',headless=True,
            args=['--disable-extensions-except='+ext,'--load-extension='+ext])
        try:
            check(ctx)
        finally:
            ctx.close()
