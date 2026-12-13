import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';

const browser=await puppeteer.launch({headless:true,executablePath:process.env.TEST_BROWSER_PATH});
const page=await browser.newPage();
page.setDefaultTimeout(20000);
await page.evaluateOnNewDocument(()=>sessionStorage.setItem('splash_seen','true'));
const click=async(name)=>{const el=await page.waitForFunction(name=>Array.from(document.querySelectorAll('button,.category-card,[style*="cursor: pointer"]')).find(e=>e.textContent.trim()===name&&!e.disabled),{},name);await el.asElement().click();};
const status=async(text)=>page.waitForFunction(text=>document.querySelector('.code-room [role=status]')?.textContent.includes(text),{},text);
async function edit(source){await page.click('#solution');await page.keyboard.down('Control');await page.keyboard.press('a');await page.keyboard.up('Control');await page.keyboard.sendCharacter(source);}
try{
 await page.goto('http://localhost:5173/hexaware-mock/aptitude');
 await click('🚀 Start Test');
 for(let i=0;i<2;i++){
   await page.waitForSelector('.option-btn');
   await page.evaluate(()=>{const state=JSON.parse(sessionStorage.getItem('assessment-v2:hexaware:progress:guest'));const sec=state.sections[state.currentSectionIndex];const q=sec.questions[sec.currentIndex];const b=[...document.querySelectorAll('.option-btn')].find(b=>b.querySelector('.option-label').textContent.trim()===q.correctAnswer);if(!b)throw Error('Missing MCQ key');b.click();});
   await click('📤 Submit Section');await click('Yes, Submit →');}
 await page.waitForSelector('#solution');
 const total=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('hexaware-coding-attempt-v1')).mcqState.sections.reduce((n,s)=>n+s.questions.length,0));
 console.log('Loaded real MCQ sections:',total);
 await edit("s=input()\nprint(next((ch for ch in s if s.count(ch)==1),'-1'))");
 await click('Run samples');await status('2 / 2');
 await page.reload();await page.waitForSelector('#solution');assert.match(await page.$eval('#solution',e=>e.textContent),/next/);
 await click('Submit solution');await status('5 / 5');
 await edit('print(-1)');await click('Submit solution');await status('1 / 5');
 await click('Problem 2 · 0/10');await edit('from itertools import accumulate\nprint(max([0,*accumulate(map(int,input().split()))]))');
 await click('Submit solution');await status('5 / 5');
 await click('Problem 3 · 0/10');await edit('n=int(input())\na=sorted(tuple(map(int,input().split())) for _ in range(n))\nend=-1\nk=0\nfor l,r in a:\n    if l>end: k+=1\n    end=max(end,r)\nprint(k)');
 await click('Submit solution');await status('5 / 5');await click('Finish round');await click('Finish and view score');
 await page.waitForFunction(()=>document.body.innerText.includes('Coding · 30 / 30'));
 const report=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('assessment-v2:hexaware:results:guest')));
 assert.equal(report.coding.score,30);assert.equal(report.sections.length,2);
 assert.ok(await page.evaluate(total=>document.body.innerText.replace(/\s/g,'').includes('32/'+(total+30)),total));
 // Simulate a saved pre-coding result in this isolated browser session.
 await page.evaluate(report=>{delete report.coding;sessionStorage.removeItem('assessment-v2:hexaware:results:guest');sessionStorage.setItem('assessment-v2:hexaware:results:guest',JSON.stringify(report));},report);
 await page.reload();await page.waitForFunction(()=>document.body.innerText.includes('Overall Performance'));assert.doesNotMatch(await page.$eval('body',e=>e.innerText),/private cases/);
 console.log('Sample execution, draft recovery, partial credit, retained best, all three solutions, combined denominator and legacy report passed.');
} catch(e){console.error('Page:',page.url(),(await page.$eval('body',e=>e.innerText)).slice(-1100));throw e;}
finally{await browser.close();}
