const menu=document.querySelector('.menu-btn');const nav=document.querySelector('.navlinks');if(menu&&nav){menu.addEventListener('click',()=>{nav.classList.toggle('open');menu.setAttribute('aria-expanded',nav.classList.contains('open'))})}
const form=document.querySelector('#quoteForm');if(form){form.addEventListener('submit',e=>{e.preventDefault();const d=new FormData(form);const lines=[`Bonjour, je souhaite un devis pour ${d.get('service')}.`,`Nom : ${d.get('name')}`,`Commune / cimetière : ${d.get('place')}`,`Téléphone : ${d.get('phone')}`,`Précisions : ${d.get('message')||'—'}`];location.href=`sms:+33744400810?body=${encodeURIComponent(lines.join('\n'))}`})}

if(!document.querySelector('.mobile-cta')){const bar=document.createElement('div');bar.className='mobile-cta';bar.innerHTML='<a href="tel:+33744400810">Appeler</a><a href="/contact.html">Devis gratuit</a>';document.body.appendChild(bar)}


const photoLinks=document.querySelectorAll('.photo-open');
if(photoLinks.length){
 const dialog=document.createElement('dialog');dialog.className='photo-dialog';dialog.setAttribute('aria-label','Photographie agrandie');
 dialog.innerHTML='<button type="button" class="photo-close" aria-label="Fermer la photographie">Fermer ×</button><img alt=""><p></p>';document.body.appendChild(dialog);
 const full=dialog.querySelector('img');let trigger;
 photoLinks.forEach(link=>link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();trigger=link;full.src=link.href;full.alt=link.querySelector('img')?.alt||'Réalisation du Jardin d’Éden';dialog.querySelector('p').textContent=full.alt;dialog.showModal();}));
 dialog.querySelector('button').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});dialog.addEventListener('close',()=>trigger?.focus());
}

const serviceGroup=document.querySelector('.nav-services');
const serviceToggle=document.querySelector('.services-toggle');
const serviceSubmenu=document.querySelector('#services-submenu');
if(serviceGroup&&serviceToggle&&serviceSubmenu){
 const closeServices=()=>{serviceSubmenu.hidden=true;serviceToggle.setAttribute('aria-expanded','false');serviceToggle.setAttribute('aria-label','Afficher les prestations et guides')};
 serviceToggle.addEventListener('click',()=>{const opening=serviceSubmenu.hidden;serviceSubmenu.hidden=!opening;serviceToggle.setAttribute('aria-expanded',String(opening));serviceToggle.setAttribute('aria-label',opening?'Masquer les prestations et guides':'Afficher les prestations et guides')});
 document.addEventListener('click',event=>{if(!serviceGroup.contains(event.target))closeServices()});
 serviceGroup.addEventListener('focusout',event=>{if(!serviceGroup.contains(event.relatedTarget))closeServices()});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(!serviceSubmenu.hidden){closeServices();serviceToggle.focus()}else if(nav?.classList.contains('open')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.focus()}}});
 menu?.addEventListener('click',()=>{if(!nav.classList.contains('open'))closeServices()});
}

// Close the mobile menu when the page scrolls; scrolling within nav stays usable.
if(menu&&nav){
 let menuOpenedAt=window.scrollY;
 menu.addEventListener('click',()=>{menuOpenedAt=window.scrollY});
 window.addEventListener('scroll',()=>{
  if(!window.matchMedia('(max-width: 900px)').matches||!nav.classList.contains('open'))return;
  if(Math.abs(window.scrollY-menuOpenedAt)<12)return;
  nav.classList.remove('open');
  menu.setAttribute('aria-expanded','false');
  if(serviceSubmenu)serviceSubmenu.hidden=true;
  if(serviceToggle){serviceToggle.setAttribute('aria-expanded','false');serviceToggle.setAttribute('aria-label','Afficher les prestations et guides')}
 },{passive:true});
}

const mobileQuote = document.querySelector('.mobile-cta a[href="/contact.html"]');
const pageQuote = document.querySelector('.navlinks a[href^="/contact.html?"]');
if (mobileQuote && pageQuote) mobileQuote.href = pageQuote.href;

// Do not load Analytics, or queue visits, before a positive choice.
(() => {
  if (!['lejardindeden-alsace.fr', 'www.lejardindeden-alsace.fr'].includes(location.hostname)) return;
  const id = 'G-C2QQJ38ZC7';
  const key = 'eden-audience-v1';
  const footer = document.querySelector('footer');
  if (!footer) return;
  let choice;
  let sent = false;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && saved.until > Date.now()) choice = saved.allow === true;
    if (/^\/demande-envoyee(?:\.html)?\/?$/.test(location.pathname)) {
      sent = sessionStorage.getItem('eden-quote-sent') === '1';
      sessionStorage.removeItem('eden-quote-sent');
    }
  } catch { /* No persistent storage available. */ }

  const panel = document.createElement('section');
  panel.className = 'audience-choice';
  panel.setAttribute('aria-label', 'Mesure d’audience');
  panel.innerHTML = '<p>Autorisez-vous les cookies Google Analytics pour mesurer les visites et les demandes de devis ? <a href="/confidentialite.html">En savoir plus</a></p><button type="button">Accepter</button> <button type="button">Refuser</button>';
  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'audience-settings';
  settings.textContent = 'Mesure d’audience';
  const hero = document.querySelector('main > .hero');
  if (hero) hero.after(panel);
  else footer.before(panel);
  footer.append(settings);
  const [yes, no] = panel.querySelectorAll('button');
  panel.hidden = choice !== undefined;
  settings.onclick = () => {
    panel.hidden = false;
    panel.scrollIntoView({block:'center'});
    yes.focus({preventScroll:true});
  };

  let loaded = false;
  function enable() {
    window['ga-disable-' + id] = false;
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    function track() { window.dataLayer.push(arguments); }
    track('js', new Date());
    track('config', id, {
      page_location: location.origin + location.pathname,
      page_referrer: '', allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    if (sent) track('event', 'generate_lead');
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!choice || !link) return;
      const channel = link.protocol.slice(0, -1);
      if (['mailto','tel','sms'].includes(channel)) track('event', 'contact_click', { channel });
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }
  function select(allow) {
    choice = allow;
    try {
      localStorage.setItem(key, JSON.stringify({allow, until: Date.now() + 180 * 86400000}));
    } catch { /* Use this page only. */ }
    panel.hidden = true;
    if (document.activeElement === settings) settings.blur();
    if (allow) return enable();
    window['ga-disable-' + id] = true;
    for (const name of ['_ga', '_ga_' + id.slice(2)]) {
      for (const domain of ['', ';domain=' + location.hostname, ';domain=lejardindeden-alsace.fr']) {
        document.cookie = name + '=;max-age=0;path=/' + domain;
      }
    }
  }
  yes.onclick = () => select(true);
  no.onclick = () => select(false);
  if (choice) enable();
})();
