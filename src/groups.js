// Map the nine controls by label, never by position. Year Range replaces Year.
  const groupOrder=['context','measure','metric','cause','location','age','sex','change','year'];
  const axisOrder=['measure','year','year_range','location','cause','age','sex','metric'];
  const singleGroup=key=>key==='context'||key==='change';
  const groupKey=f=>f.measure?'measure':fieldKey(f.name);
  const groupOf=(fields,key)=>fields.find(f=>groupKey(f)===key);
  function liveField(key) {
    const list=filters();
    requireUnique(list,key);
    return groupOf(list,key);
  }
  function ariaKey(text) {
    const name=clean(text).replace(/[.。]$/,'');
    if (/^(select a type of GBD estimate|选择\s*GBD\s*估[计算]类型)$/i.test(name)) return 'context';
    if (/^(display single year or total percentage change between two years|显示两年之间的单个年份或总百分比变化)$/i.test(name)) return 'change';
    const hint=name.match(/^(?:select (?:one or more |a )?|选择(?:一个或多个)?\s*)(.+)$/i)?.[1];
    if (!hint) return;
    const plurals={'year ranges':'year_range',years:'year',causes:'cause',locations:'location',ages:'age',sexes:'sex'};
    return fieldKey(hint) || plurals[norm(hint)];
  }
  function measureCode(value) {
    if (measureId(value)) return measureId(value);
    const entries=terms.get('measure|'+norm(value))?.items;
    return entries?.length===1?entries[0].en:clean(value);
  }
  function token(key,value) {
    if (key==='measure') return norm(measureCode(value));
    if (key==='year_range') return norm(value).replace(/[\s_–—]+/g,'-').replace(/-+/g,'-');
    if (!key||key==='year'||key==='change'||key==='context') return norm(value);
    return norm(translateValue(key,value,'en')||value);
  }
  const matches=(key,a,b)=>sameSet(a.map(x=>token(key,x)),b.map(x=>token(key,x)));
  const itemName=(key,v,lang='zh')=>key==='measure' && measureId(v)?measureText(measureId(v),lang):
    translateValue(key,v,lang)||v;
  const switchField=el=>el.matches('[role=switch],input[type=checkbox]');
  const boxDisabled=el=>el.matches(':disabled,[aria-disabled=true],.ant-select-disabled,.ant-switch-disabled');
  // An open Ant popup can exist outside the clipped sidebar, or be
  // aria-hidden during the entrance transition. Bind it to its control.
  const menuShowing=menu=>visible(menu) &&
    !menu.matches('.ant-select-dropdown-hidden,[aria-hidden=true],[class*="-leave"]');
  const inputOf=el=>$('input[role=combobox]',el)||$('input',el);
  const controlOpen=el=>el.classList.contains('ant-select-open') ||
    inputOf(el)?.getAttribute('aria-expanded')==='true';
  function dropdown(el,opened=null) {
    if (!el?.isConnected) return null;
    const input=inputOf(el);
    const ids=new Set([input?.getAttribute('aria-controls'),input?.getAttribute('aria-owns'),
      input?.id && input.id+'_list'].filter(Boolean));
    const local=all('.ant-select-dropdown',el).find(menuShowing);
    if (local) return local;
    const menus=all('.ant-select-dropdown').filter(menuShowing);
    const owned=menus.filter(m=>ids.has(m.id) || all('[id]',m).some(n=>ids.has(n.id)));
    if (owned.length===1 && (controlOpen(el) || input?.getAttribute('aria-expanded')!=='false' ||
        (opened && !opened.has(owned[0])))) return owned[0];
    // TreeSelect occasionally has no listbox ID. Accept only a single new
    // portal or a single unowned portal while this control is expanded.
    const other=new Set(all('.ant-select input[role=combobox]').filter(i=>i!==input)
      .flatMap(i=>[i.getAttribute('aria-controls'),i.getAttribute('aria-owns'),i.id && i.id+'_list']).filter(Boolean));
    const valid=menus.filter(m=>!other.has(m.id) && !all('[id]',m).some(n=>other.has(n.id)) &&
      (controlOpen(el) || (opened && !opened.has(m))));
    return valid.length===1 ? valid[0] : null;
  }
  async function revealFilter(el) {
    if (demo || !el?.isConnected) return;
    const box=el.getBoundingClientRect();
    let top=0,bottom=innerHeight;
    for(let p=el.parentElement;p && p!==document.body;p=p.parentElement) {
      if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) continue;
      const r=p.getBoundingClientRect();
      top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom);
    }
    const actions=actionBar();
    if (actions && !actions.contains(el) && actions.getBoundingClientRect().top>top)
      bottom=Math.min(bottom,actions.getBoundingClientRect().top);
    if (box.top<top+1 || box.bottom>bottom-1) {
      el.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'});
      await wait(70);
    }
  }
  function sendKey(input,key,code) {
    for (const type of ['keydown','keyup']) input?.dispatchEvent(new KeyboardEvent(type,{
      key,code:key,keyCode:code,which:code,bubbles:true,cancelable:true}));
  }
  async function closeList(field) {
    const menu=dropdown(field.el);
    const input=inputOf(field.el);
    sendKey(input,'Escape',27);
    input?.blur();
    mouse(document.body,'mousedown');
    mouse(document.body,'mouseup');
    for (let n=0;n<15 && (visible(menu)||controlOpen(field.el));n++) await wait(30);
  }
  async function openList(field) {
    const key=groupKey(field);
    for (let attempt=0;attempt<3;attempt++) {
      await checkpoint();
      const el=field.el=liveField(key)?.el||field.el;
      check(!boxDisabled(el),field.name+' 当前不可更改。');
      await revealFilter(el);
      const current=dropdown(el);
      if (current) return current;
      const before=new Set(all('.ant-select-dropdown').filter(menuShowing));
      const input=inputOf(el);
      const target=$('.ant-select-selector',el)||el;
      if (attempt===1 && input) {
        input.focus({preventScroll:true});
        sendKey(input,'ArrowDown',40);
      } else {
        if (attempt) input?.focus({preventScroll:true});
        const trigger=attempt && input ? input : target;
        mouse(trigger,'mousedown');
        mouse(trigger,'mouseup');
      }
      const end=activeTime()+(attempt===2?1500:950);
      do {
        await checkpoint();
        if (!field.el.isConnected) field.el=liveField(key)?.el||field.el;
        const menu=dropdown(field.el,before);
        if (menu) return menu;
        await wait(65);
      } while(activeTime()<end);
      await closeList(field);
    }
    throw new Error('未能识别「'+field.name+'」下拉选项。已自动滚动并重试，请检查官网是否锁定该项或仍在加载。');
  }
  function menuItems(menu) {
    return all('.ant-select-item-option,.ant-select-tree-treenode,.ant-tree-treenode',menu).filter(visible).map(node=>{
      const box=$('.ant-select-tree-checkbox,.ant-tree-checkbox',node);
      const content=$('.ant-select-tree-title,.ant-tree-title,.ant-select-item-option-content',node);
      const name=label(content)||label(node)||clean(node.getAttribute('aria-label'));
      const blocked=node.matches('.ant-select-item-option-disabled,.ant-select-tree-treenode-disabled,.not-selectable,[aria-disabled=true]')||
        box?.matches('.ant-select-tree-checkbox-disabled,.ant-tree-checkbox-disabled,[aria-disabled=true]');
      const on=node.matches('.ant-select-item-option-selected,[aria-selected=true],.ant-select-tree-treenode-checked')||
        !!box?.matches('.ant-select-tree-checkbox-checked,.ant-tree-checkbox-checked,[aria-checked=true]')||
        !!$('.ant-checkbox-checked,input:checked',node);
      const ref=node.getAttribute('data-value')||node.getAttribute('data-id')||box?.getAttribute('data-value');
      const indent=all('.ant-select-tree-indent-unit,.ant-tree-indent-unit',node).length;
      const depth=indent || (Number(node.getAttribute('aria-level'))-1);
      return {name,el:box||node,row:node,on,blocked,ref,depth};
    }).filter(o=>o.name && !/^(?:select all|clear all|全选|全部选择|清空|选择全部)$/i.test(o.name));
  }
  function inputSearch(input,word) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,word);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  // Most GBD menus have all rows mounted. The virtualized variant replaces
  // them while scrolling, so read through the last window before returning.
  async function walkList(field,find,menu=null) {
    if (!menu) menu=await openList(field);
    await wait(70);
    for (let i=0;i<10 && !menuItems(menu).length;i++) {
      await checkpoint();await wait(75);
      menu=dropdown(field.el)||menu;
    }
    const holder=$('.rc-virtual-list-holder,.ant-select-tree-list-holder,.rc-tree-list-holder',menu);
    if (holder && holder.scrollTop) {
      holder.scrollTop=0;
      holder.dispatchEvent(new Event('scroll'));
      await wait(75);
    }
    let prior=-1;
    do {
      await checkpoint();
      const found=find(menuItems(menu));
      if (found) return found;
      if (!holder || holder.scrollTop===prior || holder.scrollTop+holder.clientHeight>=holder.scrollHeight-1) break;
      prior=holder.scrollTop;
      holder.scrollTop+=Math.max(24,holder.clientHeight-60);
      holder.dispatchEvent(new Event('scroll'));
      await wait(85);
    } while (menuShowing(menu));
    return null;
  }
  let hierarchy,treePromise;
  function loadHierarchy() {
    if (demo || hierarchy) return hierarchy;
    if (!treePromise) treePromise=fetch(home+'php/hierarchy/',{redirect:'error',signal:AbortSignal.timeout(7000)})
      .then(response=>response.ok?response.json():null).then(result=>{
        if (Array.isArray(result?.data?.locations) && Array.isArray(result?.data?.causes))
          hierarchy=result.data;
        return hierarchy;
      }).catch(()=>null).finally(()=>{treePromise=null;});
    return treePromise;
  }
  const catalogFor=field=>dictionaries?.[chinese(field.name)?'zh':'en'];
  const selectableRecord=r=>r?.id!=null && r.checkable!==false && r.selectable!==false && !r.custom && r.name;
  function referenceOptions(key,field,base) {
    const dict=catalogFor(field);
    if (!dict) return [];
    const records=dict[key]||{};
    if (['cause','location','sex','year_range'].includes(key))
      return Object.values(records).filter(selectableRecord).map(r=>r.name);
    const context=groupOf(base,'context')?.values[0];
    if (!/^(死亡或受伤原因|cause of death or injury)$/i.test(context||'')) return [];
    const version=dict.context?.cause?.versions?.at(-1);
    const measures=Object.values(dict.measure||{}).filter(r=>measureIds(base).includes(measureCode(r.name)));
    if (key==='age') {
      const rules=dict.validAgesByBaseContextMeasure?.[version]?.multi?.cause;
      const ids=new Set(measures.flatMap(m=>rules?.[m.id]?.ages||[]));
      return [...ids].map(id=>records[id]).filter(selectableRecord).sort((a,b)=>a.sort-b.sort).map(r=>r.name);
    }
    if (key==='year') {
      const rules=dict.startYearByContextMeasure?.[version]?.[dict.context.cause.compare_context_id];
      const min=Math.min(...measures.map(m=>Number(rules?.[m.id]?.start_year)).filter(Number.isInteger));
      const max=Math.max(...Object.values(dict.year_range||{}).map(r=>Number(String(r.id).split('_')[1])).filter(Number.isInteger));
      if (min>=1800 && max>=min && max-min<300)
        return Array.from({length:max-min+1},(_,i)=>String(min+i));
    }
    return [];
  }
  async function groupOptions(field,key,selected,base) {
    const el=field.el;
    if (boxDisabled(el)) return {values:selected,locked:true};
    if (switchField(el)) return {values:['关闭','开启']};
    if (el.tagName==='SELECT') {
      return {values:[...el.options].filter(o=>!o.disabled && label(o)).map(label),single:!el.multiple};
    }
    const fallback=referenceOptions(key,field,base);
    if ((key==='cause'||key==='location') && fallback.length)
      return {values:fallback,candidates:true,forest:hierarchy?.[key+'s']};
    const values=new Set();
    try {
      await walkList(field,items=>{for(const o of items) if(!o.blocked) values.add(o.name);});
    } catch(err) {
      await checkpoint();
      if (!selected.length && !fallback.length) throw err;
    } finally {await closeList(field);}
    if (!values.size && fallback.length) return {values:fallback,reference:true};
    return {values:[...values],limited:!values.size};
  }
  // Derive exactly the three level shortcuts from the official Global branch.
  function locationLevels() {
    const root=hierarchy?.locations?.find(n=>String(n.id)==='1');
    if (!root) return [];
    const supers=root.children.filter(n=>n.children?.length);
    const regions=supers.flatMap(n=>n.children);
    return [
      {items:regions.flatMap(n=>n.children||[]),match:/^(选择所有国家和地区|select all countries and territories)$/i},
      {items:regions,match:/^(选择所有\s*GBD\s*区域|select all GBD regions)$/i},
      {items:supers,match:/^(选择所有\s*GBD\s*超级区域|select all GBD super regions)$/i}
    ];
  }
  function exactLevel(field,values) {
    const records=catalogFor(field)?.location;
    if (!records || values.length<2) return;
    return locationLevels().find(({items})=>items.length===values.length &&
      sameSet(items.map(n=>records[n.id]?.name),values));
  }
  async function applyLevel(field,level,wanted) {
    try {
      const item=await walkList(field,items=>items.find(o=>level.match.test(o.name)));
      if (!item) return false;
      const target=$('.ant-select-tree-title,.ant-tree-title',item.row)||item.row;
      target.click();
      await wait(240);
    } finally { await closeList(field); }
    return matches('location',await fullValues(liveField('location')),wanted);
  }
  function levelIds(field,values) {
    const level=exactLevel(field,values);
    if (!level) return [];
    const records=catalogFor(field).location;
    return level.items.map(o=>[records[o.id].name,String(o.id)]);
  }
  const locationEntries=value=>terms.get('location|'+norm(value))?.items||[];
  // A virtualized search may show just one of two namesakes at a time.
  // Prove the depth is unique in the full taxonomy, never in the viewport.
  let locationDepths;
  function uniqueLocationDepth(value,ref) {
    if (!hierarchy?.locations?.length || !ref) return;
    if (!locationDepths) {
      locationDepths=new Map();
      function visit(node,depth) {
        const id=String(node.id);
        locationDepths.set(id,locationDepths.has(id)?null:depth);
        for (const child of node.children||[]) visit(child,depth+1);
      }
      for (const root of hierarchy.locations) visit(root,0);
    }
    const entries=locationEntries(value);
    const depth=locationDepths.get(ref);
    if (depth==null || !entries.some(r=>r.id===ref)) return;
    if (entries.every(r=>r.id===ref ||
        (locationDepths.get(r.id)!=null && locationDepths.get(r.id)!==depth))) return depth;
  }
  async function verifyLocations(fields,bindings) {
    const field=groupOf(fields,'location');
    if (!field) return;
    for (const value of field.values) {
      const ref=bindings.get(value),entries=locationEntries(value);
      if (!ref || entries.length<2) continue;
      const wrong='官网「'+value+'」与计划地区 ID '+ref+' 不符。请先将地区改为其他选项，再继续任务。';
      check(entries.some(r=>r.id===ref),wrong);
      // GBD exposes the real ID on the first four selected tags. When
      // collapsed, verify the checked tree row instead of trusting its name.
      if (field.tagIds.includes(ref)) continue;
      check(!field.tagIds.some(id=>entries.some(r=>r.id===id)),wrong);
      const el=liveField('location')?.el;
      if (el?.tagName==='SELECT') {
        check([...el.selectedOptions].some(o=>o.value===ref && label(o)===value),wrong);
      } else {
        await clickValue('location',value,true,bindings,true);
      }
    }
  }
  // With many selected years, deleting a visible tag reveals the next
  // omitted one. This path does not require a popup at all.
  async function removeVisibleTag(key,field,value) {
    const tag=all('.ant-tag,.ant-select-selection-item',field.el).find(t=>
      visible(t) && !t.closest('.ant-select-selection-overflow-item-rest,.trigger') &&
      token(key,label($('.ant-select-selection-item-content',t)||t).replace(/\s*×$/,''))===token(key,value));
    const remove=tag && $('.ant-tag-close-icon,.ant-select-selection-item-remove,.anticon-close',tag);
    if (!remove?.click) return false;
    remove.click();
    for (let i=0;i<6;i++) {
      await wait(55);
      await checkpoint();
      const latest=liveField(key);
      if (latest && !shortValues(latest.el).some(v=>token(key,v)===token(key,value))) return true;
    }
    return false;
  }
  async function clickValue(key,value,on,bindings,verifyOnly=false) {
    await checkpoint();
    const f=liveField(key);
    check(f,'当前条件中未找到 '+columnNames[key][0]);
    if (!on && ['year','year_range','age','sex'].includes(key) && await removeVisibleTag(key,f,value)) return;
    let item;
    const tree=key==='cause'||key==='location';
    const ambiguous=tree && terms.get(key+'|'+norm(value))?.items.length>1;
    const ref=key==='location' && bindings?.get(value);
    const depth=ambiguous && ref ? uniqueLocationDepth(value,ref) : undefined;
    const find=items=>{
      const options=items.filter(o=>token(key,o.name)===token(key,value));
      if (ambiguous) {
        if (!on) {
          const checked=options.filter(o=>o.on);
          if (checked.length===1) return checked[0];
        }
        if (!ref) return;
        const byRef=options.filter(o=>o.ref===ref);
        if (byRef.length===1) return byRef[0];
        if (depth!=null) {
          const atLevel=options.filter(o=>!o.ref && o.depth===depth);
          if (atLevel.length===1) return atLevel[0];
        }
        return;
      }
      check(options.length<=1,f.name+' 出现同名选项 '+value+'，请先在官网精确选择。');
      return options[0];
    };
    let input;
    try {
      const menu=await openList(f);
      input=inputOf(f.el);
      if (tree && input && !input.readOnly && !input.disabled) {
        inputSearch(input,value);
        for (let i=0;i<12 && !item;i++) {
          await wait(i?110:240);
          await checkpoint();
          const active=dropdown(f.el);
          if (active) item=find(menuItems(active));
        }
      }
      if (!item) item=await walkList(f,find,dropdown(f.el)||menu);
      check(item || !ambiguous,f.name+' 无法区分同名项「'+value+'」'+(ref?'（目标 ID '+ref+'）':'')+'，本批未搜索。请核对官网层级。');
      if (verifyOnly) {
        check(item?.on,'未核实「'+value+'」的地区 ID '+ref+'，本批未搜索。请核对官网层级。');
        return;
      }
      check(item && !item.blocked,'官网没有可选的 '+f.name+' · '+value+'，请检查联动条件。');
      if (item.on!==on) item.el.click();
      await wait(105);
    } finally {
      if (tree && input?.value && !input.readOnly) inputSearch(input,'');
      // Multiple changes to the same control share its open menu.
      if (tree) await closeList(f);
    }
  }
  async function writeGroup(key,wanted,bindings) {
    await checkpoint();
    const field=liveField(key);
    const name=columnNames[key][0];
    check(field,'当前官网缺少 '+name+'，请检查筛选条件。');
    let now=await fullValues(field);
    if (matches(key,now,wanted)) return;
    const el=field.el;
    check(!boxDisabled(el),name+' 当前不可更改。');
    check(wanted.length || !singleGroup(key),name+' 不能为空。');
    if (switchField(el)) {
      check(wanted.length===1 && ['关闭','开启'].includes(wanted[0]),'请核对百分比变化模式。');
      el.click();
    } else if (el.tagName==='SELECT') {
      check(el.multiple || wanted.length===1,name+' 只能选一项。');
      const choices=[...el.options].filter(o=>wanted.some(v=>token(key,v)===token(key,label(o))));
      check(choices.length===wanted.length && choices.every(o=>!o.disabled),name+' 中存在重名或不可用的选项。');
      for (const o of el.options) o.selected=choices.includes(o);
      for (const event of ['input','change']) el.dispatchEvent(new Event(event,{bubbles:true}));
    } else {
      const level=key==='location' && exactLevel(field,wanted);
      if (level) {
        if (await applyLevel(field,level,wanted)) return;
        now=await fullValues(liveField(key));
      }
      const has=(values,v)=>values.some(x=>token(key,x)===token(key,v));
      try {
        const pending=wanted.filter(v=>!has(now,v));
        // Keep ambiguous locations visible for the post-write tag ID check.
        if (key==='location') pending.sort((a,b)=>Number(locationEntries(b).length>1)-Number(locationEntries(a).length>1));
        if (!singleGroup(key)) {
          // A transient third year can disable Search and move the controls.
          // Keep one tag until its replacement is selected to avoid a reset.
          const drop=now.filter(v=>!has(wanted,v));
          const last=drop.length && drop.length===now.length ? drop.pop() : null;
          for (const v of drop) await clickValue(key,v,false,bindings);
          if (last) {
            if (pending.length) await clickValue(key,pending.shift(),true,bindings);
            const current=await fullValues(liveField(key));
            if (key==='location' && wanted.length)
              check(wanted.some(v=>has(current,v)),'新地区尚未选中，已保留原地区，请重试。');
            if (has(current,last)) await clickValue(key,last,false,bindings);
          }
        }
        for (const v of pending) await clickValue(key,v,true,bindings);
      } finally {
        if (key!=='cause' && key!=='location') await closeList(liveField(key)||field);
      }
    }
    await wait(demo?15:(key==='measure'||singleGroup(key)?390:160));
    const after=liveField(key);
    check(after && matches(key,await fullValues(after),wanted),'官网未能完整应用 '+name+'，已停止以免下载错误组合。');
  }
