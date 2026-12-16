// CSV language is independent of the GBD interface language.
  const columnNames={
    measure:['Measure','疾病负担指标','Measures','测量','度量','测量指标','衡量指标'],
    metric:['Metric','计量方式','指标','度量单位','量度','Metrics'],
    cause:['Cause','病因','原因','死因'], location:['Location','地区','地理位置','位置','地点'],
    age:['Age','年龄','年龄组'], sex:['Sex','性别'], year:['Year','年份','年','年度'],
    value:['Value','估计值','Val','Estimate','数值','值','价值','估算值'],
    upper:['Upper','上限','Upper bound','上','上界','较高','上部'],
    lower:['Lower','下限','Lower bound','降低','下','下界','较低','下部'],
    population_group:['Population Group','人口组','人群','人口群体','人口分组'],
    risk:['Risk','风险因素','风险','Risk factor'], etiology:['Etiology','病因学'],
    injury:['Injury','损伤','伤害'], impairment:['Impairment','损害','障碍'],
    sequela:['Sequela','后遗症'], year_start:['Year start','起始年份','Start year','Year_start','Year (start)','开始年份','开始年'],
    year_end:['Year end','结束年份','End year','Year_end','Year (end)','结束年'], year_range:['Year Range','年份范围','年份区间'],
    context:['GBD Estimate','GBD 估计','GBD 估算','GBD估计'],
    change:['Total percentage change','总百分比变化','总百分比变化率','总百分比变动'],version:['Version','版本']
  };
  const norm=v=>clean(String(v??'')).replace(/[–—]/g,'-').toLowerCase();
  const chinese=v=>/[\u3400-\u9fff]/.test(String(v));
  const keyByName=new Map();
  for (const [key,names] of Object.entries(columnNames)) for (const name of names) keyByName.set(norm(name),key);
  const fieldKey=name=>keyByName.get(norm(name));
  const languageName=lang=>lang==='zh'?'中文':'英文';
  const chineseMeasures=['死亡','伤残损失生命年','早死损失生命年','患病率','伤残调整生命年','发病率','孕产妇死亡比'];
  const measureText=(id,lang='zh')=>{
    const i=measures.findIndex(m=>m[0]===id);
    return i<0?id:lang==='zh'?chineseMeasures[i]:measures[i][1];
  };
  const simplePairs={
    context:[['Cause of death or injury','死亡或受伤原因'],['Risk factor','风险因素'],['Population','人口'],['All-cause mortality','全因死亡率'],
      ['Etiology','病因学'],['Impairment','损害'],['Life tables','寿命表'],['Injuries by nature','自然伤害'],['Fertility','生育率','肥力']],
    sex:[['Both','男女合计','Both sexes','合计','双','两性'],['Male','男','Males','男性'],['Female','女','Females','女性']],
    metric:[['Number','数量','数字'],['Percent','百分比'],['Rate','率'],['Years','年数']],
    location:[['Global','全球'],['China','中国'],['Japan','日本'],['United States of America','美利坚合众国','美国']],
    cause:[['All causes','所有原因','全部病因']],
    age:[['All ages','全年龄','全部','所有年龄'],['Age-standardized','年龄标准化','Age-standardised']],
    change:[['On','开启'],['Off','关闭']],
    population_group:[['All Population','全部人群','All populations'],['Pregnant','孕妇']]
  };
  if (demo) {
    simplePairs.cause.push(['Example, synthetic','示例病因（模拟）']);
    for (let i=2;i<=12;i++) simplePairs.cause.push(['Example '+i,'示例病因 '+i]);
    for (let i=1;i<=7;i++) simplePairs.location.push(['Area '+i,'模拟地区 '+i]);
    simplePairs.location.push(['Area 1–7','模拟地区 1–7']);
    simplePairs.age.push(['All ages, 50–54','全年龄、50–54 岁'],['50–54','50–54 岁']);
  }
  const terms=new Map();
  let referencePromise, dictionaries;
  function addTerm(type,alias,entry,rank) {
    if (alias===undefined || alias===null || alias==='') return;
    const key=type+'|'+norm(alias);
    const hits=terms.get(key);
    if (!hits || hits.rank<rank) terms.set(key,{rank,items:[entry]});
    else if (rank===hits.rank&&!hits.items.includes(entry)) hits.items.push(entry);
  }
  for (const [type,rows] of Object.entries(simplePairs)) for (const pair of rows) {
    const entry={en:pair[0],zh:pair[1]};
    for (const alias of pair) addTerm(type,alias,entry,1);
  }
  async function prepareLabels() {
    if (demo) return;
    if (referencePromise) return referencePromise;
    // Only public label dictionaries, never query parameters or table records.
    const load=async lang=>{
      const response=await fetch(home+'php/metadata/?language='+lang,{
        redirect:'error',signal:AbortSignal.timeout(10000)
      });
      if (!response.ok) throw new Error('GBD metadata unavailable');
      const {data}=await response.json();
      if (!data?.location || !data?.cause || !data?.age) throw new Error('GBD metadata invalid');
      return data;
    };
    referencePromise=Promise.all(['en','zh'].map(load)).then(([en,zh])=>{
      dictionaries={en,zh};
      for (const type of ['cause','location','age','sex','metric','population_group','rei','sequela','measure']) {
        for (const [id,a] of Object.entries(en[type]||{})) {
          const b=zh[type]?.[id];
          if (a?.name==null || b?.name==null) continue;
          const entry={id,en:clean(String(a.name)),zh:clean(String(b.name))};
          for (const source of [a,b]) {
            addTerm(type,source.name,entry,3);
            for (const k of ['label','medium_name','short_name','name_title']) {
              if (typeof source[k]==='string') addTerm(type,source[k],entry,2);
            }
          }
        }
      }
      return true;
    }).catch(()=>{referencePromise=null;return false;});
    return referencePromise;
  }
  function translateValue(type,v,lang,field) {
    if (!v || ['year','value','upper','lower','year_start','year_end','year_range','version'].includes(type)) return v;
    if (type==='measure') {
      const id=measureId(v);
      if (id) return measureText(id,lang);
    }
    const key=['risk','injury','etiology','impairment'].includes(type)?'rei':type;
    const hits=terms.get(key+'|'+norm(v))?.items || [];
    if (hits.length) {
      const names=[...new Set(hits.map(row=>row[lang]))];
      if (names.length===1) {
        if (lang==='zh' && names[0]==='All Population') return '全部人群';
        if (lang==='zh' && names[0]==='Pregnant') return '孕妇';
        return names[0];
      }
      // Same translated name for two localities: resolve only with an explicit selected ID.
      if (field?.tagIds?.length===field?.values?.length && field?.tagIds?.length) {
        const matched=hits.filter(r=>field.tagIds.includes(r.id));
        if (matched.length===1) return matched[0][lang];
      }
      return null;
    }
    if (/^[\d\s.,+<>%–—-]+$/.test(v)) return v;
    return null;
  }
  function chineseSummary(fields) {
    return fields.map(f=>{
      const key=f.measure?'measure':fieldKey(f.name);
      const label=columnNames[key]?.[1] || f.name;
      const values=f.values.map(v=>translateValue(key,v,'zh',f)||v);
      return label+'　'+(values.join('、')||'未选择');
    }).join('\r\n');
  }
  function localizeParts(job) {
    const target=job.language;
    const issues=new Set();
    const converted=job.parts.map(part=>{
      const from=part.headers.some(h=>chinese(h)&&fieldKey(h))?'zh':'en';
      if (from===target && target==='en' && part.headers.every(h=>!fieldKey(h)||columnNames[fieldKey(h)][0]===h)) return part;
      const specs=part.headers.map(h=>{
        const key=fieldKey(h);
        const title=columnNames[key]?.[target==='zh'?1:0];
        if (!title && from!==target) issues.add('列名 '+h);
        return {key,title:title||h,field:part.fields.find(f=>fieldKey(f.name)===key),cache:new Map()};
      });
      const headers=specs.map(o=>o.title);
      if (new Set(headers).size!==headers.length) issues.add('同名列');
      const rows=part.rows.map(row=>row.map((v,i)=>{
        const {key,field,cache}=specs[i];
        if (['year','value','upper','lower','year_start','year_end','year_range','version'].includes(key) ||
            (from===target && (target==='en'||!['measure','population_group'].includes(key)))) return v;
        if (cache.has(v)) return cache.get(v);
        const mapped=translateValue(key,v,target,field);
        if (mapped==null && from!==target) issues.add(part.headers[i]+' / '+v);
        cache.set(v,mapped??v);
        return mapped??v;
      }));
      return {...part,headers,rows};
    });
    // Never present a mixed-language or partially converted archive as a successful translation.
    if (issues.size) {
      job.unmapped=true;
      job.failed.push('无法唯一匹配 '+issues.size+' 个标签，已保留网页原文。请在官网改用目标语言后重新查询。'+
        '需核对：'+[...issues].slice(0,8).join('、'));
    } else job.parts=converted;
  }
