// Keep the taxonomy separate from the selected values. A parent checkbox is
// one GBD estimate, while the adjacent disclosure only opens its children.
  function catalogTree(g,field) {
    if (demo && (g.key==='location'||g.key==='cause')) {
      const size=Math.ceil(g.options.length/2);
      g.roots=['A','B'].map((name,i)=>{
        const group={id:'demo'+name,depth:0,zh:'模拟'+labelsOf(g.key)+' '+name+' 组',children:[]};
        group.en=group.zh;
        group.children=g.options.slice(size*i,size*(i+1)).map(o=>({...o,depth:1,parent:group,children:[],selectable:true}));
        return group;
      });
      g.options=g.roots.flatMap(n=>n.children);
      g.expanded=new Set(g.roots.map(n=>n.id));
      g.byID=new Map(g.roots.map(n=>[n.id,n]));
      g.levels=[];
      return;
    }
    if (!g.forest?.length || !g.candidates) return;
    const key=g.key, records=catalogFor(field)[key];
    const hasIDs=field.tagIds?.length===field.values.length;
    const roots=[],nodes=[],path=new Set();
    const build=(item,parent,depth)=>{
      const id=String(item.id);
      if (depth>15 || path.has(id)) return null;
      const r=records[id];
      const value=r?.name;
      const en=dictionaries.en[key]?.[id]?.name||value||id;
      const zh=dictionaries.zh[key]?.[id]?.name||value||en;
      const node={id:key+'#'+id,ref:id,value,zh,en,depth,parent,children:[],
        search:norm([en,zh,r?.short_name,r?.medium_name].join(' ')),selectable:!!selectableRecord(r)};
      if (node.selectable) {
        nodes.push(node);
      }
      path.add(id);
      node.children=(item.children||[]).map(next=>build(next,node,depth+1)).filter(Boolean);
      path.delete(id);
      return node.selectable||node.children.length?node:null;
    };
    for(const item of g.forest){
      const root=build(item,null,0);
      if(root) roots.push(root);
    }
    if(!nodes.length) return;
    const active=new Set();
    const levelSelection=new Map(key==='location'?levelIds(field,field.values):[]);
    // Never conflate same-name places. An unresolved existing selection
    // remains visible in its own row until the user identifies it on GBD.
    for (const value of field.values) {
      const hits=nodes.filter(n=>token(key,n.value)===token(key,value));
      const selected=hits.length===1?hits[0]:hits.find(n=>hasIDs?field.tagIds.includes(n.ref):levelSelection.get(value)===n.ref);
      if (selected) active.add(selected.id);
      else {
        const node={id:'original#'+nodes.length,value,zh:itemName(key,value),en:itemName(key,value,'en'),
          depth:0,children:[],selectable:true,unresolved:hits.length>1,search:norm(value)};
        nodes.push(node);roots.push(node);active.add(node.id);
      }
    }
    // Labels outside the official hierarchy may be internal grouping
    // records. Only preserve them if actually selected in the sidebar.
    g.byID=new Map();
    function index(n){g.byID.set(n.id,n);n.children.forEach(index);}
    roots.forEach(index);
    g.options=nodes;
    g.selected=active;
    g.roots=roots;
    g.expanded=new Set(roots.filter(r=>r.children.length && r.ref!=='custom').map(r=>r.id));
    g.levels=[];
    const level=(name,items)=>{
      if (items.length) g.levels.push({name,items});
    };
    if(key==='location') {
      const global=roots.find(n=>n.ref==='1')||roots[0];
      const supers=global.children.filter(n=>n.children.length);
      const regions=supers.flatMap(n=>n.children);
      level('国家和地区',regions.flatMap(n=>n.children).filter(n=>n.selectable));
      level('GBD 区域',regions.filter(n=>n.selectable));
      level('GBD 超级区域',supers.filter(n=>n.selectable));
    } else {
      for(let d=1;d<=4;d++) level(d+' 级',nodes.filter(n=>n.depth===d));
      level('最详细病因',nodes.filter(n=>Number(records[n.ref]?.most_detailed)===1));
    }
  }
  function renderTree(g,term) {
    const box=$('#levels',ui);
    box.replaceChildren();
    box.hidden=!g.levels.length || !!term;
    if(!box.hidden) {
      box.append(make('span','仅选'));
      for (const {name,items} of g.levels) {
        const btn=make('button',name+' '+items.length);
        btn.type='button';
        btn.title='用这 '+items.length+' 项替换当前组的选择';
        const selected=items.length===g.selected.size && items.every(o=>g.selected.has(o.id));
        btn.setAttribute('aria-pressed',String(selected));
        btn.onclick=()=>{
          g.selected=new Set(items.map(o=>o.id));
          list.scrollTop=0;
          drawChoices();
        };
        box.append(btn);
      }
    }
    const fragment=document.createDocumentFragment();
    const matching=new Set(shown.map(o=>o.id));
    const visibleIds=new Set();
    if(term) for(const item of shown) for(let p=item;p;p=p.parent) visibleIds.add(p.id);
    const remember=(fn,focus)=>{
      const y=list.scrollTop;
      fn();drawChoices();
      list.scrollTop=y;
      if(focus) all('button',list).find(b=>b.dataset.open===focus)?.focus({preventScroll:true});
    };
    const add=node=>{
      if (term && !visibleIds.has(node.id)) return;
      const {id,depth,children}=node;
      const entry=make('div','','branch');
      entry.style.setProperty('--level',String(depth));
      const expanded=term?true:g.expanded.has(id);
      const childValues=children.filter(o=>o.selectable);
      if (children.length) {
        const open=make('button','','disclose');
        open.type='button';
        open.dataset.open=id;
        open.setAttribute('aria-label',(expanded?'收起':'展开')+node.zh);
        open.setAttribute('aria-expanded',String(expanded));
        open.disabled=!!term;
        open.onclick=()=>remember(()=>expanded?g.expanded.delete(id):g.expanded.add(id),id);
        entry.append(open);
      } else entry.append(make('i','','spacer'));
      const row=make('label'),text=make('span',node.zh);
      if (node.selectable) {
        const input=make('input');
        input.type='checkbox';
        input.name='group-option';
        input.value=node.value;
        input.checked=g.selected.has(id);
        input.dataset.ref=node.ref||'';
        input.disabled=g.locked || (!!term && !matching.has(id));
        input.onchange=()=>{
          if (input.checked) g.selected.add(id);
          else g.selected.delete(id);
          updateTreeCounts(g);
          preview();
        };
        row.append(input);
      } else row.className='section-only';
      if(node.en!==node.zh) text.append(make('small',node.en));
      if(node.unresolved) text.append(make('small','官网已选 · 同名地区待核对'));
      row.append(text);entry.append(row);
      if(childValues.length && !term){
        const sub=make('button','','children');
        sub.type='button';
        sub.dataset.branch=id;
        sub.onclick=()=>remember(()=>{
          const reset=childValues.every(o=>g.selected.has(o.id));
          for (const o of childValues) reset?g.selected.delete(o.id):g.selected.add(o.id);
          g.expanded.add(id);
        });
        entry.append(sub);
      }
      fragment.append(entry);
      if (expanded) for (const c of children) add(c);
    };
    for (const root of g.roots) add(root);
    if (!shown.length) fragment.append(make('p','没有匹配的选项','empty'));
    list.replaceChildren(fragment);
    updateTreeCounts(g);
  }
  function updateTreeCounts(g) {
    for (const btn of all('[data-branch]',list)) {
      const node=g.byID.get(btn.dataset.branch);
      const items=node.children.filter(c=>c.selectable);
      const count=items.filter(c=>g.selected.has(c.id)).length;
      btn.textContent=(count===items.length?'清空下级':'全选下级')+' '+count+'/'+items.length;
      btn.title=node.zh+' · 仅操作直接下级';
    }
    all('button',$('#levels',ui)).forEach((btn,i)=>{
      const {items}=g.levels[i];
      btn.setAttribute('aria-pressed',String(items.length===g.selected.size && items.every(o=>g.selected.has(o.id))));
    });
  }
