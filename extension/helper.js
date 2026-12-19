(() => {
  'use strict';
  const demo = false;
  const extension = true;
  const initialLanguage = 'en';
  const home = 'https://vizhub.healthdata.org/gbd-results/';
  // Keep the previous DOM IDs so old and current bookmarks share the same busy guard.
  const hostId = extension || demo ? 'gbd-batch-csv-v4' : 'gbd-bookmark-v4';
  if (!demo && (location.origin !== new URL(home).origin || !/^\/gbd-results(?:\/|$)/.test(location.pathname))) {
    if (!extension) window.open(home, '_blank', 'noopener');
    return;
  }
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const visible = el => !!el?.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const first = (selector, root) => all(selector, root).find(visible);
  const clean = value => (value ?? '').replace(/\s+/g, ' ').trim();
  const label = el => clean(el?.textContent);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (ok, error) => { if (!ok) throw new Error(error); };

  const old = document.getElementById(hostId);
  if (old && (demo || extension || old.dataset.busy)) return;
  old?.remove();
  const host = document.createElement('div');
  host.id = hostId;
  host.dataset.kind = extension ? 'extension' : demo ? 'demo' : 'bookmark';
  const ui = host.attachShadow({mode:'open'});
  ui.innerHTML = "<style>\n:host, :root {\n  color-scheme:light dark;\n  --ink:#1d1d1f; --secondary:#626269; --blue:#0066cc; --cta:#006edb; --hover:#005ec5;\n  --paper:#fff; --page:#f5f5f7; --line:rgba(60,60,67,.13); --track:#e9e9ed;\n  --selected:#fff; --tint:#e9f3ff; --alert:#ac4300; --row-hover:#f5f8fc;\n  --shadow:0 1px 2px #1618210a, 0 5px 22px #16182108;\n  --lift:0 1px 4px #10182721,0 0 0 1px #05050506;\n  --font:-apple-system,BlinkMacSystemFont,\"SF Pro Text\",\"Segoe UI Variable\",\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei\",sans-serif;\n  font:14px/1.5 var(--font);color:var(--ink);text-align:left;letter-spacing:normal;\n  -webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums;\n}\n*,*:before,*:after{box-sizing:border-box}\n[hidden]{display:none!important}\np,dl,dd,h1,h2,h3,ol,ul{margin:0}\nbutton,a{font:inherit;color:inherit;text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent}\nbutton{border:0;padding:0;background:none}\nbutton,a.primary{display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:background-color .16s, color .16s, box-shadow .16s, opacity .16s}\nbutton:disabled{cursor:default;opacity:.48}\nsvg{fill:none;stroke:currentColor;stroke-width:1.85;stroke-linecap:round;stroke-linejoin:round;flex:none}\n:focus-visible{outline:3px solid #1584ff9c;outline-offset:2px}\n.primary{background:var(--cta);color:white;font-size:14px;font-weight:600;min-height:40px;padding:9px 18px;border-radius:11px;box-shadow:inset 0 1px 0 #ffffff1f,0 1px 2px #003a8217}\n.primary:hover:not(:disabled){background:var(--hover)}\n.primary:active:not(:disabled){box-shadow:inset 0 0 0 90px #0001}\n.link{color:var(--blue);font-weight:500}\n.link:hover:not(:disabled){text-decoration:underline;text-underline-offset:3px}\n.author-links{display:inline-flex;align-items:center;gap:9px;font-size:12px;line-height:1.4;white-space:nowrap;vertical-align:middle}\n.author-links a{display:inline-flex;align-items:center;gap:3px;min-height:24px;border-radius:4px;color:var(--blue);font-weight:500}\n.author-links .author-profile{color:var(--secondary);font-weight:400;gap:4px}\n.author-profile strong{font-weight:600;color:var(--blue)}\n.author-divider{height:12px;border-left:1px solid var(--line)}\n.author-links a:is(:hover,:focus-visible){text-decoration:underline;text-underline-offset:3px}\n.controls{display:grid;gap:12px;min-width:0}\n.controls:has(#export[hidden]):has(#choose[hidden]):has(#language[hidden]){display:none}\n.language-title{font-size:13px;font-weight:600;margin-bottom:8px}\n.segments{display:grid;grid-template-columns:1fr 1fr;background:var(--track);padding:3px;border-radius:10px;gap:3px}\n.segments button{font:500 13px/1.3 var(--font);color:var(--secondary);min-height:29px;gap:5px;border-radius:7px}\n.segments span{font-size:11px;font-weight:600;opacity:.8}\n.segments [aria-pressed=true]{background:var(--selected);color:var(--ink);box-shadow:var(--lift);font-weight:600}\n.segments button:hover:not([aria-pressed=true]){color:var(--ink);background:var(--line)}\n#choose{min-height:30px;font-size:13px;margin:-3px 0 -4px}\ndialog{border:0;margin:auto;padding:0;color:var(--ink);background:var(--page);border-radius:22px;box-shadow:0 30px 100px #0003,0 6px 20px #0001,0 0 0 1px var(--line);text-align:left;max-width:calc(100vw - 24px);max-height:calc(100dvh - 30px);overscroll-behavior:contain}\ndialog[open]{animation:appear .18s ease-out}\ndialog::backdrop{background:rgba(15,23,42,.26);backdrop-filter:blur(7px)}\n.close{width:30px;height:30px;color:var(--secondary);background:var(--track);border-radius:50%;flex:none}\n.close:hover{color:var(--ink);box-shadow:inset 0 0 0 50px #8881}\n@keyframes appear{from{opacity:0;transform:scale(.98) translateY(6px)}}\n@media(prefers-color-scheme:dark){\n  :host,:root{\n   --ink:#f5f5f7;--secondary:#b6b6be;--paper:#29292c;--page:#1c1c1e;--line:#ffffff20;\n   --blue:#6cb6ff;--cta:#006cdf;--hover:#0075e8;--track:#39393e;--selected:#5d5d63;\n   --tint:#143659;--alert:#ffb574;--row-hover:#333339;--shadow:0 3px 20px #10101024\n  }\n}\n@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}\n:host{display:block;flex:1 0 100%;width:100%;min-width:0;box-sizing:border-box;white-space:normal}\n:host([data-kind=extension]) .controls{container-type:inline-size;display:flex;flex-wrap:wrap;background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:12px;margin:8px auto 2px;max-width:360px;box-shadow:var(--shadow);gap:10px}\n.author-links{display:none}\n:host([data-kind=extension]) .controls:has(#language:not([hidden])) .author-links{display:flex;flex:1 0 100%;justify-content:center;border-top:1px solid var(--line);padding-top:7px;border-radius:0}\n:host([data-kind=extension]) #language{flex:1 0 100%;display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:6px}\n:host([data-kind=extension]) .language-title{margin:0}\n:host([data-kind=extension]) .controls .segments{flex:1 0 150px;max-width:215px}\n:host([data-kind=extension]) #export{flex:10 1 118px;min-height:37px;min-width:max-content;padding:8px 12px}\n:host([data-kind=extension]) #choose{flex:1 0 78px;margin:0;font-size:13px;white-space:nowrap}\n:host([data-kind=extension]) #resume{flex:1 0 58px;white-space:nowrap}\n@container (max-width:280px){\n :host([data-kind=extension]) #export{flex-basis:100%}\n :host([data-kind=extension]) #choose,:host([data-kind=extension]) #resume{flex:1 0 78px}\n}\n:host([data-float]),:host([data-kind=bookmark]){position:fixed;bottom:20px;right:20px;width:min(245px,90vw);z-index:99999}\n:host([data-busy]) #export{background:var(--track);color:var(--ink);box-shadow:none}\n:host([data-busy]) #export:hover{color:#dc382e}\n:host([data-busy]) #export svg{display:none}\n:host([data-busy]) #export:before{content:\"\";display:block;width:11px;height:11px;border-radius:3px;background:#ef4239}\n#planner[open]{display:flex;flex-direction:column;overflow:hidden;width:900px;height:min(730px,calc(100dvh - 28px))}\n.head,.subhead,.foot,.setting,.group-name{display:flex;align-items:center;justify-content:space-between;gap:12px}\n.head{padding:19px 24px 12px;flex:none}\n#planTitle{font-size:21px;letter-spacing:-.4px;line-height:1.4}\n.head .segments{width:176px;margin-left:auto}\n.body{padding:0 24px 18px;display:grid;grid-template-columns:minmax(230px,34fr) minmax(0,66fr);grid-template-rows:minmax(0,1fr);gap:18px;flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}\n.body section{min-width:0;min-height:0;display:flex;flex-direction:column}\n.body section>*:not(#choices,#scope){flex:none}\n#optionCount{font-size:12px;font-weight:500;margin-right:auto;white-space:nowrap}\n#levels{display:flex;align-items:center;color:var(--secondary);font-size:12px;flex-wrap:wrap;gap:5px;padding:0 0 9px}\n#levels button{padding:4px 8px;font-size:12px;background:var(--paper);border:1px solid var(--line);border-radius:8px;min-height:29px}\n#levels button:hover,.children:hover,.disclose:hover{background:var(--tint);color:var(--blue)}\n#levels button[aria-pressed=true]{background:var(--cta);color:white}\n#choices.tree{display:block}\n#choices .branch{display:flex;align-items:center;padding:2px 8px 2px calc(5px + var(--level)*16px);border-bottom:1px solid var(--line)}\n#choices .branch:last-child{border-bottom:0}\n#choices .branch:hover{background:var(--row-hover)}\n#choices .branch label{flex:1;min-width:0;gap:9px;padding:6px 4px}\n#choices .branch input{border-radius:6px;width:18px;height:18px}\n#choices input:disabled{opacity:.5;cursor:default}\n#choices .branch .section-only{cursor:default}\n#choices .branch .children{min-height:32px;color:var(--blue);border-radius:8px;padding:4px 6px;font-size:12px;white-space:nowrap}\n.disclose,.spacer{flex:none;width:26px;height:32px;border-radius:7px}\n.disclose:before{content:\"\";width:8px;height:8px;border-top:2px solid var(--secondary);border-right:2px solid var(--secondary);transform:rotate(45deg);transition:transform .15s}\n.disclose[aria-expanded=true]:before{transform:rotate(135deg)}\n#choices[data-key=year]{display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));align-content:start}\n#choices[data-key=year] label{min-height:41px;padding:8px 10px;gap:8px}\n#choices[data-key=year] label:before{display:none}\n#choices[data-key=year] label:has(:checked){background:var(--tint);color:var(--blue)}\n#choices[data-key=year] .empty{grid-column:1/-1}\n.subhead,h3{font-size:13px;font-weight:600;color:var(--secondary);min-height:33px;display:flex;align-items:center}\n.subhead{padding-left:3px}\n#all{min-height:32px;min-width:46px}\n#scope,#choices{background:var(--paper);border-radius:14px;border:1px solid var(--line)}\n#scope{padding:5px;display:grid;gap:1px;overflow:auto;min-height:0;scrollbar-width:thin;grid-template-columns:minmax(0,1fr)}\n#scope button{display:block;text-align:left;width:100%;min-width:0;padding:6px 10px;border-radius:10px}\n#scope button:not([aria-pressed=true]):hover:enabled{background:var(--row-hover)}\n#scope [aria-pressed=true]{background:var(--cta);color:white}\n.group-name{justify-content:flex-start;gap:6px;font-size:13px;font-weight:600}\n.group-name small{font-size:11px;font-weight:400;line-height:1.1;opacity:.83}\n.group-name b{margin-left:auto;font-size:11px}\n.glance{display:block;color:var(--secondary);font-size:12px;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}\n[aria-pressed=true] .glance{color:#fff;opacity:.9}\n#choices{min-height:98px;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain}\n#choices label{position:relative;cursor:pointer;padding:8px 14px;min-height:47px;display:flex;gap:12px;align-items:center;line-height:1.35}\n#choices label+label:before{content:\"\";position:absolute;top:0;left:47px;right:0;border-top:1px solid var(--line)}\n#choices label:hover{background:var(--row-hover)}\n#choices input{flex:none;cursor:inherit;appearance:none;margin:0;width:20px;height:20px;display:grid;place-content:center;border:1.5px solid #94949c;border-radius:50%}\n#choices input:checked{background:var(--cta);border-color:var(--cta)}\n#choices input:checked:after{content:\"\";width:6px;height:11px;border:solid white;border-width:0 2px 2px 0;transform:translateY(-1px) rotate(45deg)}\n#choices span{font-size:14px;font-weight:600;overflow-wrap:anywhere}\n#choices small{display:block;font-size:12px;color:var(--secondary);margin-top:2px;font-weight:400}\n#choices .empty{padding:18px;color:var(--secondary);text-align:center}\n#query{display:block;border-radius:10px;padding:9px 12px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font:inherit;font-size:13px;margin:0 0 8px;width:100%}\n.hint{font-size:12px;color:var(--secondary);margin-top:8px;line-height:1.6}\n#sync{margin-top:12px}\n#plan{font-size:12px;display:flex;flex-wrap:wrap;gap:5px 10px;margin-top:10px;line-height:1.55}\n#plan span{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}\n#plan b{font-size:11px;font-weight:600;background:var(--track);color:var(--secondary);margin-right:5px;border-radius:50%;display:inline-grid;width:18px;height:18px;place-content:center}\n.foot{background:var(--paper);border-top:1px solid var(--line);padding:15px 24px;font-size:13px;flex:none}\n#count{font-weight:600}\n.foot small{display:block;font-size:12px;color:var(--secondary);margin-top:2px}\n#budget{background:var(--page);color:var(--ink);font:inherit;border:1px solid var(--line);padding:6px;border-radius:8px}\n.setting{margin-left:auto;gap:6px;color:var(--secondary);font-size:12px}\n#start{min-width:150px}\n#log{position:fixed;z-index:2147483646;left:50%;bottom:24px;transform:translateX(-50%);width:max-content;max-width:min(510px,90vw);max-height:32vh;overflow:auto;background:var(--paper);color:var(--ink);padding:13px 18px 13px 42px;border-radius:15px;box-shadow:0 6px 28px #0002,0 0 0 1px var(--line);font-size:13px;line-height:1.6;text-align:left;overflow-wrap:anywhere;white-space:normal}\n#log:before{content:\"\";position:absolute;left:16px;top:15px;width:16px;height:16px;border-radius:50%;background:var(--blue);border:4px solid var(--tint)}\n:host([data-busy]) #log:not(.warning):before{background:none;border:2px solid var(--track);border-top-color:var(--blue);animation:spin .75s linear infinite}\n#log.warning{color:var(--alert)}\n#log.warning:before{content:\"!\";color:white;line-height:16px;text-align:center;font-weight:700;background:#bd5107;border:0}\n@keyframes spin{to{transform:rotate(360deg)}}\n@media(min-width:681px) and (max-height:740px){\n #scope button{padding:4px 9px}\n .head{padding:12px 22px 7px}.foot{padding:10px 20px}\n .body{padding-bottom:10px}\n #plan{display:none}\n .options>.hint:last-child{display:none}\n}\n@media(min-width:681px) and (max-height:590px){\n #scope .glance{display:none}\n #scope button{min-height:29px}\n .options{overflow-y:auto}\n}\n@media(max-width:680px){\n #planner[open]{height:auto}\n .body section{display:block}\n #scope{overflow:visible}\n #choices .branch{padding-left:calc(2px + var(--level)*8px)}\n #choices .branch .children{font-size:11px;padding:3px}\n #choices .branch label{gap:6px}\n #choices[data-key=year]{grid-template-columns:repeat(auto-fit,minmax(82px,1fr))}\n .body{display:block;padding:0 16px 18px}.head{padding:16px 16px 8px}\n .options{margin-top:12px}.foot{padding:12px 14px;flex-wrap:wrap}\n .head{gap:6px}.head .segments{width:148px}\n #scope{grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}\n #scope button{padding:6px}.group-name small{display:none}.group-name{font-size:12px;gap:2px}\n .glance{font-size:11px}#choices{max-height:265px}.foot{gap:7px}.foot>div{flex-basis:100%}\n .foot small{display:inline;font-size:11px}.setting{margin-left:0}#start{flex:1;min-width:120px;font-size:13px;padding:9px}\n #planTitle{font-size:19px}#choices label{padding:9px 12px}\n}\n@media(forced-colors:active){#choices input{appearance:auto}}\n#resume{font-size:13px;min-height:34px;flex:1 0 74px}\n:host([data-kind=demo]) #resume{grid-column:1/-1}\n#recovery{width:490px;padding:22px;overflow:auto;line-height:1.55}\n#recovery .head{padding:0 0 12px}\n#recovery h2{font-size:20px}\n#resumeStatus{font-weight:600;margin:6px 0 12px}\n#resumeSummary{margin:12px 0;overflow-wrap:anywhere;white-space:pre-line;font-size:13px}\n#resumeSummary p{margin-top:8px}\n#resumeSummary .ranges{background:var(--paper);border-radius:12px;padding:10px 13px;font-weight:600;line-height:1.8;font-variant-numeric:tabular-nums}\n#resumeSummary summary{cursor:pointer;color:var(--blue);margin-top:10px}\n#savedRuns{max-height:125px;overflow:auto}\n#savedRuns>div,.recoverActions{display:flex;gap:12px;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-top:10px}\n#savedRuns button{font-size:13px}\n#pickZip{padding:9px 13px;font-weight:600;color:var(--blue);border-radius:10px;background:var(--tint)}\n#continueRun{margin-left:auto}\n<\/style>\n<div class=\"controls\">\n<div id=\"language\" role=\"group\" aria-label=\"CSV 语言\">\n    <div class=\"language-title\">CSV 语言<\/div>\n    <div class=\"segments\">\n      <button type=\"button\" data-lang=\"en\" aria-pressed=\"true\">英文 <span lang=\"en\">EN<\/span><\/button>\n      <button type=\"button\" data-lang=\"zh\" aria-pressed=\"false\">中文 <span lang=\"en\">ZH<\/span><\/button>\n    <\/div>\n  <\/div>\n  <button type=\"button\" id=\"export\" class=\"primary\" title=\"保存当前筛选及全部结果页，组合过大时自动分批\">\n    <svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\"><path d=\"M12 3v12m-5-5 5 5 5-5M4 15v3q0 2 2 2h12q2 0 2-2v-3\"/><\/svg>\n    <span>批量下载<\/span>\n  <\/button>\n  <button id=\"choose\" type=\"button\" class=\"link\">\n    <svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\"><path d=\"M2 7h4m5 0h11M2 17h11m5 0h4\"/><circle cx=\"8.5\" cy=\"7\" r=\"2.5\"/><circle cx=\"15.5\" cy=\"17\" r=\"2.5\"/><\/svg>\n    分批筛选\n  <\/button>\n  <button type=\"button\" class=\"link\" id=\"resume\" hidden>断点续传<\/button>\n<span class=\"author-links\">\n  <a class=\"author-profile\" href=\"https://github.com/EXIST-D\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"作者 EXIST-D 的 GitHub 个人主页（在新标签页打开）\">作者 <strong>EXIST-D<\/strong><\/a>\n  <span class=\"author-divider\" aria-hidden=\"true\"><\/span>\n  <a class=\"project-repo\" href=\"https://github.com/EXIST-D/GBD-Helper\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"GBD-Helper 的 GitHub 项目仓库（在新标签页打开）\">GitHub 仓库<svg aria-hidden=\"true\" width=\"12\" height=\"12\" viewBox=\"0 0 16 16\"><path d=\"M3.5 12.5l9-9m-7 0h7v7\"/><\/svg><\/a>\n<\/span>\n<\/div>\n<dialog id=\"recovery\" aria-labelledby=\"resumeTitle\" lang=\"zh-CN\">\n  <div class=\"head\"><h2 id=\"resumeTitle\">断点续传<\/h2><button id=\"closeRecovery\" class=\"close\" type=\"button\" aria-label=\"关闭\">×<\/button><\/div>\n  <input type=\"file\" id=\"resumeFile\" accept=\".zip\" hidden>\n  <button type=\"button\" id=\"pickZip\">选择未完成 ZIP<\/button>\n  <div id=\"savedRuns\"><\/div>\n  <p id=\"resumeStatus\" role=\"status\"><\/p>\n  <div id=\"resumeSummary\"><\/div>\n  <p class=\"hint\">只重读中断和未开始的批次。合并后另存新文件，原 ZIP 不变。<\/p>\n  <div class=\"recoverActions\"><button class=\"link\" type=\"button\" id=\"saveList\" hidden>保存待补清单<\/button>\n  <button type=\"button\" id=\"continueRun\" class=\"primary\" disabled>补下载并合并<\/button><\/div>\n<\/dialog>\n<dialog id=\"planner\" aria-labelledby=\"planTitle\" lang=\"zh-CN\">\n  <div class=\"head\">\n    <h2 id=\"planTitle\">分批筛选<\/h2>\n    <div class=\"segments\" role=\"group\" aria-label=\"CSV 语言\">\n      <button type=\"button\" data-lang=\"en\">英文 <span>EN<\/span><\/button>\n      <button type=\"button\" data-lang=\"zh\">中文 <span>ZH<\/span><\/button>\n    <\/div>\n    <button id=\"close\" class=\"close\" type=\"button\" aria-label=\"关闭\"><svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 20 20\"><path d=\"m5 5 10 10M5 15 15 5\"/><\/svg><\/button>\n  <\/div>\n  <div class=\"body\">\n    <section aria-labelledby=\"scopeTitle\">\n      <h3 id=\"scopeTitle\">官网筛选组<\/h3>\n      <div id=\"scope\" aria-labelledby=\"scopeTitle\"><\/div>\n    <\/section>\n    <section class=\"options\" aria-labelledby=\"measureTitle\">\n      <div class=\"subhead\"><h3 id=\"measureTitle\">疾病负担指标<\/h3><span id=\"optionCount\"><\/span><button type=\"button\" id=\"all\" class=\"link\">全选<\/button><\/div>\n      <input id=\"query\" type=\"search\" placeholder=\"搜索中文或英文选项\" aria-label=\"搜索当前组\" autocomplete=\"off\" hidden>\n      <div id=\"levels\" hidden><\/div>\n      <div id=\"choices\"><\/div>\n      <p id=\"advice\" class=\"hint\" hidden><\/p>\n      <button id=\"sync\" type=\"button\" class=\"primary\" hidden>应用到官网并刷新筛选组<\/button>\n      <p class=\"hint\" id=\"ambiguous\" role=\"status\" style=\"color:var(--alert)\" hidden><\/p>\n      <div id=\"plan\"><\/div>\n      <p id=\"mmr\" class=\"hint\">孕产妇死亡比单独下载，官网可能限定为女性和比率。<\/p>\n      <p class=\"hint\">按组合数估算，实际行数以官网为准。遇到展示限制会继续拆分，达到账号额度会停止。<\/p>\n    <\/section>\n  <\/div>\n  <div class=\"foot\">\n    <div><div id=\"count\" aria-live=\"polite\"><\/div><small id=\"estimateRows\"><\/small><\/div>\n    <label class=\"setting\">每批目标<select id=\"budget\" aria-label=\"每批目标组合数\">\n      <option value=\"1000\">1,000 行<\/option><option value=\"5000\">5,000 行<\/option>\n      <option value=\"10000\" selected>10,000 行<\/option><option value=\"50000\">50,000 行<\/option>\n      <option value=\"100000\">100,000 行<\/option>\n    <\/select><\/label>\n    <button class=\"primary\" type=\"button\" id=\"start\">开始分批下载<\/button>\n  <\/div>\n<\/dialog>\n<div id=\"log\" role=\"status\" aria-live=\"polite\" hidden><\/div>";
  const button = $('#export',ui);
  const log = $('#log',ui);
  const say = (message, warn = false) => {
    log.textContent = message;
    log.classList.toggle('warning', warn);
    log.hidden = !message;
  };
  let busy = false, stopped = false, hideTimer;
  let quotaReached = false;
  function limits() {
    check(!stopped, '操作已停止。');
    const popups = all('.ant-modal, .ant-alert, .ant-alert-error, .ant-alert-warning, .ant-message-notice, .ant-notification-notice, [role="dialog"], [role="alert"]').filter(visible);
    const msg = popups.map(label).join(' ');
    if (/reached (?:your |the )?download (?:limit|quota)|download (?:limit|cap|quota) (?:has been )?(?:exceeded|reached|exhausted)|(?:已达到|已达|超过).{0,35}下载(?:限制|上限|限额|额度)|下载(?:限制|上限|限额|额度).{0,7}(?:已满|已用完|已达)/i.test(msg)) {
      quotaReached = true;
    }
    check(!quotaReached, '检测到下载额度已用完。请走官方增额申请，获批后在新标签页操作。');
    return msg;
  }
  function needsUser(msg) {
    return /verifying your request|automated-traffic protection|verify (?:that )?you are human|正在验证|人机验证|请完成验证|验证您是真人/i.test(msg)
      || !!first('iframe[src*="challenges.cloudflare.com"],iframe[title*="challenge" i],iframe[title*="captcha" i]');
  }
  let pauseTime=0;
  const activeTime=()=>Date.now()-pauseTime;
  async function checkpoint() {
    let msg=limits();
    if (needsUser(msg)) {
      const since=Date.now();
      const prior=log.textContent;
      say('已暂停。请在官网自行点击验证，验证窗口关闭后将继续。',true);
      try {
        do {
          await wait(450);
          msg=limits();
          if (Date.now()-since>=900000) {
            stopped=true;
            throw new Error('等待人工验证超时，请验证后重试。');
          }
        } while (needsUser(msg));
        await wait(300);
        msg=limits();
        say(prior);
      } finally { pauseTime+=Date.now()-since; }
    }
    check(!/sign in to (?:view|search)|please sign in|请注册并登录|请登录以查看|登录以搜索/i.test(msg), '请在官网登录后再使用。');
    const alerts=all('.ant-alert-error').filter(visible);
    check(!alerts.some(a=>!isDisplayWarning(a)), '官网显示错误，请先检查页面提示。');
    check(!first('.ant-modal'), '请先处理官网弹窗。');
  }

  function safeCell(cell) {
    const s = String(cell ?? '');
    // Keep signed numbers numeric, escape spreadsheet formulas in text fields.
    const value = /^\s*[=+\-@＝＋－＠]/.test(s) && !/^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(s) ? "'" + s : s;
    return '"' + value.replaceAll('"','""') + '"';
  }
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

  // A fixed-header Ant table uses two different <table> elements for head and body.
  function table() {
    const result = all('.data-table').filter(visible);
    check(result.length === 1, '未找到唯一的 GBD 结果表。请登录后点 Search（搜索），切换到 Table（表格）。');
    return result[0];
  }
  function readPage() {
    const root = table();
    const busyMask = loading();
    if (busyMask || root.closest('.ant-spin-blur')) return null;
    const head = $('.ant-table-header thead, .ant-table-thead, thead', root);
    const body = $('.ant-table-body tbody, .ant-table-tbody, tbody', root);
    if (!head || !body) return null;
    const headers = all('th:not(.ant-table-cell-scrollbar)', head).map(th =>
      label($('strong', th) || $('.ant-table-column-title', th) || th));
    const trs = all('tr.ant-table-row, tr.row-even, tr.row-odd, tr[data-row-key]', body)
      .filter(tr => !tr.classList.contains('ant-table-measure-row') && visible(tr));
    if (!trs.length) return null;
    const rows = trs.map(tr => Array.from(tr.cells, cell => {
      const text = label(cell);
      const title = clean($('[title]', cell)?.title || cell.title);
      return title.length > text.length && title.startsWith(text.replace(/(?:…|\.{3})$/, '')) ? title : text;
    }));
    const pagination = first('.ant-pagination', root);
    check(pagination, '没有识别到分页栏，无法判断总页数。请切换桌面版。');
    const current = Number(label($('.ant-pagination-item-active', pagination)));
    const pages = Math.max(...all('li.ant-pagination-item', pagination).map(n => Number(label(n))));
    const size = Number(label($('.ant-pagination-options .ant-select-selection-item', pagination)).match(/\d+/)?.[0] || 0);
    const next = $('.ant-pagination-next', pagination);
    const atEnd = next && (next.classList.contains('ant-pagination-disabled') ||
      next.getAttribute('aria-disabled') === 'true' || !!$('button:disabled', next));
    check(Number.isInteger(current) && current > 0 && pages >= current && next && atEnd === (current === pages),
      '分页信息不完整。请放宽窗口并检查最后一页。');
    return {root, headers, rows, current, pages, size, next, fingerprint:JSON.stringify(rows)};
  }
  function numericColumns(headers) {
    const patterns = [/^(value|val|estimate|数值|值|价值|估计值|估算值)$/i,
      /^(lower|lower bound|下|下限|下界|较低|降低|下部)$/i,
      /^(upper|upper bound|上|上限|上界|较高|上部)$/i];
    const cols = patterns.map(pattern => headers.findIndex(h => pattern.test(h)));
    check(headers.length >= 4 && headers.every(Boolean) && new Set(headers).size === headers.length && !cols.includes(-1),
      '未能确认数值列及上下限，请检查表格列名。');
    return cols;
  }
  async function stablePage(want, previous) {
    let last = '',reason='仍在加载或没有结果';
    const until = activeTime() + (demo?3500:18000);
    do {
      await checkpoint();
      check(!first('.ant-modal'), '请处理官网弹窗后重试。');
      const snap = readPage();
      reason=!snap?'仍在加载或没有结果':snap.fingerprint===previous?'仍显示上一页内容':
        want && snap.current!==want?'仍在第 '+snap.current+' 页':'表格内容仍在变化';
      if (snap && (!want || snap.current === want) && snap.fingerprint !== previous) {
        const key = JSON.stringify([snap.current,snap.pages,snap.size,snap.headers,snap.fingerprint]);
        if (key === last) return snap;
        last = key;
      } else {
        if (snap && want && snap.current > want) throw new Error('页码跳变，已停止以免漏行。');
        last = '';
      }
      await wait(demo ? 25 : 115);
    } while (activeTime() < until);
    const error=new Error((want?'第 '+want+' 页':'首屏')+'等待超时，'+reason+'。本批未写入。');
    error.retryPage=true;
    throw error;
  }
  function convertNumber(value) {
    const x = value.replace(/^−/,'-');
    return /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(x) ? x.replaceAll(',','') : value;
  }
  async function readTable(prefix, settings) {
    await checkpoint();
    let page = await stablePage(0, null);
    const startPage = page.current;
    if (page.current !== 1) {
      const back = all('li.ant-pagination-item', page.root).find(li => label(li) === '1');
      check(back, '请先回到第 1 页。');
      back.click();
      page = await stablePage(1, page.fingerprint);
    }
    const {headers, pages, root} = page;
    const cols = numericColumns(headers);
    const size = page.size || page.rows.length;
    const totalLabel = label($('.ant-pagination-total-text', root));
    const totalMatch = totalLabel.match(/(?:\bof\s+|共\s*)([\d,]+)|^([\d,]+)\s*(?:items|rows|条)/i);
    const listedTotal = totalMatch ? Number((totalMatch[1] || totalMatch[2]).replaceAll(',','')) : 0;
    if (listedTotal>cap || (pages-1)*size>=cap) return null;
    const dims = headers.map((_, i) => i).filter(i => !cols.includes(i));
    const keys = new Set();
    const rows = [];

    const sort = () => JSON.stringify(all('th', root).map(th => th.getAttribute('aria-sort')));
    const order = sort();
    let warnings = 0;
    for (let i=1; i<=pages; i++) {
      await checkpoint();
      check(root === page.root && order === sort() && settings === signature() &&
        page.current === i && page.pages === pages && (page.size || size) === size &&
        JSON.stringify(page.headers) === JSON.stringify(headers), '查询、排序、表头或分页已变化。');
      check(i === pages ? page.rows.length > 0 && page.rows.length <= size : page.rows.length === size,
        '第 ' + i + ' 页行数异常。');
      if (rows.length+page.rows.length>cap) return null;
      for (const row of page.rows) {
        check(row.length === headers.length, '表格列数不一致。');
        const key = JSON.stringify(dims.map(col => row[col]));
        check(!keys.has(key), '出现重复的维度组合，已停止。请复核表格或改用官方文件。');
        keys.add(key);
        cols.forEach(col => { row[col] = convertNumber(row[col]); });
        const [v,l,u] = cols.map(col => row[col] ? Number(row[col]) : NaN);
        if (![v,l,u].every(Number.isFinite) || v < l || v > u) warnings++;
        rows.push(row);
      }
      say(prefix + '已读取 ' + i + ' / ' + pages + ' 页，共 ' + rows.length + ' 行。请勿切换查询。');
      if (i === pages) break;
      await wait(demo ? 15 : 110);
      await checkpoint();
      const before = readPage();
      check(before && before.current === i && page.fingerprint === before.fingerprint, '翻页前结果发生变化。');
      before.next.click();
      page = await stablePage(i+1, page.fingerprint);
    }
    check(!listedTotal || listedTotal === rows.length, '网页标注 ' + listedTotal + ' 行，实际读取 ' + rows.length + ' 行，请核查。');

    if (pages > 1 && startPage === 1) {
      all('li.ant-pagination-item',root).find(li=>label(li)==='1')?.click();
    }
    return {headers,rows,pages,warnings};
  }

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
})();