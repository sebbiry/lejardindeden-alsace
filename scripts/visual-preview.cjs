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
    const compare = page.locator('.eden-compare');
    const prices = compare.locator('table');
    assert.equal(await prices.isVisible(),false);
    await compare.locator('summary').click();
    assert.equal(await prices.isVisible(),true);
    assert.equal(await prices.locator('tbody tr').count(),4);
    assert.equal(await compare.evaluate(el=>el.scrollWidth <= el.clientWidth+1),true);
    await compare.locator('summary').click();
    assert.equal(await prices.isVisible(),false);
    await page.goto(origin+'/');
    await page.locator('.menu-btn').click();
    assert.equal(await page.locator('.menu-btn').getAttribute('aria-expanded'),'true');
    await page.locator('.services-toggle').click();
    assert.equal(await page.locator('#services-submenu').isVisible(),true);
    await page.screenshot({path:'preview-output/menu-mobile.png'});
    await page.goto(origin+'/guides.html');
    await page.locator('.menu-btn').click();
    await page.locator('.services-toggle').click();
    const menuLinks = page.locator('#services-submenu a');
    assert.equal(await menuLinks.last().isVisible(),true);
    assert.deepEqual((await menuLinks.allTextContents()).slice(-3),['Guides & conseils','Toussaint','Autres services']);
    assert.equal(await page.locator('main h2 a + a').count(),0);
    for (const n of ['2','4','6']) {
      await page.goto(origin+'/contact.html?formule='+n);
      assert.equal(await page.locator('#emailQuoteForm select[name=service]').inputValue(),'abonnement annuel');
      assert.equal(await page.inputValue('[name=passages]:checked'),n);
      assert.equal(await page.locator('#annualDetails').isVisible(),true);
      assert.equal(await page.locator('[name=tombe]').first().evaluate(el=>el.validity.valueMissing),true);
      for (const [type, rates] of [['simple',{2:140,4:240,6:330}],['double',{2:220,4:400,6:540}]]) {
        const name = 'Tombe '+type;
        await page.getByRole('radio',{name}).check();
        assert.equal(await page.innerText('#annualRate'),rates[n]+' € par an');
        const fields = await page.locator('#emailQuoteForm').evaluate(form=>{
          const data = new FormData(form);
          return [data.get('tombe'),data.get('passages')];
        });
        assert.deepEqual(fields,[name,n]);
        for (const id of ['#quoteEmail','#quoteSms']) {
          const message = decodeURIComponent(await page.getAttribute(id,'href'));
          assert(message.includes(name) && message.includes(n+' passages par an'));
        }
      }
      await page.selectOption('#service','nettoyage de tombe');
      assert.equal(await page.locator('#annualDetails').isHidden(),true);
      assert.equal(await page.locator('#emailQuoteForm').evaluate(form=>new FormData(form).has('tombe')),false);
    }
    await page.goto(origin+'/entretien-tombe-rixheim.html');
    await page.getByRole('link',{name:'Demander un devis pour Rixheim'}).click();
    await page.waitForURL('**/contact.html?commune=Rixheim');
    assert.equal(await page.inputValue('#place'),'Rixheim');
    await page.goto(origin+'/nettoyage-tombe.html');
    const quote = page.locator('.mobile-cta a[href*="contact"]');
    assert.equal(await quote.evaluate(a=>a.href),origin+'/contact.html?service=nettoyage');
    await quote.click();
    await page.waitForURL('**/contact.html?service=nettoyage');
    assert.equal(await page.inputValue('#service'),'nettoyage de tombe');
    await page.fill('input[name=name]', 'Test');
    await page.fill('#email','test@example.org');
    await page.fill('#place','Rixheim');
    const original = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width=2400;
      canvas.height=1200;
      return canvas.toDataURL().split(',')[1];
    });
    let requests = 0;
    const bodies = [];
    // The form is handled entirely in this browser test, never forwarded.
    await page.route('https://formspree.io/**', async route => {
      if (route.request().method() !== 'POST') return route.abort();
      requests++;
      bodies.push(route.request().postDataBuffer().toString('latin1'));
      await route.fulfill({status: requests===1?403:200,headers:{'Access-Control-Allow-Origin':origin},body:'{}'});
    });
    const send = page.locator('#emailQuoteForm button[type=submit]');
    await page.setInputFiles('#photo',{name:'original.png',mimeType:'image/png',buffer:Buffer.from(original,'base64')});
    await send.click();
    await page.getByText(/Envoi refusé/).waitFor({timeout:5000});
    assert.equal(requests,1);
    assert.ok(bodies[0].includes('photo-devis.jpg') && !bodies[0].includes('original.png'));
    await page.click('#removePhoto');
    assert.equal(await page.inputValue('#place'),'Rixheim');
    await send.click();
    await page.waitForURL(origin+'/demande-envoyee.html',{timeout:5000});
    assert.equal(requests,2);
    assert.ok(!bodies[1].includes('name="attachment"'));
    console.log('Mobile quote, resized photo and fallback OK. Network intercepted.');
    assert.deepEqual(errors,[]);
    console.log('Mobile menu and subscription preselection OK. No form sent.');
    await context.close();
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
