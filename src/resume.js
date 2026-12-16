// Only verified whole batches advance the journal. Replay the exact split
// decisions, so a site-imposed subdivision never shifts subsequent work.
  const releaseName=()=>demo?'离线模拟数据':$('vizhub-template')?.getAttribute('release-text')||'GBD Results';
  async function journal(op,args={}) {
    if(!extension) return;
    const res=await chrome.runtime.sendMessage({app:'gbd-progress',op,...args});
    check(res?.ok,res?.error||'无法访问本地进度。');
    return res.data;
  }
  function yearLimits(request) {
    const dict=dictionaries?.en,context=groupOf(request,'context')?.values[0];
    const limits={};
    if(!/^(死亡或受伤原因|cause of death or injury)$/i.test(context||'')) return limits;
    const cause=dict?.context?.cause;
    const rules=dict?.startYearByContextMeasure?.[cause?.versions?.at(-1)]?.[cause?.compare_context_id];
    if(rules) for(const [id,rule] of Object.entries(rules)) {
      const code=measureId(dict.measure?.[id]?.name);
      if(code && Number.isInteger(rule.start_year)) limits[code]=rule.start_year;
    }
    return limits;
  }
  function eligible(axes,limits) {
    if (!axes.year?.length || !axes.measure?.length || !axes.year.every(y=>/^\d{4}$/.test(y))) return axes;
    const measure=axes.measure.filter(m=>axes.year.some(y=>+y>=(limits[m]||0)));
    const year=axes.year.filter(y=>measure.some(m=>+y>=(limits[m]||0)));
    return year.length?{...axes,year,measure}:null;
  }
  function newState(request,budget,language,selectedIds) {
    return {format:'gbd-checkpoint-1',release:releaseName(),id:crypto.randomUUID(),request,budget,language,
      starts:yearLimits(request),ids:[...(selectedIds||[])],steps:'',parts:[],issues:[],error:''};
  }
  function workList(state) {
    const request=axesOf(state.request),plan=layout(request,state.budget);
    const iter=plan.batches(),stack=[],excluded=new Set();
    let index=0,slots=plan.count;
    function take(){
      if(stack.length) return stack.shift();
      for(let next=iter.next();!next.done;next=iter.next()) {
        const axes=next.value;
        index++;
        const valid=eligible(axes,state.starts);
        if(valid) return {axes:valid,index};
        for(const m of axes.measure) excluded.add(m);
        slots--;
      }
      return null;
    }
    function split(task) {
      const sub=subdivide(task.axes).map(a=>eligible(a,state.starts)).filter(Boolean);
      check(sub.length>0,'单项组合仍无法展示，请核对官网提示或使用官方申请。');
      stack.unshift(...sub.map(axes=>({axes,index:task.index})));
      slots+=sub.length-1;
    }
    for(const event of state.steps) {
      const task=take();
      check(task && (event==='s'||event==='d'),'续传记录与计划不符。');
      if(event==='s') split(task);
    }
    excluded.clear();
    return {take,plan,request,split,excluded,get slots(){return slots;}};
  }
  // Keep a bounded preview without blocking recovery of larger plans.
  function pendingWork(state,max=20000) {
    const work=workList(state),tasks=[];
    const original=work.slots-state.parts.length;
    let task;
    while(tasks.length<max && (task=work.take())) tasks.push(task);
    const truncated=tasks.length===max && !!work.take();
    return {tasks,truncated,excluded:[...work.excluded],skipped:original-(work.slots-state.parts.length),
      count:truncated?work.slots-state.parts.length:tasks.length};
  }
  const taskTitle=({axes:a})=>[a.measure?.join(' + '),a.year&&compact('year',a.year),
    a.year_range?.join('、')].filter(Boolean).join(' · ');
  function annualSummary(tasks) {
    if(tasks.length<3 || tasks.some(t=>t.axes.year?.length!==1 || !t.axes.measure?.length)) return '';
    const groups=new Map();
    for(const {axes} of tasks){
      const names=axes.measure.join(' + ');
      if(!groups.has(names)) groups.set(names,new Set());
      const years=groups.get(names);
      if(years.has(axes.year[0]) || groups.size>4) return '';
      years.add(axes.year[0]);
    }
    const lines=[];
    for(const [name,years] of groups){
      const span=compact('year',[...years]);
      if(span.length>20) return '';
      lines.push(name+'　'+span+' 年，'+years.size+' 批');
    }
    return lines.join('\n');
  }
  function remainingCSV(tasks) {
    return csvBytes(['原计划批号',...axisOrder.map(labelsOf)],tasks.map(t=>[String(t.index),
      ...axisOrder.map(k=>compact(k,t.axes[k]||[]))]));
  }
  function partInfo(part) {
    const {fields,ids,pages,warnings}=part;
    return {fields,ids,pages,warnings,count:part.rows.length};
  }
  async function persist(job,part=null) {
    if (!extension || job.cacheFailed) return;
    const meta=job.state;
    meta.updated=Date.now();
    try {
      await journal('save',{id:meta.id,meta,index:meta.parts.length-1,
        data:part?JSON.stringify([part.headers,part.rows]):undefined});
    } catch(e) {
      job.cacheFailed=true;
      job.notes.push('本地进度未能更新，保留下载的 ZIP 用于续传。'+e.message);
    }
  }
  function parseCSV(data) {
    const rows=[],labels=new Map();
    let row=[],start=0,quoted=false,escaped=false;
    const push=end=>{
      let word=data.slice(start,end);
      if(word[0]==='"') {
        check(word.length>=2 && word.at(-1)==='"','CSV 引号不完整。');
        word=word.slice(1,-1);
        if(escaped) word=word.replaceAll('""','"');
      }
      if(labels.size<1024 && !labels.has(word)) labels.set(word,word);
      row.push(labels.get(word)??word);
      escaped=false;
    };
    for(let i=0;i<data.length;i++){
      const c=data[i];
      if(c==='"'){
        if(quoted && data[i+1]==='"'){escaped=true;i++;}
        else quoted=!quoted;
      } else if(!quoted && (c===','||c==='\n'||c==='\r')){
        push(i);
        if(c!==','){
          rows.push(row);row=[];
          if(c==='\r' && data[i+1]==='\n') i++;
        }
        start=i+1;
      }
    }
    check(!quoted,'CSV 引号不完整。');
    if(start<data.length||row.length){push(data.length);rows.push(row);}
    return rows;
  }
  const utf8=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  // Read the extension's original uncompressed ZIP format without extracting
  // paths to disk. Validate length and CRC for every entry before using it.
  async function openStored(file) {
    check(file.size>22 && file.size<2**31,'请选择小于 2 GB 的原始 ZIP。');
    const end=new DataView(await file.slice(-22).arrayBuffer());
    check(end.getUint32(0,true)===0x06054b50,'请选择扩展生成的原始 ZIP。');
    const count=end.getUint16(10,true),start=end.getUint32(16,true);
    check(count && start<file.size-22 && file.size-start<16000000,'ZIP 目录无效。');
    const entries=new Map(),dir=new DataView(await file.slice(start,-22).arrayBuffer());
    let offset=0;
    for(let i=0;i<count;i++){
      const u16=n=>dir.getUint16(offset+n,true),u32=n=>dir.getUint32(offset+n,true);
      check(u32(0)===0x02014b50 && !u16(10) && u32(20)===u32(24),'仅支持扩展直接生成的 ZIP，请勿重新压缩。');
      const name=utf8(new Uint8Array(dir.buffer,offset+46,u16(28)));
      check(!entries.has(name),'ZIP 中存在重名文件。');
      const pos=u32(42)+30+u16(28),length=u32(24);
      check(pos+length<=start,'ZIP 记录不完整。');
      entries.set(name,{pos,length,crc:u32(16)});
      offset+=46+u16(28)+u16(30)+u16(32);
    }
    return {entries,async read(name){
      const item=entries.get(name);
      check(item,'ZIP 缺少 '+name);
      const bytes=new Uint8Array(await file.slice(item.pos,item.pos+item.length).arrayBuffer());
      let crc=0xffffffff;
      for(const byte of bytes) crc=(crc>>>8)^crcTable[(crc^byte)&255];
      check(((crc^0xffffffff)>>>0)===item.crc,name+' 校验失败，请使用原始下载文件。');
      return bytes;
    }};
  }
  function oldFields(section) {
    return section.trim().split('\n').filter(Boolean).map(line=>{
      const i=line.indexOf('　');
      check(i>0,'旧包筛选格式不完整。');
      const name=line.slice(0,i),text=line.slice(i+1);
      let values=text==='未选择'?[]:text.split(' | ');
      const range=fieldKey(name)==='year' && text.match(/^(\d{4})–(\d{4})$/);
      if(range) values=Array.from({length:+range[2]-range[1]+1},(_,i)=>String(+range[1]+i));
      return {name,measure:isMeasure(name),values,tagIds:[]};
    });
  }
  function legacyState(text) {
    const fields=text.match(/【计划筛选组合】\n([\s\S]*?)\n\n【开始时的官网筛选栏】/);
    const budget=text.match(/每批目标最多 ([\d,]+) 种/);
    const lang=text.match(/CSV 语言　(英文|中文)/);
    check(fields && budget && lang && text.includes('【未完成】'),'此旧包没有可核对的未完成计划。');
    const state=newState(oldFields(fields[1]),Number(budget[1].replaceAll(',','')),lang[1]==='英文'?'en':'zh');
    state.release=text.split(' · ')[0];
    state.error=text.split('\n').find(s=>s.includes('批未完成。'))||'旧版未完成记录';
    const plan=layout(axesOf(state.request),state.budget),iter=plan.batches();
    for (const block of text.split(/【第 \d+ 批　/).slice(1)){
      const data=block.match(/记录　(\d+) 页，(\d+) 行。/);
      const fields=oldFields(block.split('\n官网原文\n')[1]||'');
      const item=iter.next().value,observed=axesOf(fields);
      check(data && item && Object.keys(item).every(k=>matches(k,observed[k]||[],item[k])),
        '旧包存在额外拆分或条件变化，无法安全推断已完成范围。');
      state.parts.push({fields,ids:item.measure||[],count:+data[2],pages:+data[1],
        warnings:Number(block.match(/需核对的数值或区间　(\d+)/)?.[1]||0)});
      state.steps+='d';
    }
    check(state.parts.length>0 && !text.includes('更小的分组搜索') && !text.includes('改为逐项搜索'),
      '此旧版任务无法可靠自动续传。');
    return state;
  }
  function stateCheck(state) {
    check(state?.format==='gbd-checkpoint-1' && state.release===releaseName(),
      '包内 GBD 版本与当前页面不一致，请切换到同一版本。');
    check(['en','zh'].includes(state.language) && Array.isArray(state.request) &&
      state.request.every(f=>typeof f.name==='string' && Array.isArray(f.values) &&
        f.values.every(v=>typeof v==='string')) && Array.isArray(state.parts) &&
      Number.isInteger(state.budget) && state.budget>0 && state.budget<=cap &&
      Array.isArray(state.ids) && Array.isArray(state.issues) && state.starts &&
      typeof state.steps==='string' && /^[sd]*$/.test(state.steps) && state.steps.replaceAll('s','').length===state.parts.length,
      '断点文件内容无效。');
    check(state.parts.every(p=>Number.isInteger(p.count) && p.count>0 && p.count<=cap && Array.isArray(p.fields)),
      '分批记录无效。');
    const limits=yearLimits(state.request);
    if(!demo && /^(死亡或受伤原因|cause of death or injury)$/i.test(groupOf(state.request,'context')?.values[0]||''))
      check(dictionaries,'未能加载 GBD 公开词表，请检查网络后重新选择任务。');
    for(const [id,start] of Object.entries(state.starts))
      check(limits[id]===start,'无法核对指标起始年，请稍后重试。');
  }
  async function readRecovery(file,id,notify) {
    await prepareLabels();
    let state,source,pack;
    if(file) {
      const zip=await openStored(file);
      const text=utf8(await zip.read('筛选条件.txt')).replaceAll('\r','');
      state=zip.entries.has('续传.json')?JSON.parse(utf8(await zip.read('续传.json'))):legacyState(text);
      state.id=crypto.randomUUID();
      stateCheck(state);
      const names=[...zip.entries.keys()].filter(n=>/^batches\/\d+_.*\.csv$/.test(n));
      const combined=zip.entries.has('GBD_部分结果.csv')?'GBD_部分结果.csv':'GBD_网页原文.csv';
      check(names.length===state.parts.length || (!names.length && state.parts.length===1),
        '批次数与压缩包不符。');
      state.localized=combined==='GBD_部分结果.csv';
      pack=await zip.read(combined);
      const headEnd=pack.indexOf(10)+1;
      check(headEnd>0 && headEnd<65536,'合并表表头无效。');
      const [columns]=parseCSV(utf8(pack.subarray(0,headEnd)));
      let position=headEnd;
      source=async i=>{
        const bytes=names.length?await zip.read(names[i]):pack;
        const [headers,...rows]=parseCSV(utf8(bytes));
        check(headers?.length && headers.every(h=>columns.includes(h)),'分批表和合并表表头不一致。');
        const block=mergedBlock(columns,headers,rows,bytes,headEnd);
        for(const byte of block) if(pack[position++]!==byte)
          throw Error('第 '+(i+1)+' 批与合并表不一致，请核对原包。');
        if(i===state.parts.length-1) check(position===pack.length,'合并表多出未记录的行。');
        return {headers,rows};
      };
    } else {
      state=await journal('get',{id});
      stateCheck(state);
      source=async index=>{
        const data=await journal('read',{id,index});
        check(data,'本地批次不完整，请导入下载的 ZIP。');
        const [headers,rows]=JSON.parse(data);
        return {headers,rows};
      };
    }
    const pending=pendingWork(state);
    const {tasks}=pending;
    check(tasks.length || state.parts.length,'没有可恢复的批次。');
    const seen=new Set(),parts=[];
    const replay=workList({...state,steps:''});
    let i=0;
    for(const event of state.steps) {
      const task=replay.take();
      check(task,'任务记录超出原计划。');
      if(event==='s'){replay.split(task);continue;}
      notify('核对已保存批次 '+(i+1)+' / '+state.parts.length+'…');
      const meta=state.parts[i],part={...meta,...await source(i)};
      check(part.rows.length===meta.count && part.rows.every(r=>r.length===part.headers.length),
        '第 '+(i+1)+' 批行数或列数不符。');
      const expected=targetFields(state.request,task.axes);
      const missing=verifyPart(part,expected,new Set(Object.keys(task.axes)),seen);
      if(missing.length) {
        const issue=taskTitle(task)+' 已存批次未返回 '+missing.join('、');
        if(!state.issues.includes(issue)) state.issues.push(issue);
      }
      parts.push(part);
      i++;
    }
    return {state,...pending,parts,seen,imported:!!file};
  }

  function checkRecoveryScope(saved,base) {
    check(saved.length===base.length && saved.every(f=>base.filter(g=>f.name===g.name).length===1),
      '请先将官网切回原任务的页面语言、GBD 估计类型及百分比变化模式。');
    for(const field of saved) {
      const current=base.find(f=>f.name===field.name);
      if(!axisOrder.includes(groupKey(field)))
        check(sameSet(field.values,current.values),'请先将「'+field.name+'」调至 '+field.values.join('、'));
    }
  }
  function setUpRecovery() {
    const entry=$('#resume',ui), dialog=$('#recovery',ui),file=$('#resumeFile',ui);
    const status=$('#resumeStatus',ui),summary=$('#resumeSummary',ui),saved=$('#savedRuns',ui);
    const accept=$('#continueRun',ui),saveList=$('#saveList',ui);
    let review=null,serial=0;
    function reset() {
      review=null;serial++;summary.replaceChildren();
      status.textContent='选择之前下载的未完成 ZIP，或从本机保存的进度继续。';
      accept.disabled=true;saveList.hidden=true;
    }
    async function inspect(input,id) {
      reset();
      const n=serial;
      status.textContent='正在读取任务和原始筛选条件…';
      try {
        const result=await readRecovery(input,id,text=>{check(n===serial,'已取消读取。');status.textContent=text;});
        if(n!==serial) return;
        review=result;
        const {state,tasks,truncated,skipped}=review;
        const count=state.parts.reduce((sum,p)=>sum+p.count,0);
        const done=state.parts.length;
        status.textContent='已保存 '+done+' 批，共 '+numbers(count)+' 行。待补 '+(truncated?'约 ':'')+numbers(review.count)+' 批。';
        const line=text=>summary.append(make('p',text));
        line(state.release+' · '+(chinese(state.request[0].name)?'中文官网':'英文官网')+' · '+languageName(state.language)+' CSV');
        if(tasks.length) {
          const next=tasks[0];
          line('下一批　原计划第 '+next.index+' 批 · '+taskTitle(next));
          const ranges=!truncated && annualSummary(tasks);
          if(ranges) summary.append(make('p',ranges,'ranges'));
        }
        if(skipped && !truncated) {
          const starts=review.excluded.map(m=>m+' 自 '+state.starts[m]+' 年起');
          line(starts.join('，')+'。已排除早于起始年的 '+skipped+' 批。');
        }
        if(truncated) line('待补超过 20,000 批，保留续传计划，暂不生成清单。');
        if(state.error) line('上次停止　'+state.error.replace(/\s*剩余 \d+ 批未完成。$/,''));
        else if(!input && tasks.length) line('上次没有留下停止原因，已按最后保存的完整批次恢复。');
        if(state.issues.length) line('已存批次中另有 '+state.issues.length+' 条未返回提示，详见筛选说明。');
        const details=make('details');
        details.append(make('summary','核对原筛选条件'),make('p',chineseSummary(state.request)));
        summary.append(details);
        saveList.hidden=!tasks.length || truncated;
        accept.textContent=tasks.length?'补下载并合并':'重新导出已存批次';
        accept.disabled=false;
      } catch(e){if(n===serial) status.textContent='无法续传。'+e.message;}
    }
    async function listRuns() {
      saved.replaceChildren();
      if(!extension) return;
      try {
        for(const item of await journal('list')) {
          const wrap=make('div'),load=make('button',new Date(item.updated).toLocaleString('zh-CN',{hour12:false})+
            ' · '+item.done+' 批 · '+numbers(item.rows)+' 行','link');
          load.title=item.label||'本地任务';
          load.onclick=()=>inspect(null,item.id);
          const remove=make('button','移除','link');
          remove.onclick=async()=>{
            if(remove.textContent==='移除'){remove.textContent='确认移除本地记录';return;}
            await journal('remove',{id:item.id});reset();await listRuns();
          };
          wrap.append(load,remove);saved.append(wrap);
        }
      } catch{status.textContent='本机进度暂时不可用，可导入未完成 ZIP。';}
    }
    async function open(){
      if(busy || preparing || panel.open || dialog.open) return;
      reset();dialog.showModal();await listRuns();
    }
    entry.onclick=e=>{if(e.isTrusted) open();};
    file.onchange=()=>{const input=file.files[0];file.value='';if(input) inspect(input);};
    $('#pickZip',ui).onclick=()=>file.click();
    $('#closeRecovery',ui).onclick=()=>dialog.close();
    dialog.onclose=reset;
    saveList.onclick=()=>{
      if(!review || review.truncated) return;
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([remainingCSV(review.tasks)],{type:'text/csv'}));
      link.download='GBD_待补批次.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    };
    accept.onclick=async e=>{
      if(!e.isTrusted || !review || busy || preparing) return;
      const session=review;
      dialog.close();
      selectLanguage(session.state.language);
      await run({recovery:session,axes:axesOf(session.state.request),budget:session.state.budget,
        selectedIds:new Map(session.state.ids)});
    };
    return open;
  }
