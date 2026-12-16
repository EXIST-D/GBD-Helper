// Only this extension's content script can access checkpoints. Each
// transaction commits the verified batch and cursor together.
function database(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('gbd-checkpoints',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('runs');
      req.result.createObjectStore('parts');
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function checkpointOperation({op,id,index,meta,data}) {
  const db=await database();
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(['runs','parts'],['save','remove'].includes(op)?'readwrite':'readonly');
      const runs=tx.objectStore('runs'),parts=tx.objectStore('parts');
      let req;
      if(op==='list') req=runs.getAll();
      else if(op==='read') req=parts.get([id,index]);
      else if(op==='get') req=runs.get(id);
      else if(op==='save') {
        if(data!=null) parts.put(data,[id,index]);
        if(meta) runs.put(meta,id);
      } else if(op==='remove'){
        parts.delete(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]));
        runs.delete(id);
      } else throw Error('无效操作');
      tx.oncomplete=()=>{
        const result=req?.result;
        resolve(op==='list'?result.map(m=>({id:m.id,updated:m.updated,done:m.parts.length,
          rows:m.parts.reduce((n,p)=>n+p.count,0),label:m.request.find(f=>f.measure)?.values.join('、'),
          error:m.error})).sort((a,b)=>b.updated-a.updated):result);
      };
      tx.onabort=()=>reject(tx.error||Error('本地存储空间不足'));
    });
  } finally {db.close();}
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id || msg?.app!=='gbd-progress' ||
    !sender.url?.startsWith('https://vizhub.healthdata.org/gbd-results')) return;
  checkpointOperation(msg).then(data=>reply({ok:true,data}),err=>reply({ok:false,error:err.message}));
  return true;
});
