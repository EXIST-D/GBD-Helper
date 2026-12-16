// Axes carry selected values only. No Cartesian product of individual rows is materialized.
  const defaultBudget=10000;
  const cap=100000;
  const numbers=n=>n.toLocaleString('en-US');
  const axesOf=fields=>Object.fromEntries(fields.filter(f=>axisOrder.includes(groupKey(f)))
    .map(f=>[groupKey(f),f.measure?f.values.map(measureCode):[...f.values]]));
  const sizeOf=axes=>Object.values(axes).reduce((n,v)=>n*Math.max(1,v.length),1);
  const labelsOf=k=>columnNames[k]?.[1]||k;
  const compact=(key,values)=>{
    if (key==='year' && values.length>1 && values.every((v,i)=>/^\d{4}$/.test(v)&&(!i||Number(v)===Number(values[i-1])+1)))
      return values[0]+'–'+values.at(-1);
    return values.join('、');
  };
  const pieces=(values,size)=>Array.from({length:Math.ceil(values.length/size)},(_,i)=>values.slice(i*size,(i+1)*size));
  function measureGroups(axes) {
    if (!axes.measure?.length) return [axes];
    const ids=axes.measure;
    const main=pieces(ids.filter(id=>id!=='MMR'),2).map(measure=>({...axes,measure}));
    if (ids.includes('MMR')) {
      const mmr={...axes,measure:['MMR']};
      // Only narrow the request if it already includes the permitted values.
      for (const [key,value] of [['metric','Rate'],['sex','Female']]) {
        const match=axes[key]?.find(v=>token(key,v)===norm(value));
        if (match) mmr[key]=[match];
      }
      main.push(mmr);
    }
    return main;
  }
  const priority=['year','year_range','location','cause','age','sex','metric','measure'];
  function layout(axes,budget) {
    const limit=Math.max(1,Math.min(cap,Math.trunc(budget)||defaultBudget));
    const blocks=measureGroups(axes).map(block=>{
      let largest=sizeOf(block), count=1;
      const cuts=[];
      for (const key of priority) {
        const n=block[key]?.length||0;
        if (n<=1 || largest<=limit) continue;
        const step=Math.max(1,Math.floor(limit/(largest/n)));
        cuts.push([key,step]);
        count*=Math.ceil(n/step);
        largest=largest/n*step;
      }
      return {block,cuts,count};
    });
    function* expand(block,cuts,i=0) {
      if (i===cuts.length) {yield block;return;}
      const [key,step]=cuts[i];
      for (const chunk of pieces(block[key],step)) yield* expand({...block,[key]:chunk},cuts,i+1);
    }
    function* batches() {
      for (const {block,cuts} of blocks) yield* expand(block,cuts);
    }
    return {count:blocks.reduce((n,b)=>n+b.count,0),batches,limit,
      total:blocks.reduce((n,b)=>n+sizeOf(b.block),0),
      keys:[...new Set(blocks.flatMap(b=>b.cuts.map(([k])=>k)))]};
  }
  function subdivide(axes) {
    // A display warning can occur well below the estimated request size.
    const key=['measure',...priority].find(k=>axes[k]?.length>1);
    if (!key) return [];
    return pieces(axes[key],Math.ceil(axes[key].length/2)).map(v=>({...axes,[key]:v}));
  }
  function batchLabel(axes,request) {
    const selected=axes.measure?.join(' + ')||'当前条件';
    const details=priority.filter(k=>k!=='measure' && axes[k] && !matches(k,axes[k],request[k]||[]))
      .map(k=>labelsOf(k)+' '+compact(k,axes[k]));
    return [selected,...details].join(' · ');
  }
  function targetFields(base,axes) {
    return base.map(f=>{
      const key=groupKey(f);
      return axes[key]?{...f,values:axes[key],tagIds:[]}:f;
    });
  }
  function checkSnapshot(base,current) {
    check(base.length===current.length && base.every((f,i)=>f.name===current[i].name && sameSet(f.values,current[i].values)),
      '打开面板后官网筛选已变化，请关闭并重新打开分批筛选。');
  }
  // Bind each row to its actual search before allowing it into the combined CSV.
  function verifyPart(part,fields,strict,seen) {
    const columns=part.headers.map(fieldKey);
    const numerical=numericColumns(part.headers);
    const dims=part.headers.map((name,i)=>({id:columns[i]||name,i})).filter(o=>!numerical.includes(o.i))
      .sort((a,b)=>a.id.localeCompare(b.id));
    const validators=[];
    for (const field of fields) {
      const key=groupKey(field);
      if (!axisOrder.includes(key)||!field.values.length) continue;
      const index=columns.indexOf(key);
      const ends=[columns.indexOf('year_start'),columns.indexOf('year_end')];
      const paired=key==='year_range' && !ends.includes(-1);
      if (index<0 && !paired) {
        check(!strict.has(key),'结果表缺少 '+field.name+'，无法核对分批范围。');
        continue;
      }
      const permitted=new Set(field.values.map(v=>token(key,v)));
      const cache=new Map();
      validators.push({key,permitted,present:new Set(),value:row=>{
        const raw=paired?row[ends[0]]+'-'+row[ends[1]]:row[index];
        if (!cache.has(raw)) cache.set(raw,token(key,raw));
        return cache.get(raw);
      }});
    }
    const keys=new Set();
    const canonical=dims.map(d=>{
      const cache=new Map();
      return row=>{
        const value=row[d.i];
        if(!cache.has(value)) cache.set(value,columns[d.i]?token(d.id,value):value);
        return cache.get(value);
      };
    });
    for (const row of part.rows) {
      for (const rule of validators) {
        const v=rule.value(row);
        check(rule.permitted.has(v),'结果中有超出本批范围的'+labelsOf(rule.key)+'（'+v+'），本批未写入。');
        rule.present.add(v);
      }
      const signature=JSON.stringify(canonical.map(get=>get(row)));
      check(!keys.has(signature) && !seen.has(signature),'不同批次返回了重复的维度组合，本批未写入。');
      keys.add(signature);
    }
    for (const k of keys) seen.add(k);
    return validators.flatMap(({key,permitted,present})=>[...permitted].filter(x=>!present.has(x))
      .map(x=>labelsOf(key)+' '+x));
  }
