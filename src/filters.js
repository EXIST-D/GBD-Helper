const measures = [
    ['Deaths', 'Deaths', /^(deaths?|死亡|死亡人数|死亡数)$/i],
    ['YLDs', 'YLDs (Years Lived with Disability)', /\bylds?\b|years lived with disability|伤残损失生命年|伤残生存|伤残寿命|残疾生存/i],
    ['YLLs', 'YLLs (Years of Life Lost)', /\bylls?\b|years of life lost|早死损失生命年|寿命损失|生命损失/i],
    ['Prevalence', 'Prevalence', /prevalence|患病|流行率/i],
    ['DALYs', 'DALYs (Disability-Adjusted Life Years)', /\bdalys?\b|disability.adjusted life years|伤残调整|残疾调整/i],
    ['Incidence', 'Incidence', /incidence|发病/i],
    ['MMR', 'Maternal mortality ratio', /maternal mortality ratio|\bmmr\b|孕产妇死亡|产妇死亡|孕产妇死亡比/i]
  ];
  const measureId = str => measures.find(m => m[2].test(clean(str)))?.[0];
  const isMeasure = name => /^(?:measures?|测量|度量|衡量标准|衡量指标|测量指标|测度|疾病负担指标|选择一个或多个度量|select (?:one or more |a )?measures?)[.。]?$/i.test(clean(name));
  // An inactive drawer can still have layout rectangles during a transition.
  // Do not use viewport intersection: the lower filters are often scrolled out.
  const activeControl = el => visible(el) &&
    !el.closest('[hidden],[inert],[aria-hidden="true"],.sider-closed,.ant-drawer-content-wrapper-hidden');
  const actionBar = () => all('.action-controls').find(activeControl);
  const sidebar = () => {
    const side='.resizable-sider, .ant-drawer-content, .ant-layout-sider';
    const panels=all(side).filter(activeControl);
    const actions=actionBar();
    return panels.find(el=>el.contains(actions)) || panels[0];
  };
  function searchButton() {
    const actions=actionBar();
    return actions && all('button',actions).find(b => activeControl(b) &&
      (/^(search|搜索|检索|查询)$/i.test(label(b).replace(/\s/g,'')) || $('.anticon-search',b)));
  }
  const disabled = el => !el || el.disabled || el.getAttribute('aria-disabled') === 'true';
  const loading = () => !!first('.ant-spin-spinning, .action-controls .ant-btn-loading, .data-table .ant-spin-blur');
  const isDisplayWarning = el => /too many parameters selected|too many (?:selected )?options|参数过多|选择的参数太多|选取的参数过多|选择了过多的参数|unable to display search results|select fewer (?:measures|options)|无法显示搜索结果|请选择更少|减少选择|选择较少/i.test(label(el));
  const tooMany = () => all('.action-controls .ant-alert, .action-controls [role=alert], .ant-alert-warning, .ant-alert-error').filter(visible).some(isDisplayWarning);
  const sameSet = (a,b) => {
    if (a.length!==b.length) return false;
    const sorted=[...b].sort();
    return [...a].sort().every((v,i)=>v===sorted[i]);
  };

  function filters() {
    const side = sidebar();
    if (!side) return [];
    const controls=all('.ant-select, select, [role="switch"], input[type="checkbox"]',side)
      .filter(el => (activeControl(el) || (demo && el.matches('[data-filter]'))) &&
        !el.closest('.action-controls,.ant-select-dropdown,.ant-popover,[role="listbox"],[role="option"],.omitted-values-container') &&
        !el.parentElement.closest('.ant-select,.ant-switch,[role="switch"]'));
    const fields=controls.map((el,i) => {
      // A tag, remove icon or tooltip may also have aria-label. Only read
      // the control itself and its own combobox, never an arbitrary child.
      const input=$('input[role="combobox"]',el);
      const aria=input?.getAttribute('aria-label') || el.getAttribute('aria-label') || '';
      let name = el.dataset.filter || '';
      for (let p=el.parentElement; !name && p && p!==side; p=p.parentElement) {
        if (controls.some(other=>other!==el && p.contains(other))) break;
        const title = all('.label-with-tooltip, .ant-form-item-label, [data-label], label',p)
          .find(t=>!el.contains(t) && !t.contains(el) && activeControl(t));
        if (title) name=label(title);
        if (!name && p.firstElementChild && !p.firstElementChild.contains(el) &&
            p.firstElementChild!==el && label(p.firstElementChild).length<65) name=label(p.firstElementChild);
      }
      name=clean(name || aria || ('筛选项 '+(i+1))).replace(/[:：*]\s*$/,'');
      const key=fieldKey(el.dataset.filter) || ariaKey(aria) || fieldKey(aria) || fieldKey(name);
      if (key && fieldKey(name)!==key) name=columnNames[key][chinese(aria)?1:0];
      return {el,name,measure:key?key==='measure':isMeasure(name)};
    });
    if (!fields.some(f=>f.measure)) {
      const inferred=fields.filter(f=>!fieldKey(f.name) && shortValues(f.el).some(measureId));
      if (inferred.length===1) inferred[0].measure=true;
    }
    return fields;
  }
  function duplicateKey(fields) {
    const seen=new Set();
    for (const f of fields) {
      const key=groupKey(f);
      if (!groupOrder.includes(key) && key!=='year_range') continue;
      if (seen.has(key)) return key;
      seen.add(key);
    }
  }
  function requireUnique(fields,key) {
    const count=fields.filter(f=>groupKey(f)===key).length;
    check(count<=1,'官网左栏识别到 '+count+' 个「'+labelsOf(key)+' · '+columnNames[key][0]+'」控件，无法确定使用哪一个。请收起并重新展开左栏后重试。');
  }
  function shortValues(el) {
    if (el.tagName === 'SELECT') return [...el.selectedOptions].map(label);
    if (el.matches('[role=switch],input[type=checkbox]')) {
      return [el.getAttribute('aria-checked')==='true' || el.checked ? '开启' : '关闭'];
    }
    const tags = all('.ant-tag',el).filter(visible);
    const items = tags.length ? tags : all('.ant-select-selection-item',el).filter(visible);
    return items.filter(e=>!e.closest('.ant-select-selection-overflow-item-rest') && !$('.trigger',e))
      .map(e=>label($('.ant-select-selection-item-content',e) || e).replace(/\s*×$/,'')).filter(Boolean);
  }
  const restTag = el => first('.trigger[role=menu], .ant-select-selection-overflow-item-rest .trigger, .trigger',el);
  function signature(list=filters()) {
    return JSON.stringify(list.map(f=>[f.name,shortValues(f.el),label(restTag(f.el))]));
  }
  function mouse(el,type) {
    el.dispatchEvent(new MouseEvent(type,{view:window,bubbles:true,cancelable:true,button:0,relatedTarget:document.body}));
  }
  async function until(fn,ms,reason) {
    const end=activeTime()+ms;
    do {
      await checkpoint();
      const value=fn();
      if (value) return value;
      await wait(demo ? 15 : 90);
    } while (activeTime()<end);
    throw new Error(reason);
  }
  async function fullValues(field) {
    const values=shortValues(field.el);
    const rest=restTag(field.el);
    if (!rest) return values;
    await revealFilter(field.el);
    const tag=rest.firstElementChild || rest;
    const count=Number(label(tag).match(/\d+/)?.[0]);
    const error='未能读全「'+field.name+'」的折叠选项，请展开左栏并重试。';
    const panel=()=>all('.omitted-values-container').filter(visible);
    // Close a previous popover before opening the next one, even if their counts match.
    if (panel().length) await until(()=>!panel().length,1600,error);
    try {
      mouse(tag,'mouseover');
      const hidden=await until(()=>{
        const panels=panel();
        if (panels.length!==1) return;
        const items=all('.omitted-value',panels[0]).map(label).filter(Boolean);
        return items.length && (!count || count===items.length) ? items : null;
      },2600,error);
      return [...values,...hidden];
    } finally { mouse(tag,'mouseout'); }
  }
  async function snapshot() {
    let list=filters();
    // Let a stale copy disappear before treating it as a second real field.
    for (let i=0;i<4 && duplicateKey(list);i++) {
      await checkpoint();
      await wait(100);
      list=filters();
    }
    const duplicate=duplicateKey(list);
    if (duplicate) requireUnique(list,duplicate);
    const before=signature(list);
    const fields=[];
    for (const f of list) {
      await checkpoint();
      const tagIds=all('.ant-tag[value]',f.el).filter(visible).map(el=>el.getAttribute('value'));
      fields.push({name:f.name,measure:f.measure,values:await fullValues(f),tagIds});
    }
    check(before===signature(),'读取期间筛选条件发生变化，请重新开始。');
    check(fields.length,'未能读取左侧筛选条件，请展开搜索栏后重试。');
    return fields;
  }
  function measureIds(fields) {
    const values=fields.find(f=>f.measure)?.values || [];
    return values.map(measureCode);
  }
  function compareFields(base,actual) {
    const rest=fields=>fields.filter(f=>!f.measure);
    const current=rest(actual);
    return [...new Set([...rest(base),...current].map(f=>f.name))].filter(name=>{
      const a=rest(base).find(f=>f.name===name),b=current.find(f=>f.name===name);
      return !a || !b || !matches(groupKey(a),a.values,b.values);
    });
  }
