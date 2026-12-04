import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {jsPDF} from 'jspdf';
import {writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir=await mkdtemp(join(tmpdir(),'apt-meeting-test-'));
const browser=await puppeteer.launch({headless:true,executablePath:process.env.TEST_BROWSER_PATH});
const page=await browser.newPage();
try {
  page.on("pageerror",error=>console.error("Browser error:",error.message));
  page.setDefaultTimeout(45000);
  await page.evaluateOnNewDocument(()=>sessionStorage.setItem('splash_seen','true'));
  await page.evaluateOnNewDocument(()=>{
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      speak(utterance){window.testSpeech=utterance;utterance.onstart?.();},cancel(){}
    }});
  });
  const forbidden=[],states=[];
  page.on('request',r=>{if(/groq\.com|\/api\/interview(?:\?|$)/.test(r.url()))forbidden.push(r.url());});
  page.on('response',async r=>{if(r.url().includes('/api/meetings/')&&r.request().method()==='POST'){const d=await r.json().catch(()=>null); if(d?.status)states.push(d);}});
  const click=async t=>{const b=await page.waitForFunction(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled),{},t);await b.asElement().click();};
  await page.goto('http://localhost:5173/resume-interview');
  const pdf=new jsPDF();pdf.text(['Mira Example','Projects','Order Tracker','I built a ticket dashboard with PostgreSQL and measured query latency.'],15,20);
  const file=join(dir,'synthetic.pdf');await writeFile(file,Buffer.from(pdf.output('arraybuffer')));
  const input=await page.waitForSelector('input[type=file]');await input.uploadFile(file);
  await page.waitForFunction(()=>document.querySelector('textarea')?.value.includes('Order Tracker'));
  await page.select('select','custom');
  await page.type('input[placeholder*="Embedded"]','Applied AI Engineer');
  await page.select('select','Backend Developer');
  await click('Create interview');
  await click('Join meeting');
  await page.waitForSelector('.meeting-robot svg');
  // Reproduce a denied microphone without capturing audio from the user's device.
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError');};
  });
  await page.click('input[value=voice]');
  await click('Test microphone');
  await page.waitForFunction(()=>/permission|unavailable/.test(document.querySelector('[role=status]')?.textContent||document.querySelector('.interview-meeting')?.textContent));
  assert.ok(await page.$$eval('button',bs=>bs.find(b=>b.textContent==='Begin interview').disabled));
  await page.click('input[value=type]');await click('Begin interview');
  await page.waitForFunction(()=>document.querySelector('h3')?.innerText.includes('introduce'));
  assert.ok(await page.$eval('textarea',el=>el.disabled));
  await page.evaluate(()=>window.testSpeech.onend());
  await page.type('textarea','I built Order Tracker and improved query latency by 40 percent.');
  // Switch to voice after the typed-mode test. Advance only the browser clock.
  await page.evaluate(()=>{
    let offset=0;const real=Date.now;Date.now=()=>real()+offset;window.advance=ms=>{offset+=ms;};
    navigator.mediaDevices.getUserMedia=async()=>new MediaStream();
    Object.defineProperty(window,'AudioContext',{value:undefined});
    Object.defineProperty(window,'webkitAudioContext',{value:undefined});
    window.SpeechRecognition=class{start(){window.testRec=this;this.onstart();}abort(){}};
  });
  await click('Speak answer');
  await page.waitForFunction(()=>!!window.testRec);
  await page.evaluate(()=>window.advance(10000));
  await page.waitForFunction(()=>document.querySelector('.turn-status').innerText.includes('advancing in 8s'));
  await page.evaluate(()=>window.testRec.onresult({results:[[{transcript:'I measured database latency.'}]]}));
  await page.waitForFunction(()=>!document.querySelector('.turn-status').innerText.includes('advancing'));
  await page.evaluate(()=>window.advance(18000));
  await page.waitForFunction(()=>document.querySelector('.meeting-turn header')?.innerText.includes('Question 2'));
  assert.ok(await page.$eval('textarea',el=>el.disabled));
  await page.evaluate(()=>window.testSpeech.onend());
  await page.waitForFunction(()=>document.querySelector('.turn-status').innerText.includes('microphone is listening'));
  const prompt=await page.$eval('h3',el=>el.innerText);
  await page.type('textarea','I measured p95 over the same dataset before and after adding an index: 500 ms to 300 ms.');
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('textarea')?.value.includes('500 ms'));
  await click('Finish interview');
  await page.waitForFunction(()=>document.querySelector('.report-grade')?.innerText.includes('/ 100'));
  assert.equal(states.at(-1).turns.length,2);
  assert.ok(states.at(-1).providerAttempts<=8);
  const attempts=states.at(-1).providerAttempts;
  await page.reload();await page.waitForSelector('blockquote');assert.equal(states.at(-1).providerAttempts,attempts);

  await page.evaluate(()=>{const append=document.body.append.bind(document.body);document.body.append=(...nodes)=>{append(...nodes);for(const n of nodes)if(n.tagName==='IFRAME')n.contentWindow.print=()=>{window.printedReport=n.contentDocument.documentElement.outerHTML;};};});
  await click('Print / save PDF');
  const paperPage=await browser.newPage();
  await paperPage.setContent(await page.evaluate(()=>window.printedReport));
  await paperPage.bringToFront();
  const pdfBytes=await paperPage.pdf({preferCSSPageSize:true,waitForFonts:false});
  assert.ok(pdfBytes.length>10000);
  assert.match(await paperPage.$eval('body',n=>n.innerText),/500 ms/);
  await paperPage.close();
  await page.bringToFront();
  for(const width of [320,375,414,768]){
    await page.setViewport({width,height:800});
    assert.ok(await page.$eval('.report-sheet',n=>n.scrollWidth<=n.clientWidth+1));
  }
  assert.equal(forbidden.length,0);
  console.log('PDF upload, robot, join, typed lobby, adaptive turn, refreshed draft, score, cached report passed. Provider attempts:',attempts,'Groq requests:',forbidden.length,'Follow-up:',prompt);
  page.once('dialog',d=>d.accept());await click('Delete meeting');await page.waitForSelector('input[type=file]');
} catch(error){
  console.error('Meeting screen:',(await page.$eval('main',el=>el.innerText).catch(()=>'' )).slice(0,700));
  throw error;
} finally {await browser.close();await rm(dir,{recursive:true,force:true});}
