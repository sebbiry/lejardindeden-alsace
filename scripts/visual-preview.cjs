const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:8765';
const paths = ['/', '/entretien-sepultures-haut-rhin.html', '/entretien-tombe-rixheim.html', '/entretien-tombe-mulhouse.html', '/entretien-tombe-saint-louis-huningue.html', '/entretien-tombe-belfort.html', '/entretien-sepulture-a-distance.html', '/entretien-regulier-sepulture.html', '/contact.html'];
(async () => {
  await fs.mkdir('preview-output', { recursive: true });
  const browser = await chromium.launch({headless:true});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844}, deviceScaleFactor:1, isMobile:true, hasTouch:true});
    // Block external requests, including all form transmissions. No production data is used.
    await context.route('**/*', route => {
      const r = route.request();
      return r.url().startsWith(origin + '/') && ['GET','HEAD'].includes(r.method()) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (let attempt=0; attempt<10; attempt++) {
      try { await page.goto(origin+'/'); break; }
      catch(e) { if(attempt===9) throw e; await new Promise(r=>setTimeout(r,500)); }
    }
    for (const path of paths) {
      const response = await page.goto(origin+path, {waitUntil:'load'});
      assert.equal(response.status(),200,path);
      assert.equal(await page.locator('h1').count(),1,path);
      await page.evaluate(async () => {
        for (const img of document.images) img.loading='eager';
        await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})));
        await document.fonts.ready;
      });
      const missing = await page.evaluate(()=>[...document.images].filter(i=>i.complete&&!i.naturalWidth&&i.src.startsWith(location.origin)).map(i=>i.src));
      assert.deepEqual(missing,[],path+' local images');
      const overflow = await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+2);
      assert.equal(overflow,false,path+' horizontal overflow');
      await page.screenshot({path:'preview-output/'+(path==='/'?'accueil':path.slice(1,-5))+'.png',fullPage:true});
      console.log('Mobile render OK: '+path);
    }
    await page.goto(origin+'/');
    await page.locator('.menu-btn').click();
    assert.equal(await page.locator('.menu-btn').getAttribute('aria-expanded'),'true');
    await page.locator('.services-toggle').click();
    assert.equal(await page.locator('#services-submenu').isVisible(),true);
    await page.screenshot({path:'preview-output/menu-mobile.png'});
    for (const n of ['2','4','6']) {
      await page.goto(origin+'/contact.html?formule='+n);
      assert.equal(await page.locator('#emailQuoteForm select[name=service]').inputValue(),'abonnement annuel — '+n+' passages');
    }
    assert.deepEqual(errors,[]);
    console.log('Mobile menu and subscription preselection OK. No form sent.');
    await context.close();
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
