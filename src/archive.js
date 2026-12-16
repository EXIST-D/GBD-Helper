// Store UTF-8 files in one standard ZIP so the browser requests a single download.
  const encode = s=>new TextEncoder().encode(s);
  const crcTable=Array.from({length:256},(_,i)=>{
    let c=i;
    for (let j=0;j<8;j++) c=(c>>>1)^((c&1)?0xedb88320:0);
    return c>>>0;
  });
  function zip(files,now) {
    const local=[],central=[];
    let offset=0,centralSize=0;
    const time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
    const day=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
    const header=(size,fields)=>{
      const bytes=new Uint8Array(size),v=new DataView(bytes.buffer);
      for (const [pos,val,width] of fields) {
        if (width===4) v.setUint32(pos,val,true);
        else v.setUint16(pos,val,true);
      }
      return bytes;
    };
    for (const [path,data] of files) {
      const name=encode(path);
      let crc=0xffffffff;
      for (const byte of data) crc=(crc>>>8)^crcTable[(crc^byte)&255];
      crc=(crc^0xffffffff)>>>0;
      const meta=[[4,20],[6,0x800],[10,time],[12,day],[14,crc,4],[18,data.length,4],[22,data.length,4],[26,name.length]];
      local.push(header(30,[[0,0x04034b50,4],...meta]),name,data);
      central.push(header(46,[[0,0x02014b50,4],[4,20],...meta.map(([p,x,w])=>[p+2,x,w]),[42,offset,4]]),name);
      offset+=30+name.length+data.length;
      centralSize+=46+name.length;
    }
    const end=header(22,[[0,0x06054b50,4],[8,files.length],[10,files.length],[12,centralSize,4],[16,offset,4]]);
    return new Blob([...local,...central,end],{type:'application/zip'});
  }
  function csvBytes(headers,rows) {
    return encode('\uFEFF'+[headers,...rows].map(r=>r.map(safeCell).join(',')).join('\r\n')+'\r\n');
  }
  function mergedBlock(columns,headers,rows,bytes,headerLength){
    const indices=columns.map(h=>headers.indexOf(h));
    return indices.every((col,i)=>i===col)?
      bytes.subarray(bytes.indexOf(10)+1):
      csvBytes(columns,rows.map(row=>indices.map(i=>i<0?'':row[i]))).subarray(headerLength);
  }
  const describe=fields=>fields.map(f=>f.name+'　'+((groupKey(f)==='year'?compact('year',f.values):f.values.join(' | '))||'未选择')).join('\r\n');
  function downloadArchive(job) {
    const {base,plan,parts,failed,notes}=job;
    const now=new Date();
    const date=[now.getFullYear(),now.getMonth()+1,now.getDate(),now.getHours(),now.getMinutes(),now.getSeconds()]
      .map(x=>String(x).padStart(2,'0')).join('');
    const n=parts.reduce((sum,p)=>sum+p.rows.length,0);
    const incomplete=failed.length>0;
    const release=releaseName();
    const lines=[release+' · '+(incomplete?'部分完成':'完成'),
      '开始时间　'+job.start.toLocaleString('zh-CN',{hour12:false}),
      '导出时间　'+now.toLocaleString('zh-CN',{hour12:false}),
      'CSV 语言　'+(job.unmapped?'网页原文，未完成语言转换':languageName(job.language)),
      '来源　'+(demo?'虚构数据，仅用于测试':home),
      '结果　'+parts.length+' 批，共 '+n+' 行，按网页显示精度保存。',
      '计划指标　'+(plan.length?plan.join('、'):'使用当前结果表'),
      '','【中文筛选条件】',chineseSummary(job.request),'','【计划筛选组合】',describe(job.request),
      '','【开始时的官网筛选栏】',describe(base),''];
    if (incomplete) lines.push('【未完成】',...failed,'');
    if (notes.length) lines.push('【注意】',...notes,'');
    const files=[];
    const columns=[...new Set(parts.flatMap(p=>p.headers))];
    const combined=[csvBytes(columns,[])];
    let byteLength=combined[0].length;
    let rowStart=1;
    for (const [i,p] of parts.entries()) {
      const num=String(i+1).padStart(2,'0');
      const safeName=p.ids.join('_').replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,88)||'data';
      const file='batches/'+num+'_'+safeName+'.csv';
      lines.push('【第 '+(i+1)+' 批　'+(p.ids.join('、')||'当前表格')+'】',
        '记录　'+p.pages+' 页，'+p.rows.length+' 行。合并表数据行 '+rowStart+'–'+(rowStart+p.rows.length-1)+'（不含表头）。',
        '需核对的数值或区间　'+p.warnings+' 行。',chineseSummary(p.fields),'官网原文',describe(p.fields),'');
      const bytes=csvBytes(p.headers,p.rows);
      if (parts.length>1) files.push([file,bytes]);
      rowStart+=p.rows.length;
      const block=mergedBlock(columns,p.headers,p.rows,bytes,combined[0].length);
      combined.push(block);
      byteLength+=block.length;
    }
    files.unshift(['筛选条件.txt',encode('\uFEFF'+lines.join('\r\n'))]);
    if(incomplete && job.state){
      files.push(['续传.json',encode(JSON.stringify(job.state))]);
      try {
        const {tasks,truncated}=pendingWork(job.state);
        if(tasks.length && !truncated) files.push(['待补批次.csv',remainingCSV(tasks)]);
      } catch { /* Large jobs retain the compact journal for recovery. */ }
    }
    if(n) {
      const merged=new Uint8Array(byteLength);
      let pos=0;
      for(const chunk of combined){merged.set(chunk,pos);pos+=chunk.length;}
      files.unshift([job.unmapped?'GBD_网页原文.csv':incomplete?'GBD_部分结果.csv':'GBD.csv',merged]);
    }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(zip(files,now));
    a.download=(demo?'DEMO_':'')+'GBD_'+(job.unmapped?'原文_':job.language.toUpperCase()+'_')+(incomplete?'未完成_':'')+date+'_'+n+'rows.zip';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    return n;
  }
