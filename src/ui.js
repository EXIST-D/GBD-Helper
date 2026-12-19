const bookmark = !demo && !extension;
  const resume=$('#resume',ui);
  const caption = $('span',button);
  const choose = $('#choose',ui);
  const panel = $('#planner',ui);
  const start = $('#start',ui);
  const list = $('#choices',ui);
  const langBar=$('#language',ui);
  let outputLanguage=initialLanguage;
  function selectLanguage(lang) {
    if (busy) return;
    outputLanguage=lang;
    if (panel.open) preview();
    for (const el of all('[data-lang]',ui)) el.setAttribute('aria-pressed',String(el.dataset.lang===lang));
  }
  for (const el of all('[data-lang]',ui)) el.onclick=()=>selectLanguage(el.dataset.lang);
  selectLanguage(initialLanguage);
  const scope=$('#scope',ui),query=$('#query',ui),advice=$('#advice',ui);
  const toggleAll=$('#all',ui),sync=$('#sync',ui),budget=$('#budget',ui);
  let baseline=[],groups=new Map(),active='measure',shown=[],preparing=false;
  const make=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if (text!=null) el.textContent=text;
    if (cls) el.className=cls;
    return el;
  };
  const openRecovery=bookmark?null:setUpRecovery();
  const picked=g=>g.options.filter(o=>g.selected.has(o.id)).map(o=>o.value);
  const changed=g=>!matches(g.key,picked(g),g.original);
  // Choose a non-overlapping set from the options offered for this estimate.
  // The first and last GBD bands have special labels (<5 and 95+).
  function fiveYearGroups(options) {
    const byStart=new Map();
    for (const option of options) {
      for (const name of [option.en,option.zh,option.value]) {
        const s=norm(name).replace(/\s+/g,'').replace(/(?:years?|yrs?|岁)$/,'');
        let start;
        if (/^(?:<5|under5|5岁以下|不满5岁?)$/.test(s)) start=0;
        else if (/^(?:95\+|95岁(?:及)?以上|≥95|>95)$/.test(s)) start=95;
        else {
          const range=s.match(/^(\d{1,2})(?:-|至|~)(\d{1,2})$/);
          if (!range || +range[1]%5 || +range[1]>90 || +range[2]!==+range[1]+4) continue;
          start=+range[1];
        }
        if (!byStart.has(start)) byStart.set(start,option.id);
        break;
      }
    }
    return [...byStart.values()];
  }
  function selection(){
    return Object.fromEntries([...groups.values()].filter(g=>axisOrder.includes(g.key)).map(g=>[g.key,picked(g)]));
  }
  function preview(){
    const axes=selection(),program=layout(axes,Number(budget.value));
    const ids=axes.measure||[];
    const empty=[...groups.values()].find(g=>!g.selected.size);
    const pending=[...groups.values()].find(g=>singleGroup(g.key)&&changed(g));
    const collision=['location','cause'].find(k=>{
      const values=axes[k]||[];
      if (new Set(values.map(v=>token(k,v))).size!==values.length) return true;
      const g=groups.get(k);
      return g?.roots && g.options.some(o=>o.unresolved && !g.selected.has(o.id) && values.includes(o.value));
    });
    start.disabled=!!empty||!!pending||!!collision;
    $('#count',ui).textContent=collision?'同名'+labelsOf(collision)+'需在官网分别确认':pending?'请应用'+labelsOf(pending.key)+'的更改':empty?'请选择'+labelsOf(empty.key):
      (ids.length?'已选 '+ids.length+' 项指标 · ':'')+'预计 '+numbers(program.count)+' 批';
    $('#estimateRows',ui).textContent='约 '+numbers(program.total)+' 种组合'+
      (program.keys.length?' · 按'+program.keys.map(labelsOf).join('、')+'拆分':' · 自动合并 CSV');
    const warning=$('#ambiguous',ui);
    const locations=groupOf(baseline,'location');
    const source=locations && (chinese(locations.name)?'zh':'en');
    const conflicts=source && source!==outputLanguage ? (axes.location||[]).filter(v=>
      terms.get('location|'+norm(v))?.items.length>1 &&
      translateValue('location',v,outputLanguage,locations)==null) : [];
    warning.hidden=!conflicts.length;
    warning.textContent=conflicts.length ? conflicts.slice(0,3).join('、')+
      (conflicts.length>3?'等 '+conflicts.length+' 个地区':'')+'存在同名译法，可能只能保存原文。建议先把官网切到'+
      languageName(outputLanguage)+'再搜索。' : '';
    const plan=$('#plan',ui);
    plan.replaceChildren();
    if (!start.disabled) {
      let n=0;
      for (const batch of program.batches()) {
        if (n===4) {plan.append(make('span','另有 '+numbers(program.count-n)+' 批'));break;}
        const item=make('span');
        item.title=batchLabel(batch,axes);
        item.append(make('b',++n),item.title);
        plan.append(item);
      }
    }
    $('#mmr',ui).hidden=!ids.includes('MMR');
    for (const g of groups.values()) {
      const names=g.options.filter(o=>g.selected.has(o.id)).map(o=>o.zh);
      g.glance.textContent=compact(g.key,names)||'未选择';
      g.button.title=columnNames[g.key][0]+' · '+g.glance.textContent;
      g.total.textContent=names.length>1?numbers(names.length):'';
      g.button.setAttribute('aria-pressed',String(g.key===active));
      g.button.disabled=!!pending && g!==pending;
    }
    const g=groups.get(active);
    toggleAll.disabled=!shown.length;
    const matched=query.value.trim()?'匹配项':'';
    $('#optionCount',ui).textContent=g.selected.size+' / '+g.options.length;
    $('#optionCount',ui).title='已选 '+g.selected.size+' 项，共 '+g.options.length+' 个候选';
    toggleAll.textContent=(shown.every(o=>g.selected.has(o.id))?'清空':'全选')+matched;
    const preset=$('#age5',ui);
    if (g.fiveYear && preset) preset.setAttribute('aria-pressed',String(
      g.fiveYear.length===g.selected.size && g.fiveYear.every(id=>g.selected.has(id))));
    sync.hidden=!pending;
    if (pending) {
      advice.hidden=false;
      advice.textContent='应用后会更新官网左栏，并按官网联动结果重新读取其他组。当前未应用的勾选会重置。';
    } else if (g.key==='location' && g.levels?.length && !matched) {
      const countries=g.levels.find(level=>level.name==='国家和地区')?.items;
      advice.hidden=false;
      advice.textContent=countries && g.selected.size>countries.length?
        '已选 '+g.selected.size+' 项，超过国家和地区层级的 '+countries.length+' 项。如只需这一层，请点「仅选」旁的「国家和地区」。':
        '「全选」包含各层级。只下载国家和地区时，请点「仅选」旁的「国家和地区」。';
    } else {
      advice.textContent=g.reference?'菜单暂时未响应，当前显示官网词表候选，下载前会逐项核对。':g.roots?
        '箭头展开目录，勾选只选本项。全选下级仅选择下一层。':g.locked?'官网已锁定此项。':g.limited?'仅读到当前选择，更多选项请在官网设置。':
        g.candidates?'官网目录暂未加载，当前按名称列出。重新打开可重试。':
        singleGroup(g.key)?'修改此组会影响其他组的可用选项。':'';
      advice.hidden=!advice.textContent;
    }
  }
  function drawChoices() {
    const g=groups.get(active),term=norm(query.value);
    const fragment=document.createDocumentFragment();
    shown=g.options.filter(o=>!term||o.search.includes(term));
    const levels=$('#levels',ui);
    levels.replaceChildren();
    levels.hidden=true;
    if (g.fiveYear?.length && !term) {
      const preset=make('button','每 5 岁一组');
      preset.id='age5';
      preset.type='button';
      preset.title='替换当前年龄选择，排除全年龄、年龄标准化及重叠年龄段';
      preset.onclick=()=>{
        g.selected=new Set(g.fiveYear);
        list.scrollTop=0;
        drawChoices();
        const firstBand=$('input:checked',list)?.closest('label');
        if (firstBand) list.scrollTop=firstBand.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientTop;
        $('#age5',ui)?.focus({preventScroll:true});
      };
      levels.hidden=false;
      levels.append(make('span','仅选'),preset,make('span',
        g.fiveYear.length===20?'5 岁以下、5–9 岁 … 90–94 岁、95 岁及以上':'当前可选 '+g.fiveYear.length+' / 20 组'));
    }
    list.classList.toggle('tree',!!g.roots);
    list.dataset.key=active;
    if (g.roots) {
      renderTree(g,term);
      preview();
      return;
    }
    for (const o of shown) {
      const row=make('label'),input=make('input'),text=make('span',o.zh);
      input.type=g.single?'radio':'checkbox';
      input.name='group-option';
      input.value=o.value;
      input.disabled=g.locked;
      input.checked=g.selected.has(o.id);
      input.onchange=()=>{
        if (g.single) g.selected.clear();
        if (input.checked) g.selected.add(o.id); else g.selected.delete(o.id);
        preview();
      };
      if(o.en!==o.zh) text.append(make('small',o.en));
      row.append(input,text);
      fragment.append(row);
    }
    if (!shown.length) fragment.append(make('p','没有匹配的选项','empty'));
    list.replaceChildren(fragment);
    preview();
  }
  function activate(key) {
    active=key;
    const g=groups.get(key);
    query.value='';
    query.hidden=g.options.length<8 && !g.roots;
    toggleAll.hidden=g.single||g.locked;
    $('#measureTitle',ui).textContent=labelsOf(key)+' · '+columnNames[key][0];
    list.scrollTop=0;
    drawChoices();
  }
  query.oninput=()=>{list.scrollTop=0;drawChoices();};
  budget.onchange=preview;
  toggleAll.onclick=()=>{
    const g=groups.get(active);
    const clear=shown.every(o=>g.selected.has(o.id));
    for(const o of shown) if(clear) g.selected.delete(o.id); else g.selected.add(o.id);
    drawChoices();
  };
  async function loadGroups(focus){
    baseline=await snapshot();
    const table=new Map();
    scope.replaceChildren();
    for (let key of groupOrder) {
      if (key==='year' && groupOf(baseline,'year_range') && !groupOf(baseline,'year')) key='year_range';
      const f=groupOf(baseline,key);
      const button=make('button'),total=make('b'),glance=make('span','此估计类型未提供','glance');
      button.type='button';
      button.dataset.group=key;
      const title=make('span',labelsOf(key),'group-name');
      title.append(make('small',columnNames[key][0]),total);
      button.append(title,glance);
      scope.append(button);
      if (!f) {button.disabled=true;continue;}
      say('读取官网筛选组 · '+labelsOf(key)+'…');
      const field=liveField(key);
      const info=await groupOptions(field,key,f.values,baseline);
      const selected=new Set(f.values.map(v=>token(key,v)));
      const options=new Map();
      for (const raw of [...info.values,...f.values]) {
        const value=key==='measure'?measureCode(raw):raw;
        const id=token(key,value);
        if (options.has(id)) continue;
        const zh=itemName(key,raw),en=itemName(key,raw,'en');
        options.set(id,{id,value,zh,en,search:norm([value,zh,en,raw].join(' '))});
      }
      const items=[...options.values()];
      if (key==='measure') {
        const order=v=>{const i=measures.findIndex(m=>m[0]===v);return i<0?100:i;};
        items.sort((a,b)=>order(a.value)-order(b.value));
      }
      const g={...info,options:items,key,original:f.values,selected,button,total,glance,single:singleGroup(key)||info.single};
      if (key==='age' && !g.locked && !g.single) g.fiveYear=fiveYearGroups(items);
      catalogTree(g,f);
      table.set(key,g);
      button.onclick=()=>activate(key);
    }
    check(table.size,'未能识别官网筛选组，请展开左栏。');
    checkSnapshot(baseline,await snapshot());
    groups=table;
    activate(groups.has(focus)?focus:groups.keys().next().value);
  }
  $('#close',ui).onclick=()=>panel.close();
  async function openPlanner(apply=null) {
    if (busy || preparing || panel.open || $('#recovery',ui).open) return;
    preparing=true;
    clearTimeout(hideTimer);
    stopped=false;
    choose.disabled=button.disabled=true;
    try {
      say('正在读取官网筛选条件…');
      await checkpoint();
      await Promise.all([prepareLabels(),loadHierarchy()]);
      if (apply) {
        checkSnapshot(baseline,await snapshot());
        await writeGroup(apply.key,picked(apply));
        await until(()=>!loading(),8000,'官网联动更新超时，请检查页面。');
      }
      await loadGroups(apply?.key==='change'?(picked(apply)[0]==='开启'?'year_range':'year'):'measure');
      say('');
      panel.showModal();
      $('.body',panel).scrollTop=0;
    } catch(err) { say(err.message,true); }
    finally { preparing=false;choose.disabled=button.disabled=false; }
  }
  choose.onclick=e=>{ if (e.isTrusted) openPlanner(); };
  sync.onclick=e=>{
    const pending=[...groups.values()].find(g=>singleGroup(g.key)&&changed(g));
    if (!e.isTrusted || !pending || busy) return;
    panel.close();
    openPlanner(pending);
  };
  start.onclick=e=>{
    if (!e.isTrusted || busy || start.disabled) return;
    panel.close();
    const locations=groups.get('location');
    const selectedIds=new Map(locations?.options.filter(o=>o.ref && locations.selected.has(o.id))
      .map(o=>[o.value,o.ref])||[]);
    run({base:baseline,axes:selection(),budget:Number(budget.value),selectedIds});
  };
  async function run(custom=null) {
    if (busy || preparing || panel.open || $('#recovery',ui).open) return;
    clearTimeout(hideTimer);
    busy=true;
    stopped=false;
    host.dataset.busy='1';
    caption.textContent='停止下载';
    button.title='停止后只保留已完整读取的批次';
    button.hidden=false;
    choose.hidden=true;
    resume.hidden=true;
    langBar.hidden=true;
    say('正在核对筛选与搜索结果…');
    try { await download(custom); }
    catch (err) { say(err.message || '读取失败，请刷新后重试。',true); }
    finally {
      busy=false;
      delete host.dataset.busy;
      caption.textContent='批量下载';
      button.title='保存当前筛选及全部结果页，组合过大时自动分批';
      button.hidden=bookmark;
      choose.hidden=bookmark;
      resume.hidden=bookmark;
      langBar.hidden=bookmark;
      if (extension) mount();
      hideTimer=setTimeout(()=>{
        say('');
        if (bookmark) host.remove();
        if (extension) mount();
      },log.classList.contains('warning') ? 14000 : 6500);
    }
  }
  button.onclick=e=>{
    if (!e.isTrusted) return;
    if (busy) stopped=true;
    else run();
  };

  function mount() {
    const side=actionBar();
    const parent=side || document.body;
    if (host.parentElement!==parent) parent.append(host);
    host.toggleAttribute('data-float',!side);
    if (!busy) {
      const canSearch=!!searchButton() && filters().some(f=>f.measure || groupKey(f)==='context');
      const hasTable=!!first('.data-table tbody tr.ant-table-row, .data-table tbody tr[data-row-key], .data-table tbody tr.row-odd');
      button.hidden=!(hasTable || canSearch);
      langBar.hidden=button.hidden;
      choose.hidden=!canSearch;
      resume.hidden=!canSearch;
    }
    if (first('.ant-alert-error')) {
      try { limits(); } catch { /* Keep any quota notification for this page. */ }
    }
  }
  if (demo) {
    resume.hidden=false;
    $('#slot').append(host);
  } else if (bookmark) {
    document.body.append(host);
    run();
  } else {
    // Only our own toolbar popup may request an action on the current page.
    chrome.runtime.onMessage.addListener((message,sender,reply)=>{
      if (sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL('popup.html') || message?.app!=='gbd') return;
      mount();
      const state=()=>({busy, preparing, open:panel.open || $('#recovery',ui).open, recovering:$('#recovery',ui).open, language:outputLanguage,
        canExport:!button.hidden, canPlan:!choose.hidden, status:log.textContent});
      if (message.command==='status') return reply(state());
      if (busy && message.command==='stop') {
        stopped=true;
        return reply({ok:true});
      }
      if (busy || panel.open || $('#recovery',ui).open || preparing || !['en','zh'].includes(message.language)) return reply(state());
      if (message.command==='resume' && !resume.hidden) {
        openRecovery();
      } else if (message.command==='plan' && !choose.hidden) {
        selectLanguage(message.language);
        openPlanner();
      } else if (message.command==='export' && !button.hidden) {
        selectLanguage(message.language);
        run();
      } else return reply(state());
      reply({ok:true});
    });
    let scheduled=false;
    const observer=new MutationObserver(()=>{
      if (scheduled) return;
      scheduled=true;
      requestAnimationFrame(()=>{scheduled=false;mount();});
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','aria-hidden','inert']});
    mount();
  }
