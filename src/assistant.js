(() => {
  'use strict';
  const demo = false;
  const extension = false;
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
  ui.innerHTML = PANEL_HTML;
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
  FILTER_CODE
  LANGUAGE_CODE
  GROUP_CODE
  PLAN_CODE
  ARCHIVE_CODE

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

  BATCH_CODE
  UI_CODE
})();
