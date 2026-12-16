const body=document.querySelector('#demo tbody');
const pageList=document.querySelector('#demo .ant-pagination');
const tableHead=document.querySelector('#demo thead');
const fmt=x=>x.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const measure=byId('measure'),search=byId('search');
const selected=(el=measure)=>Array.from(el.selectedOptions,o=>o.value);
const fill=(id,values,n=values.length)=>byId(id).replaceChildren(...values.map((v,i)=>new Option(v,v,false,i<n)));
const labels=['Deaths','YLDs','YLLs','Prevalence','DALYs','Incidence','MMR'];
const demoFields=['measure','metric','cause','area','age','sex','years'];
const demoAxes=()=>demoFields.map(id=>selected(byId(id)));
const countRows=axes=>axes.reduce((n,group)=>n*group.length,1);
const years=Array.from({length:34},(_,i)=>String(i+1990));
const ranges=['1990 - 2000','1990 - 2023','2000 - 2010','2010 - 2023','2020 - 2023'];
let result,percent;
function render(n){
  const headers=['Measure','Metric','Cause','Location','Age','Sex',...(percent?['Year start','Year end']:['Year']),'Value','Upper','Lower'];
  tableHead.innerHTML='<tr>'+headers.map(h=>'<th><strong>'+h+'</strong></th>').join('')+'</tr>';
  const count=countRows(result);
  const pages=Math.ceil(count/100);
  byId('rowcount').textContent=count.toLocaleString('en-US')+' 行 · '+pages+' 页';
  let html='';
  for(let i=100*(n-1);i<Math.min(n*100,count);i++){
    let offset=i;
    const values=[];
    for(const k of [0,5,4,3,2,1,6]){
      const axis=result[k];
      values[k]=axis[offset%axis.length];
      offset=Math.floor(offset/axis.length);
    }
    if(percent) values.push(...values.pop().split(' - '));
    const v=1080+i*0.25;
    values.push(fmt(v),fmt(v+12),fmt(v-10));
    const escape=v=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
    html+='<tr class="ant-table-row" data-row-key="'+i+'">'+values.map(x=>'<td><span title="'+escape(x)+'">'+escape(x)+'</span></td>').join('')+'</tr>';
  }
  body.innerHTML=html;
  document.querySelector('.scroll').scrollTop=0;
  pageList.innerHTML='';
  function pageButton(name, title, target, disabled=false, active=false) {
    const li=document.createElement('li');
    li.className=name+(active?' ant-pagination-item-active':'')+(disabled?' ant-pagination-disabled':'');
    if(disabled) li.setAttribute('aria-disabled','true');
    const button=document.createElement('button');
    button.type='button';
    button.textContent=title;
    button.disabled=disabled;
    if(active) button.setAttribute('aria-current','page');
    li.append(button);
    li.onclick=e=>{
      if(disabled) return;
      render(target);
      if (e.isTrusted && !e.detail) pageList.querySelector('[aria-current]').focus({preventScroll:true});
    };
    pageList.append(li);
  }
  pageButton('ant-pagination-prev','上一页',n-1,n===1);
  let last=0;
  for(let i=1;i<=pages;i++){
    if(i!==1&&i!==pages&&Math.abs(i-n)>2)continue;
    if(i>last+1) pageList.insertAdjacentHTML('beforeend','<li class="ellipsis" aria-hidden="true">…</li>');
    pageButton('ant-pagination-item',i,i,false,i===n);
    last=i;
  }
  pageButton('ant-pagination-next','下一页',n+1,n===pages);
  pageList.insertAdjacentHTML('beforeend','<li class="ant-pagination-options"><span class="ant-select-selection-item">100 行 / 页</span></li>');
}
function summary(){
  const active=demoAxes(),count=countRows(active);
  byId('chosenNames').textContent=active[0].join('、');
  byId('chosenArea').textContent=active[3].length+' 个模拟地区';
  const t=active[6];
  byId('chosenYears').textContent=t.length===34?'1990–2023':t.length>2?t.length+' 项':t.join('、');
  const excess=active[0].length>3 || count>10000;
  search.disabled=excess||!count;
  byId('warning').hidden=!excess;
}
function setYears(){
  const mode=byId('delta').checked;
  byId('years').dataset.filter=mode?'Year Range':'Year';
  fill('years',mode?ranges:years);
  summary();
}
measure.onchange=()=>{
  const mmr=selected().length===1 && selected()[0]==='MMR';
  if(!byId('metric').length || mmr!==(byId('sex').length===1)){
    fill('metric',mmr?['Rate']:['Rate','Number','Percent'],1);
    fill('sex',mmr?['Female']:['Male','Female','Both']);
  }
  summary();
};
byId('estimate').onchange=()=>{
  const all=byId('estimate').selectedIndex===1;
  fill('measure',all?['Deaths']:labels,all?1:2);
  fill('cause',all?['All causes']:['Example, synthetic',...Array.from({length:11},(_,i)=>'Example '+(i+2))],1);
  measure.onchange();
};
byId('delta').onchange=setYears;
for(const id of demoFields.slice(1)) byId(id).onchange=summary;
search.onclick=()=>{
  const pending=demoAxes(),mode=byId('delta').checked;
  search.classList.add('ant-btn-loading');
  setTimeout(()=>{
    result=pending;
    percent=mode;
    render(1);
    search.classList.remove('ant-btn-loading');
  },70);
};
fill('area',Array.from({length:7},(_,i)=>'Area '+(i+1)));
setYears();
byId('estimate').onchange();
result=demoAxes();
render(1);