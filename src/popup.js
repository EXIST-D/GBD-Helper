'use strict';
const get=id=>document.getElementById(id);
let tabId, language='en';
function select(lang) {
  language=lang;
  for (const el of document.querySelectorAll('[data-lang]')) el.setAttribute('aria-pressed',String(el.dataset.lang===lang));
}
function show(state) {
  const wait=state.busy || state.preparing || state.open;
  const ready=!wait && (state.canPlan || state.canExport);
  get('intro').hidden=wait || ready;
  get('activity').hidden=!wait;
  get('active').hidden=!ready;
  get('stop').hidden=!state.busy;
  get('export').hidden=!state.canExport;
  get('choose').hidden=!state.canPlan;
  get('resume').hidden=!state.canPlan;
  get('note').hidden=!state.connected;
  get('note').textContent='请在当前官网页面登录、展开左栏并搜索。';
  get('intro').querySelector('a').hidden=!!state.connected;
  get('status').textContent=state.open?'请在网页的'+(state.recovering?'断点续传':'分批筛选')+'窗口中继续。':(state.status || '正在读取网页…');
  get('hint').textContent=wait ? '请保留当前标签页。如有验证，请在官网完成。' :
    ready ? '下载的 ZIP 中包含 CSV 和本次筛选条件。' :
    state.connected ? '搜索后再次打开本扩展即可下载。' : '已经打开官网？更新后请先刷新该标签页。';
  select(state.language || 'en');
}
let timer;
async function send(command='status') {
  clearTimeout(timer);
  try {
    if (tabId===undefined) {
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      tabId=tab.id;
    }
    const state=await chrome.tabs.sendMessage(tabId,{app:'gbd',command,language});
    if (state.ok) return window.close();
    show({...state,connected:true});
    if (state.busy || state.preparing || state.open) timer=setTimeout(()=>send(),900);
  } catch {
    show({});
    if (command!=='status') get('hint').textContent='未连接到当前页面，请刷新 GBD Results 后重试。';
  }
}
for (const el of document.querySelectorAll('[data-lang]')) el.onclick=()=>select(el.dataset.lang);
for (const [id,action] of [['export','export'],['choose','plan'],['resume','resume'],['stop','stop']]) {
  get(id).onclick=async e=>{
    if (!e.isTrusted) return;
    get(id).disabled=true;
    await send(action);
    get(id).disabled=false;
  };
}
send();
