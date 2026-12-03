import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const frontend = process.env.TEST_FRONTEND_URL || 'http://localhost:5173';
const backend = process.env.TEST_BACKEND_URL || 'http://localhost:3001';
const phaseOne = [
  ['What is 12.5% of 240?', 'Percentage of a whole', '30'],
  ['A price of ₹100 rises by 20% then falls by 20%. What is the overall percentage change?', 'Percentage change', '4% decrease'],
  ['An inlet fills a tank in 4 hours and an outlet empties it in 6 hours. Starting empty with both open, how long will it take to fill?', 'Pipes & cisterns', '12 hours'],
  ['Mira is the mother of Dev. Dev is the father of Tara. How is Mira related to Tara?', 'Family tree', 'Grandmother'],
];
const phaseTwo = [
  ['Divide 80 in the ratio 3:5. What is the first share?', 'Ratio blocks','30',5,'range','First share units', /1 part = 3\.2/],
  ['Start at -3 and move 5 units right. Where do you land?', 'Number line','2',3,'range','Displacement', /Position -8/],
  ['Invest 1000 at 10% annual compound interest for 3 years. What is the final amount?', 'Growth timeline','1,331',5,'select','Interest method', /1,300/],
  ['Solve 2x + 3 = 11.', 'Balance scale','4',7,'range','Operation', /2x \+ 3 = 11/],
  ['A finishes a job in 6 days and B in 3 days. How long together?', 'Work efficiency','2 days',7,'checkbox','B works', /6 days/],
  ['A tank contains 10 L at 40%. Replace 2 L of the mixture with water. What is the concentration?', 'Mixture & alligation','32%',5,'range','Added volume', /40% concentration/],
  ['What is the average of 10, 20, 30?', 'Average & distribution','20',5,'range','Redistribution', /10/]
];
const phaseThree = [
  ['What is the smaller angle at 3:30?', 'Clock angles','75°',5,'range','Minutes',/Smaller angle 90°/],
  ['What weekday is 2 days after 2024-02-28?', 'Calendar','Friday',7,'range','Days from start',/2024-02-21\s*Wednesday/],
  ['What weekday was 2024-02-29?', 'Calendar','Thursday',5,'range','Days from start',/2024-02-22\s*Thursday/]
];
const phaseFive = [
  ['Find the next term: 2, 6, 12, 20, ?', 'Number series', '30', 5],
  ['Encode CAT by 1 letter forward.', 'Coding & decoding', 'DBU', 5],
  ['In a row of 20 people, Mira is 7th from the left. What is her rank from the right?', 'Ranking & ordering', '14', 5],
  ['Asha, Ben and Cora each have a different pet: cat, dog and fish. Asha has a cat. Ben does not have a dog. What does Cora have?', 'Logical puzzle grid', 'dog', 7],
  ['An arrow points left. Which way does it point in a vertical mirror?', 'Mirror & water images', 'right', 3],
  ['Arrow pattern: up, right, down. What comes next?', 'Figure patterns', 'left', 5],
  ['On a standard die, which face is opposite 2?', 'Cube & dice', '5', 3]
].map(row => [...row, 'range', 'Deduction step', /Step 1/]);
const remaining = [
  ['A fair coin is tossed twice. What is the probability of exactly 1 head?', 'Probability tree','1/2',5],
  ['From Ada, Ben and Cora, how many ways can we choose a pair?', 'Permutations & combinations','3',5],
  ['From Ada, Ben and Cora, how many ways can we assign a captain and a deputy?', 'Permutations & combinations','6',5],
  ['Ada, Ben, Cora and Dev sit clockwise around a table. Who sits 2 seats clockwise from Dev?', 'Seating arrangements','Ben',5],
  ['Ada, Ben and Cora sit in a row from left to right. Who sits 1 seat left of Ben?', 'Seating arrangements','Ada',3],
  ['18 like tea, 15 like coffee, and 6 like both. How many like at least one?', 'Venn diagram','27',5],
].map(row=>[...row,'range','Deduction step',/Step 1/]);
const rulerExamples = [
  ['Start at 12 and move 4 units right. Where do you land?', '16', /Position 7/],
  ['Start at 8 and move 4 units left. Where do you land?', '4', /Position 3/],
  ['Start at -2 and move 5 units right. Where do you land?', '3', /Position -7/]
].map(([q,a,check])=>[q,'Number line',a,3,'range','Displacement',check]);
const examples = process.argv.includes('--ruler') ? rulerExamples : process.argv.includes('--remaining') ? remaining : process.argv.includes('--die') ? phaseFive.filter(row=>row[1]==='Cube & dice') : process.argv.includes('--phase5') ? phaseFive : process.argv.includes('--phase3') ? phaseThree : process.argv.includes('--phase2') ? phaseTwo : phaseOne;

const browser = await puppeteer.launch({executablePath: process.env.TEST_BROWSER_PATH, headless: true});
try {
  const page = await browser.newPage();
  const click = async (text, selector = 'button') => {
    const item = await page.waitForFunction((s,t) =>
      [...document.querySelectorAll(s)].find(el => (el.innerText.includes(t) || el.getAttribute('aria-label') === t)), {}, selector, text);
    await item.asElement().click();
    await item.dispose();
  };
  await page.evaluateOnNewDocument(() => sessionStorage.setItem('splash_seen','true'));
  await page.setRequestInterception(true);
  page.on('request', req => {
    const url = new URL(req.url());
    if ([frontend, backend].includes(url.origin) || ['data:', 'blob:'].includes(url.protocol)) req.continue();
    else req.abort();
  });

  for (const entry of ['ask', 'topic']) {
    for (const [question, title, answer, expectedSteps, control, controlLabel, expectedChange] of examples) {
      await page.setViewport({width:entry === 'ask' ? 1000 : 375, height:870});
      await page.goto(frontend + (entry === 'ask' ? '/ask' : '/topic/percentages/Percentages'));
      if (entry === 'topic') {
        await click('Start Learning');
        await click('Quick Knowledge Check', 'button[aria-label]'); 
      }
      await page.waitForSelector('textarea', {visible:true});
      await page.type('textarea',question);
      const reply = page.waitForResponse(r => r.url() === backend + '/api/generate' && r.request().method() === 'POST');
      await click('Solve Visually');
      const result = await (await reply).json();
      assert.ok(result.success, result.error);
      assert.equal(result.data.options[result.data.correct_answer], answer);
      await page.waitForFunction(text=>[...document.querySelectorAll('button')].some(el=>el.innerText.replace(/\s/g,'')===text),{},result.data.correct_answer+answer.replace(/\s/g,''));
      await page.evaluate(text=>[...document.querySelectorAll('button')].find(el=>el.innerText.replace(/\s/g,'')===text).click(),result.data.correct_answer+answer.replace(/\s/g,''));
      await click('View Visual Explanation');
      await page.waitForSelector('.worked-scene');
      assert.equal(await page.$eval('.worked-scene h3', el => el.textContent), title);
      const count = expectedSteps ?? (title === 'Percentage change' ? 7 : title === 'Percentage of a whole' ? 3 : 5);
      assert.equal(await page.$$eval('.ap-dot', dots=>dots.length),count);
      await page.$eval('.worked-scene', el=>{ window.firstWorkedScene = el; });
      const frontFace = async () => {
        await page.$eval('.die-turn',async el=>{
          el.scrollIntoView({block:'center',behavior:'instant'});
          getComputedStyle(el).transform;
          await Promise.all(el.getAnimations().map(animation=>animation.finished));
        });
        return page.$eval('.die-table',el=>{
          const r=el.getBoundingClientRect();
          return Number(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-die-face]')?.dataset.dieFace);
        });
      };
      if (title === 'Cube & dice') assert.equal(await frontFace(),2);
      await page.click('button[title^="Next"]');
      if (title==='Number line' && process.argv.includes('--ruler')) {
        const distance=Number(question.match(/move (\d+)/)[1]);
        const jumps=await page.$$eval('.ar-hop text',els=>els.map(el=>el.textContent));
        assert.deepEqual(jumps,Array(distance).fill(question.includes('left')?'−1':'+1'));
        assert.match(await page.$eval('.ar-diagram',el=>el.getAttribute('aria-label')),new RegExp('endpoint '+answer+'$'));
      }
      if (title === 'Cube & dice') {
        assert.ok([1,3,4,6].includes(await frontFace()));
        await page.click('button[title^="Next"]');
        assert.equal(await frontFace(),5);
        await page.click('button[title^="Previous"]');
      }
      if (title === 'Calendar') assert.equal(await page.$('.ml-calendar'),null);
      if (title === 'Clock angles') {
        assert.equal(await page.$eval('[data-hand=hour]',el=>el.getAttribute('transform')),'rotate(105 100 100)');
        assert.equal(await page.$eval('[data-hand=minute]',el=>el.getAttribute('transform')),'rotate(180 100 100)');
      }
      if (title === 'Balance scale') assert.match(await page.$eval('.worked-scene output', el=>el.textContent), /Right pan lower/);
      if (title.startsWith('Percentage')) {
        assert.equal(await page.$$eval('.ws-grid i',cells=>cells.length),100);
        if (title === 'Percentage of a whole') assert.equal(await page.$eval('.ws-grid',el=>el.getAttribute('aria-label')),'12.5 of 100 squares shaded');
      }
      await page.click('button[title^="Previous"]');
      assert.match(await page.$eval('.ap-step-label',el=>el.textContent),/^Step 1 /);
      await page.$$eval('.ap-dot', dots => dots.at(-1).click());
      assert.ok(await page.$eval('.worked-scene',el=>el===window.firstWorkedScene));
      await click('Explore this example');
      if (control) {
        if (control === 'select') await page.select('.worked-scene select','simple');
        if (control === 'checkbox') await page.click('.worked-scene input[type=checkbox]');
        if (control === 'range') {
          const slider = await page.$(`.worked-scene input[aria-label^="${controlLabel}"]`);
          await slider.focus();
          await page.keyboard.press(title === 'Ratio blocks' ? 'End' : 'Home');
        }
        assert.match(await page.$eval('.worked-scene',el=>el.textContent),expectedChange);
        if (title === 'Balance scale') {
          const heightDifference = () => page.$$eval('.ar-pan',pans=>pans[0].getBoundingClientRect().bottom-pans[1].getBoundingClientRect().bottom);
          for (const [label,direction] of [['+1 left pan',1],['+1 right pan',0],['+1 right pan',-1]]) {
            await click(label);
            await page.waitForFunction(() => !document.querySelector('.ar-beam').getAnimations().some(a=>a.playState==='running'));
            const difference=await heightDifference();
            assert.ok(direction ? direction*difference>2 : Math.abs(difference)<1, 'The beam and pans must follow the weight difference');
          }
        }
        if (title === 'Work efficiency') {
          assert.equal(await page.$$eval('.ar-builder',els=>els.length),2);
          await page.click('.worked-scene input[type=checkbox]');
          await page.focus('input[aria-label="Elapsed time (days)"]');
          await page.keyboard.press('Home');
          assert.match(await page.$eval('.worked-scene output',el=>el.textContent),/completed\s*0%/);
          await page.keyboard.press('End');
          assert.match(await page.$eval('.ws-readings',el=>el.textContent),/33\.3333%.*66\.6667%/);
        }
      } else if (title === 'Percentage change') {
        await page.focus('.worked-scene input[type=range]');
        await page.keyboard.press('End');
        assert.match(await page.$eval('.worked-scene output', el => el.textContent), /140%/);
      } else if (title === 'Percentage of a whole') {
        await page.focus('.worked-scene input[type=range]');
        await page.keyboard.press('End');
        assert.match(await page.$eval('.worked-scene output',el=>el.textContent),/240/);
      } else if (title === 'Pipes & cisterns') {
        await page.click('.worked-scene input[type=checkbox]');
        assert.match(await page.$eval('.worked-scene output', el => el.textContent), /Full in 4 h/);
      } else {
        await click('Tara','.ws-family button');
        assert.match(await page.$eval('.worked-scene output', el => el.textContent), /child of Dev/);
      }
      await click('Reset to worked example');
      assert.equal(await page.$('.worked-scene input'),null);
      assert.ok(await page.$eval('.worked-scene', el => el.scrollWidth <= el.clientWidth + 1));
      await page.click('button[title="Replay"]');
      assert.match(await page.$eval('.ap-step-label',el=>el.textContent),/^Step 1 /);
      console.log(entry, title, 'passed');
    }
  }
} finally { await browser.close(); }

