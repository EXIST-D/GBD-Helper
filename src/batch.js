  const batchName=ids=>ids.join(' + ');
  let submitted=null;
  let manualChange=false;
  document.addEventListener('click',e=>{
    if (e.target.closest?.('button')===searchButton()) submitted=signature();
  },true);
  function userChange(event) {
    if (busy && event.isTrusted && !event.target.closest?.('.ant-modal,[role=dialog]') && event.target!==host &&
        event.target.closest?.('.ant-select-dropdown,.resizable-sider,.ant-drawer-content,.ant-layout-sider,.data-table')) {
      manualChange=true;
      stopped=true;
    }
  }
  for (const type of ['pointerdown','keydown']) document.addEventListener(type,userChange,true);

  function checkScope(job,actual,ids) {
    const {base}=job;
    const changed=compareFields(base,actual).filter(name=>{
      // Some measures have a shorter official series. Only allow a strict
      // subset of explicitly listed years, and flag the missing years.
      if (!/^(years?|年份|年|年度)$/i.test(name)) return true;
      const source=base.find(f=>f.name===name)?.values || [];
      const years=actual.find(f=>f.name===name)?.values || [];
      if (!years.length || !source.every(y=>/^\d{4}$/.test(y)) || !years.every(y=>source.includes(y))) return true;
      const missing=source.filter(y=>!years.includes(y));
      if (missing.length) job.failed.push(batchName(ids)+' 的年份被官网缩减，未选入 '+missing.join('、')+'。其余年份按实际条件下载。');
      return false;
    });
    if (!changed.length) return '';
    // In GBD Results selecting MMR alone changes Metric and Sex automatically.
    const allowed=ids.length===1 && ids[0]==='MMR' && changed.every(name=>{
      const original=base.find(f=>f.name===name)?.values || [];
      const values=actual.find(f=>f.name===name)?.values || [];
      if (values.length!==1) return false;
      if (/^(metric|指标|度量单位)$/i.test(name)) return /^(rate|率)$/i.test(values[0]) &&
        original.some(v=>/^(rate|率)$/i.test(v));
      if (/^(sex|性别)$/i.test(name)) return /^(female|females|女|女性)$/i.test(values[0]) &&
        original.some(v=>/^(both|both sexes|female|females|合计|两性|全部|女性|女)$/i.test(v));
      return false;
    });
    check(allowed,'官网改变了 '+changed.join('、')+'，已停止，避免混合不同筛选范围。');
    return 'MMR 使用官网自动限定的 Rate、Female。请与原筛选条件对照。';
  }
  async function searchAndRead(ids,expected,prefix) {
    await checkpoint();
    const search=searchButton();
    check(!disabled(search),'官网搜索不可用，请检查必填条件或登录状态。');
    const old=first('.data-table');
    const oldText=old?.textContent;
    let seenLoading=false,updated=false;
    const observer=new MutationObserver(events=>{
      if (loading()) seenLoading=true;
      if (events.some(e=>e.target.closest?.('.data-table tbody') && (e.type==='characterData'||e.addedNodes.length))) updated=true;
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','disabled'],characterData:true});
    try {
      say(prefix+'正在搜索…');
      search.click();
      await wait(demo?20:350);
      await until(()=>{
        if (loading()) { seenLoading=true; return false; }
        if (tooMany()) return true;
        const current=first('.data-table');
        if (!current) return false;
        const changed=seenLoading || updated || current!==old || current.textContent!==oldText;
        if (!changed) return false;
        const page=readPage();
        if (!page) return false;
        const idx=page.headers.findIndex(isMeasure);
        return !ids.length || (idx>=0 && page.rows.every(r=>ids.includes(measureCode(r[idx]))));
      },demo?3500:45000,'未等到与本批指标一致的新表，可能没有数据或加载超时。');
      if (tooMany()) return null;
      check(expected===signature(),'搜索期间条件发生变化，本批未保存。');
      return await readTable(prefix,expected);
    } finally { observer.disconnect(); }
  }
  const writeOrder=['measure','metric','cause','location','age','sex','year','year_range'];
  async function applyAxes(axes,original,touched,bindings) {
    // Reduce an oversized year range before touching other selectors. Some
    // portals will not open while clipped by the fixed warning at the bottom.
    const order=writeOrder.slice();
    if (tooMany() && axes.year && axes.year.length<(original.year?.length||0))
      order.unshift('year');
    for (const key of order) {
      const wanted=axes[key];
      if (!wanted) continue;
      if (key!=='measure' && !touched.has(key) && matches(key,wanted,original[key]||[])) continue;
      touched.add(key);
      await writeGroup(key,wanted,bindings);
    }
    return snapshot();
  }
  async function download(custom) {
    await checkpoint();
    manualChange=false;
    const language=outputLanguage;
    await prepareLabels();
    await checkpoint();
    check(!loading(),'请等页面加载完成再下载。');
    const base=await snapshot();
    const recovery=custom?.recovery;
    if(recovery) checkRecoveryScope(recovery.state.request,base);
    else if(custom) checkSnapshot(custom.base,base);
    const original=axesOf(base);
    const request=custom?.axes||original;
    const plan=request.measure||[];
    const batch=!!custom || tooMany() || plan.length>3 || sizeOf(request)>cap;
    const job={base,plan,language,start:new Date(),parts:[],failed:[],notes:[],request:targetFields(base,request)};
    if(recovery) {job.parts=recovery.parts;job.request=recovery.state.request;}
    const seen=recovery?.seen||new Set();
    if (!batch) {
      check(!submitted || submitted===signature(),'筛选已变更，请先点 Search 更新结果表。');
      const part=await readTable('',signature());
      if (!part) return download({base,axes:request,budget:defaultBudget});
      const missing=verifyPart(part,base,new Set(['measure']),seen);
      if (missing.length) job.notes.push('当前结果未出现 '+missing.join('、')+'，请核对。');
      job.parts.push({...part,ids:plan,fields:base});
    } else {
      check(searchButton(),'请登录并展开官网左侧搜索栏。');
      check(Object.values(request).every(v=>v.length),'还有未选择的分组，请在分批筛选中补全条件。');
      if (request.location?.length>1 || request.location?.some(v=>locationEntries(v).length>1) ||
          request.cause?.length>1) await loadHierarchy();
      const location=liveField('location');
      const baseLocation=groupOf(base,'location');
      const originalIDs=new Map(location ? levelIds(location,original.location||[]) : []);
      if (baseLocation && baseLocation.tagIds?.length===baseLocation.values.length)
        baseLocation.values.forEach((v,i)=>originalIDs.set(v,baseLocation.tagIds[i]));
      const planIDs=new Map([...originalIDs,...(location ? levelIds(location,request.location||[]) : []),
        ...(custom?.selectedIds||[])]);
      const state=job.state=recovery?.state||newState(job.request,custom?.budget||defaultBudget,language,planIDs);
      const runner=workList(state);
      const program=runner.plan;
      const touched=new Set();
      let current,completed=job.parts.length,expected=runner.slots;
      if(program.count<=20000) expected=completed+pendingWork(state).count;
      const skip=Object.entries(state.starts).filter(([id,start])=>plan.includes(id) && request.year?.some(y=>+y<start));
      if(skip.length) job.notes.push('根据官网起始年份排除更早的组合。'+skip.map(([m,y])=>m+' 自 '+y+' 年').join('、')+'。');
      job.notes.push('按筛选项估算 '+numbers(program.total)+' 种组合，每批目标最多 '+numbers(program.limit)+' 种。初始计划 '+program.count+' 批。');
      if(recovery) job.notes.push('续传前已验证 '+completed+' 批，'+numbers(job.parts.reduce((n,p)=>n+p.rows.length,0))+
        ' 行。本次待补 '+recovery.count+' 批。'+(state.error?'原中断记录　'+state.error:''));
      if (plan.includes('MMR')) job.notes.push('孕产妇死亡比单独查询，受官网计量方式、性别和年份限制。');
      if (recovery?.imported && extension) {
        say('正在本机保存已核对的历史批次…');
        try {
          for(const [index,p] of job.parts.entries()){
            await checkpoint();
            await journal('save',{id:state.id,index,data:JSON.stringify([p.headers,p.rows])});
          }
        } catch(e){
          await journal('remove',{id:state.id}).catch(()=>{});
          await checkpoint();
          job.cacheFailed=true;
          job.notes.push('导入历史批次时本地缓存不可用，请保留 ZIP。');
        }
      }
      await persist(job);
      try {
        while ((current=runner.take())) {
          const axes=current.axes;
          await checkpoint();
          const name=batchLabel(axes,request);
          const prefix='第 '+(completed+1)+' / '+expected+' 批 · '+name.slice(0,76)+'　';
          say(prefix+'应用筛选…');
          const actual=await applyAxes(axes,original,touched,planIDs);
          const ids=axes.measure||[];
          const fields=targetFields(base,axes);
          check(matches('measure',measureIds(actual),ids),'官网实际勾选的指标与计划不一致。');
          const scopeProblems=[];
          const notice=checkScope({base:fields,failed:scopeProblems},actual,ids);
          await verifyLocations(actual,planIDs);
          if (notice) job.notes.push(notice);
          const key=signature();
          let part=null;
          if(!tooMany()){
            try {part=await searchAndRead(ids,key,prefix);}
            catch(err){
              if(!err.retryPage || stopped || quotaReached || manualChange) throw err;
              await checkpoint();
              check(key===signature(),'等待翻页时筛选条件已改变，停止重试。');
              const reason=prefix+err.message+' 整批重试一次。';
              state.error=reason;
              job.notes.push(reason);say(reason,true);
              await persist(job);
              await wait(demo?80:1600);
              await checkpoint();
              checkSnapshot(actual,await snapshot());
              part=await searchAndRead(ids,key,prefix+'重试 · ');
            }
          }
          if (!part) {
            const slots=runner.slots;
            runner.split(current);
            expected+=runner.slots-slots;
            state.steps+='s';
            job.notes.push(name+' 选项过多，改为'+(ids.length>1?'逐项搜索':'更小的分组搜索')+'。');
            await persist(job);
            current=null;
            continue;
          }
          await checkpoint();
          checkSnapshot(actual,await snapshot());
          const strict=new Set([...touched,...program.keys]);
          const missing=verifyPart(part,actual,strict,seen);
          if(missing.length) scopeProblems.push(name+' 未返回 '+missing.join('、')+'，请核对可用范围。');
          let completedPart={...part,ids,fields:actual};
          if(state.localized){
            const staged={language,parts:[completedPart],failed:[]};
            localizeParts(staged);
            check(!staged.unmapped,'本批无法转换到历史 CSV 的语言，未写入。请核对官网词表和同名地区。');
            completedPart=staged.parts[0];
          }
          state.issues.push(...scopeProblems);
          job.parts.push(completedPart);
          state.parts.push(partInfo(completedPart));
          state.steps+='d';
          state.error='';
          completed++;
          current=null;
          await persist(job,completedPart);
          if (completed<expected) await wait(demo?35:950);
        }
        check(completed,'所选年份均早于对应指标的起始年，没有可下载的组合。');
      } catch (err) {
        const remaining=expected-completed;
        state.error=(current?batchLabel(current.axes,request)+'　':'')+err.message+' 剩余 '+remaining+' 批未完成。';
        job.failed.push(state.error);
        await persist(job);
      } finally {
        job.failed.push(...state.issues);
        if (touched.size && !stopped && !manualChange && !quotaReached) {
          try {
            await checkpoint();
            // A task can start with an empty required Location. Restoring
            // that empty value would undo the last valid selection.
            const keepLocation=original.location?.length===0 && touched.has('location');
            const restore={...original};
            if (keepLocation) delete restore.location;
            const restored=await applyAxes(restore,original,touched,originalIDs);
            const comparable=fields=>keepLocation?fields.filter(f=>groupKey(f)!=='location'):fields;
            checkSnapshot(comparable(base),comparable(restored));
            if (keepLocation && groupOf(restored,'location')?.values.length)
              job.notes.push('开始时官网地区为空，已保留当前地区选择。');
          } catch {job.notes.push('未能还原全部原始筛选条件，继续搜索前请核对官网左栏。');}
        } else if (touched.size) job.notes.push('操作中止，请复核左栏当前设置。');
      }
    }
    if (!job.parts.length) throw new Error([...job.failed,...job.notes.filter(s=>/还原|中止/.test(s))].join(' ')||'没有可以保存的结果。');
    seen.clear();
    localizeParts(job);
    const total=downloadArchive(job);
    if(extension && job.state && !job.failed.length) await journal('remove',{id:job.state.id}).catch(()=>{});
    const warn=job.cacheFailed || job.failed.length || job.parts.some(p=>p.warnings) || job.notes.some(t=>/复核|还原|中止|未出现/.test(t));
    say((job.unmapped?'已保存原文。':job.failed.length?'部分完成。':'已生成'+languageName(job.language)+' ZIP。')+job.parts.length+' 批，'+total+' 行。'+
      (job.failed[0] || (warn?'请核对筛选说明。':'已附筛选条件。'))+
      (job.cacheFailed?' 本机进度保存失败，请保留 ZIP。':job.state?.error && extension?' 可用「断点续传」继续。':'')+
      (batch?' 请重新搜索后再使用结果表。':''),!!warn);
  }
