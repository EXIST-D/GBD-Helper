"""End-to-end checks on the packaged nine-group demo, including >100,000 rows."""
import csv
import io
import tempfile
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]


def select_group(page, key, *values):
    page.click(f'[data-group="{key}"]')
    if page.locator('#all').is_visible():
        if not page.locator('#all').inner_text().startswith('清空'):
            page.click('#all')
        if values:
            page.click('#all')
    for value in values:
        page.locator(f'#choices input[value="{value}"]').check()


def read_zip(dl):
    with ZipFile(dl.path()) as z:
        assert z.testzip() is None
        assert 'GBD.csv' in z.namelist(), z.read('筛选条件.txt').decode('utf-8-sig')[:2500]
        notes=z.read('筛选条件.txt').decode('utf-8-sig')
        rows=list(csv.reader(io.TextIOWrapper(z.open("GBD.csv"),encoding='utf-8-sig')))
        batches=[k for k in z.namelist() if k.startswith("batches/")]
        if batches:
            offset=1
            for name in batches:
                part=list(csv.reader(io.TextIOWrapper(z.open(name),encoding='utf-8-sig')))
                assert rows[offset:offset+len(part)-1]==part[1:]
                offset+=len(part)-1
            assert offset==len(rows)
        return rows,notes,len(batches)


def verify(page,site):
    page.goto(site)
    page.click('#choose')
    expect(page.locator('#scope [data-group]')).to_have_count(9)
    for key in ['context','measure','metric','cause','location','age','sex','change','year']:
        expect(page.locator(f'[data-group="{key}"]')).to_be_enabled()
    select_group(page,'context','All-cause mortality')
    expect(page.locator('#start')).to_be_disabled()
    page.click('#sync')
    expect(page.locator('#choices input')).to_have_count(1)
    expect(page.locator('#scope')).to_contain_text('全因死亡率')
    select_group(page,'context','Cause of death or injury')
    page.click('#sync')
    expect(page.locator('#choices input')).to_have_count(7)
    select_group(page,'change','开启')
    page.click('#sync')
    expect(page.locator('[data-group=year_range]')).to_be_enabled()
    select_group(page,'year_range','1990 - 2000','2020 - 2023')
    select_group(page,'measure','YLDs')
    select_group(page,'metric','Percent','Number')
    select_group(page,'age','50–54')
    select_group(page,'sex','Male','Female')
    select_group(page,'location','Area 2','Area 5')
    page.click('[data-group=cause]')
    page.fill('#query','示例病因 12')
    expect(page.locator('#choices input')).to_have_count(1)
    page.click('#all')
    expect(page.locator('#estimateRows')).to_contain_text('32 种组合')
    with page.expect_download(timeout=16000) as output:
        page.click('#start')
    data,notes,_=read_zip(output.value)
    assert len(data)==33 and data[0][6:8]==['Year start','Year end']
    assert {(r[6],r[7]) for r in data[1:]}=={('1990','2000'),('2020','2023')}
    assert {r[1] for r in data[1:]}=={'Percent','Number'}
    assert {r[3] for r in data[1:]}=={'Area 2','Area 5'}
    assert {r[2] for r in data[1:]}=={'Example, synthetic','Example 12'}
    for name in ['GBD Estimate','Measure','Metric','Cause','Location','Age','Sex','Total percentage change','Year Range']:
        assert name+'　' in notes,name
    assert '【计划筛选组合】' in notes and '【开始时的官网筛选栏】' in notes
    print('PASS 9 groups, dependent options, bilingual search, year pairs, 32 exact rows')
    page.reload()
    page.click('#choose')
    select_group(page,'metric')
    select_group(page,'cause')
    page.select_option('#budget','10000')
    expect(page.locator('#estimateRows')).to_contain_text('102,816')
    expect(page.locator('#count')).to_contain_text('预计 12 批')
    page.evaluate("""()=>{window.jobCounts=[];search.addEventListener('click',()=>jobCounts.push(countRows(demoAxes())))}""")
    print('Running 102,816 row demo from packaged HTML')
    with page.expect_download(timeout=260000) as output:
        page.click('#start')
    data,notes,parts=read_zip(output.value)
    sizes=page.evaluate("jobCounts")
    assert parts==len(sizes)==12 and sum(sizes)==102816 and max(sizes)<=10000,sizes
    assert len(data)==102817 and len({tuple(row[:7]) for row in data[1:]})==102816
    assert len({r[6] for r in data[1:]})==34 and len({r[2] for r in data[1:]})==12
    assert page.evaluate('demoAxes().map(x=>x.length)')==[2,1,1,7,2,3,34]
    assert notes.count('合并表数据行')==12 and '未完成】' not in notes
    if os.getenv('GBD_SAVE_EXAMPLE')=='1':
        output.value.save_as(ROOT/'示例_九组筛选_102816行模拟数据.zip')
    print('PASS 102,816 unique rows, 12 batches, year coverage and restoration',sizes)


if __name__=='__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as pw:
        with ZipFile(ROOT/'GBD-Helper.zip') as z:
            z.extractall(folder)
        browser=pw.chromium.launch(channel='chrome',headless=True)
        try:
            page=browser.new_page(reduced_motion='reduce')
            page.set_default_timeout(6000)
            page.on('pageerror',lambda error:print('ERROR',error))
            verify(page,(Path(folder)/'GBD-Helper'/'打开使用.html').as_uri())
        finally:
            browser.close()
