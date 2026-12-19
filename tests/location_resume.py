"""Edge tests for virtualized namesakes and the age preset.

Optional arguments: public metadata directory, then an unfinished English
all-country ZIP. All requests are intercepted, synthetic results are temporary.
"""
import json
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from recovery import ROOT, URL, download, preview


PAGE = """<!doctype html><meta charset="utf-8">
<vizhub-template release-text="GBD 2023"></vizhub-template>
<div class="resizable-sider"><div id="fields"></div>
<div class="action-controls"><button id="go">Search</button></div></div>
<div class="ant-select-dropdown" id="menu" hidden></div><div id="result"></div>
<script>
const source=FILTERS_JSON, ids=LOCATION_JSON, track=[], selected=[], changes=[], ageQueries=[];
const menu=document.querySelector('#menu'), fields=document.querySelector('#fields');
let input, tags;
function render() {
  tags.replaceChildren();
  for(const id of selected.slice(0,4)){
    const tag=document.createElement('span');
    tag.className='ant-tag';tag.setAttribute('value',id);tag.textContent=ids[id];
    tags.append(tag);
  }
  if(selected.length>4){
    const more=document.createElement('span');
    more.className='trigger';more.textContent='+'+(selected.length-4)+' more';
    let pop;
    more.onmouseover=()=>{
      pop=document.createElement('div');pop.className='omitted-values-container';
      for(const id of selected.slice(4)){
        const tag=document.createElement('span');
        tag.className='omitted-value';tag.textContent=ids[id];pop.append(tag);
      }
      document.body.append(pop);
    };
    more.onmouseout=()=>pop?.remove();
    tags.append(more);
  }
  go.disabled=!selected.length;
  menu.replaceChildren();
  if(!input.value) return;
  // Only one exact match has a DOM node in this virtual window. The other
  // Niger has the same label, a different parent and no visible data-ID.
  for(const [id,name] of Object.entries(ids)){
    if(!name.startsWith(input.value) || id==='25344') continue;
    const row=document.createElement('div');
    row.className='ant-select-tree-treenode';
    row.innerHTML='<span class="ant-select-tree-indent-unit"></span>'.repeat(3);
    const box=document.createElement('span'), title=document.createElement('span');
    box.className='ant-select-tree-checkbox'+(selected.includes(id)?' ant-select-tree-checkbox-checked':'');
    title.className='ant-select-tree-title';title.textContent=name;
    box.onclick=()=>{
      const target=window.wrong && id==='213'?'25344':id;
      const i=selected.indexOf(target);
      if (i<0) selected.push(target); else selected.splice(i,1);
      changes.push(selected.slice());render();
    };
    row.append(box,title);menu.append(row);
  }
}
for(const [k,values] of Object.entries(source)){
  const el=document.createElement(k==='Location'?'div':k==='Total percentage change'?'button':'select');
  el.dataset.filter=k;
  if(k==='Location'){
    el.className='ant-select';
    el.innerHTML='<div class="ant-select-selector"><span class="tags"></span><input role="combobox" aria-controls="menu" aria-expanded="false"></div>';
    input=el.querySelector('input');tags=el.querySelector('.tags');
    el.onmousedown=()=>{menu.hidden=false;input.setAttribute('aria-expanded','true');render()};
    input.oninput=render;
    document.body.addEventListener('mousedown',e=>{
      if(e.target===document.body){menu.hidden=true;input.setAttribute('aria-expanded','false')}
    });
  } else if(el.tagName==='BUTTON'){
    el.setAttribute('role','switch');el.textContent=k;
  } else {
    el.multiple=true;
    for(const v of values) el.add(new Option(v,v,true,true));
  }
  fields.append(el);
}
render();
go.onclick=()=>{
  track.push(selected.slice());
  const ages=[...document.querySelector('[data-filter=Age]').selectedOptions].map(o=>o.text);
  ageQueries.push(ages);
  const headers=['Population Group','Measure','Metric','Cause','Location','Age','Sex','Year','Value','Upper','Lower'];
  const rows=ages.map((age,i)=>['All Population',source.Measure[i%2],source.Metric[i%3],
    source.Cause[0],ids[selected[i%selected.length]],age,source.Sex[i%3],source.Year[0],5,6,4]);
  result.innerHTML='<div class="data-table"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr class="ant-table-row">'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+
    '</tbody></table><ul class="ant-pagination"><li class="ant-pagination-item ant-pagination-item-active">1</li>'+
    '<li class="ant-pagination-next ant-pagination-disabled">next</li></ul></div>';
};
</script>"""


def setup(ctx, fields, ids, metadata=None):
    p = ctx.new_page()
    html = PAGE.replace('FILTERS_JSON', json.dumps(fields)).replace('LOCATION_JSON', json.dumps(ids))
    p.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=html))
    if metadata:
        p.route('**/php/metadata/**', lambda r: r.fulfill(path=metadata/('labels-'+r.request.url[-2:]+'.json')))
        p.route('**/php/hierarchy/**', lambda r: r.fulfill(path=metadata/'gbd-hierarchy.json'))
    else:
        def node(key, *children):
            return dict(id=key, children=list(children))
        tree = [node(1, node(166, node(199, node(213), node(214, node(25344)))))]
        names = {k: dict(id=int(k), name=v) for k, v in ids.items()}
        data = dict(location=names, cause={}, age={})
        p.route('**/php/metadata/**', lambda r: r.fulfill(json={'data': data}))
        p.route('**/php/hierarchy/**', lambda r: r.fulfill(json={'data': {'locations': tree, 'causes': []}}))
    p.goto(URL)
    return p


def quick(ctx):
    ids = {'213': 'Niger', '214': 'Nigeria', '25344': 'Niger'}
    for zh in (False, True):
        bands = (['5岁以下'] + [f'{i}-{i+4}岁' for i in range(5,95,5)] + ['>95岁'] if zh else
                 ['<5 years'] + [f'{i}-{i+4} years' for i in range(5,95,5)] + ['95+ years'])
        extras = ['全年龄','年龄标准化','0-6天','1-5个月','5-14岁','80岁以上'] if zh else [
            'All ages','Age-standardized','0-6 days','1-5 months','5-14 years','80+ years']
        fields = dict(Measure=['Deaths','DALYs'], Metric=['Number','Percent','Rate'], Cause=['All causes'],
                      Location=[], Age=extras+bands, Sex=['Male','Female','Both'], Year=['1990'])
        p = setup(ctx, fields, ids)
        p.click('#choose')
        p.click('[data-group=age]')
        p.click('#age5')
        assert p.locator('#choices input:checked').evaluate_all('els=>els.map(e=>e.value)') == bands
        expect(p.locator('#age5')).to_have_attribute('aria-pressed','true')
        p.locator('#choices input:checked').first.uncheck()
        expect(p.locator('#age5')).to_have_attribute('aria-pressed','false')
        p.click('#age5')
        p.click('[data-group=location]')
        p.get_by_role('button',name='国家和地区 2',exact=True).click()
        if zh:
            p.evaluate('window.wrong=true')
            p.click('#start')
            expect(p.locator('#log')).to_contain_text('ID 213',timeout=12000)
            assert not p.evaluate('track')
        else:
            with ZipFile(download(p,'#start')) as z:
                assert 'GBD.csv' in z.namelist()
            assert p.evaluate('track') == [['213','214']]
            assert p.evaluate('ageQueries') == [bands]
        assert not p.evaluate('go.disabled')
        p.close()
    print('PASS EN/ZH 20 age groups, virtual Niger, incorrect tag ID blocked before search')


def saved(ctx, metadata, path):
    with ZipFile(path) as z:
        state = json.loads(z.read('续传.json'))
        original = z.read('GBD_部分结果.csv')
    fields = {f['name']: f['values'] for f in state['request']}
    ids = {key: name for name,key in state['ids']}
    ids['25344'] = 'Niger'
    p = setup(ctx, fields, ids, metadata)
    p.click('#choose')
    p.click('[data-group=age]')
    expect(p.locator('#choices input:checked')).to_have_count(52)
    p.click('#age5')
    expect(p.locator('#optionCount')).to_have_text('20 / 52')
    age_labels=json.loads((metadata/'labels-en.json').read_bytes())['data']['age']
    expected=[age_labels[str(i)]['name'] for i in [1,*range(6,21),30,31,32,235]]
    assert p.locator('#choices input:checked').evaluate_all('els=>els.map(e=>e.value)')==expected
    p.click('#close')
    preview(p, path)
    expect(p.locator('#resumeStatus')).to_contain_text('待补 2 批')
    assert not p.evaluate('track')
    with ZipFile(download(p,'#continueRun',150000)) as result:
        assert result.testzip() is None
        assert 'GBD.csv' in result.namelist() and '续传.json' not in result.namelist()
        assert result.read('GBD.csv').startswith(original)
        assert len([n for n in result.namelist() if n.startswith('batches/')]) == len(state['parts'])+2
    track = p.evaluate('track')
    assert len(track)==2 and set(track[0])==set(map(str,range(205,215))) and set(track[1])==set(map(str,range(215,219)))
    assert p.evaluate('ageQueries') == [fields['Age']]*2
    assert all(p.evaluate('changes')) and not p.evaluate('go.disabled')
    print('PASS saved ZIP: original CSV unchanged, exactly two simulated searches, Location never emptied')
    p.close()


if __name__=='__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as pw:
        version=json.loads((ROOT/'src'/'manifest.json').read_bytes())['version']
        with ZipFile(ROOT/f'GBD-Helper-extension-{version}.zip') as z:
            z.extractall(folder)
        ext=str(Path(folder)/'extension')
        ctx=pw.chromium.launch_persistent_context(Path(folder)/'profile',channel='msedge',headless=True,
            args=['--disable-extensions-except='+ext,'--load-extension='+ext])
        try:
            if len(sys.argv)>2:
                saved(ctx, Path(sys.argv[1]), Path(sys.argv[2]))
            else:
                quick(ctx)
        finally:
            ctx.close()
