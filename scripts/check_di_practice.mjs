import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import puppeteer from 'puppeteer';
import {chartLesson} from '../src/data/diPractice.js';

const root=process.env.TEST_FRONTEND_URL || 'http://localhost:5173';
const banks=['pie-charts','bar-charts','line-graphs'];
for(const bank of banks){
  const rows=JSON.parse(readFileSync(new URL('../public/data/quantitative-aptitude/data-interpretation/'+bank+'.json',import.meta.url)));
  for(const q of rows){
    const lesson=chartLesson(q);
    assert.equal(lesson.options[lesson.correct_answer],q.answer);
    assert.equal(new Set(q.options).size,4);
    assert.ok(lesson.animation_script.every(s=>s.focus.every(i=>q.chartData.data[i])));
    if(q.chartType==='line'){
      if(q.question.includes('first exceed')){
        const first=q.chartData.data.find(r=>r.Actual>r.Target);
        assert.equal(first.Month,'Feb');
        assert.equal(q.answer,'February');
        continue;
      }
      const [a,b,c,d]=q.chartData.data.map(r=>r[q.chartData.yKeys[0]]);
      const expected=[c,d-a,100*(b-a)/a,(a+b+c+d)/4,d*(q.question.includes('100%')?3:2.1)][Number(q.id.split('_').at(-1))-1];
      assert.ok(Math.abs(Number(q.answer.replace(/[,％%]/g,''))-expected)<.0051,q.id);
    }
  }
  console.log(bank,rows.length,'answer keys verified');
}
const browser=await puppeteer.launch({executablePath:process.env.TEST_BROWSER_PATH,headless:true});
try {
  const page=await browser.newPage();
  await page.evaluateOnNewDocument(()=>sessionStorage.setItem('splash_seen','true'));
  const clickText=async(selector,t)=>{
    const el=await page.waitForFunction((s,t)=>[...document.querySelectorAll(s)].find(el=>el.innerText.trim().includes(t)),{},selector,t);
    await el.asElement().click();
  };
  for (const width of [390,1100]){
    await page.setViewport({width,height:840});
    for (const [id,type,a] of [['DI_PIE_SET3_Q4','pie','Rs.48 Crore'],['DI_BAR_SET1_Q3','bar','~46%'],['DI_LINE_1_3','line','25%'],['DI_LINE_4_3','line','February']]){
      await page.goto(root+'/ask?di='+id);
      await page.waitForSelector('.di-plot[data-chart-type="'+type+'"] .recharts-surface');
      await clickText('button',a);
      await clickText('button','View Visual Explanation');
      await page.waitForSelector('.ap-stage .di-plot');
      await page.click('button[title^="Next"]');
      await page.waitForSelector('.di-focus');
      assert.ok(await page.$eval('.di-plot',el=>el.getBoundingClientRect().right<=innerWidth+1));
      await page.$$eval('.ap-dot',els=>els.at(-1).click());
      console.log(width,id,'walkthrough passed');
    }
  }
  await page.goto(root+'/ask?q='+encodeURIComponent('Sample Question 3 for Line Graph 4\n\nOptions:'));
  await page.waitForSelector('[data-chart-type="line"]');
  await page.goto(root+'/topic/line-graphs/Line%20Graphs');
  await clickText('button','Start Practice');
  await clickText('div[style*="font-weight: 900"]','Easy Practice');
  await page.waitForSelector('.question-card [data-chart-type="line"]');
  await page.evaluate(()=>[...document.querySelectorAll('.question-card button')].find(el=>/^A\s/.test(el.innerText.trim()))?.click());
  const popup=browser.waitForTarget(t=>t.url().includes('/ask?di=DI_LINE_'));
  await clickText('button','View chart walkthrough');
  const destination=await (await popup).page();
  await destination.waitForSelector('[data-chart-type="line"]');
  console.log('Practice handoff and legacy link passed');
} finally {await browser.close();}
