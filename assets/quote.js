(() => {
  const form = document.getElementById('emailQuoteForm');
  if (!form) return;
  const status = document.getElementById('quoteStatus');
  const submit = form.querySelector('button[type="submit"]');
  const emailLink = document.getElementById('quoteEmail');
  const smsLink = document.getElementById('quoteSms');
  const copyText = document.getElementById('quoteCopyText');
  let sending = false;
  const params = new URLSearchParams(window.location.search);
  const services = new Map([
    ['nettoyage', 'nettoyage de tombe'], ['fleurissement', 'fleurissement / arrosage'],
    ['regulier', 'entretien régulier'], ['rechampissage', 'rechampissage des lettres'],
    ['amenagement', 'aménagement paysager de sépulture'], ['autres', 'jardinage / bricolage / nettoyage']
  ]);
  const town = params.get('commune');
  if (['Rixheim', 'Mulhouse', 'Saint-Louis', 'Huningue', 'Belfort'].includes(town)) {
    form.elements.place.value = town;
  }
  const formula = params.get('formule');
  if (['2', '4', '6'].includes(formula)) {
    form.elements.service.value = `abonnement annuel — ${formula} passages`;
  } else if (services.has(params.get('service'))) {
    form.elements.service.value = services.get(params.get('service'));
  }
  const photo = document.getElementById('photo');
  const remove = document.getElementById('removePhoto');
  function validatePhoto() {
    const file = photo.files[0];
    remove.hidden = !file;
    const invalid = file && (file.size > 5 * 1024 * 1024 || !['image/jpeg','image/webp','image/png'].includes(file.type));
    photo.setCustomValidity(invalid ? 'Choisissez une image JPG, PNG ou WebP de 5 Mo maximum, ou retirez la photo.' : '');
    if (invalid) photo.reportValidity();
  }
  photo.addEventListener('change', validatePhoto);
  remove.addEventListener('click', () => {
    photo.value = '';
    validatePhoto();
    status.textContent = 'Photo retirée. Vous pouvez envoyer votre demande sans photo.';
    photo.focus();
  });
  function requestText() {
    const data = new FormData(form);
    return [
      `Bonjour, je souhaite un devis pour ${data.get('service') || 'une prestation'}.`,
      `Nom : ${data.get('name') || '—'}`,
      `E-mail : ${data.get('email') || '—'}`,
      `Téléphone : ${data.get('phone') || '—'}`,
      `Commune / cimetière : ${data.get('place') || '—'}`,
      `Précisions : ${data.get('message') || '—'}`
    ].join('\n');
  }
  function updateBackup() {
    const body = encodeURIComponent(requestText());
    emailLink.href = 'mailto:ns.lejardin.eden@gmail.com?subject=' + encodeURIComponent('Demande de devis — Le Jardin d’Eden') + '&body=' + body;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    smsLink.href = 'sms:+33744400810' + (ios ? '&' : '?') + 'body=' + body;
    copyText.value = requestText();
  }
  form.addEventListener('input', updateBackup);
  form.addEventListener('change', updateBackup);
  emailLink.addEventListener('click', updateBackup);
  smsLink.addEventListener('click', updateBackup);
  updateBackup();
  document.getElementById('quoteCopy').addEventListener('click', async () => {
    updateBackup();
    try {
      await navigator.clipboard.writeText(requestText());
      status.textContent = 'Demande copiée. Collez-la dans votre e-mail ou SMS pour l’envoyer.';
    } catch {
      copyText.hidden = false;
      copyText.focus();
      copyText.select();
      status.textContent = 'Copiez le texte sélectionné ci-dessous, puis collez-le dans votre e-mail ou SMS.';
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !form.reportValidity()) return;
    const data = new FormData(form);
    if (!photo.files.length) data.delete('attachment');
    if (data.get('_gotcha')) return;
    updateBackup();
    sending = true;
    submit.disabled = true;
    submit.textContent = 'Envoi en cours…';
    status.textContent = 'Transmission de votre demande en cours…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), photo.files.length ? 60000 : 15000);
    try {
      const response = await fetch(form.action, {
        method: 'POST', headers: {'Accept': 'application/json'},
        body: data, signal: controller.signal
      });
      if (!response.ok && data.has('attachment') && [400,403,413,415,422].includes(response.status)) {
        status.textContent = 'Envoi refusé. Retirez la photo et renvoyez le devis, puis joignez la photo par e-mail ou SMS.';
        status.focus();
        return;
      }
      if (!response.ok) throw new Error('Service unavailable');
      try { sessionStorage.setItem('eden-quote-sent', '1'); } catch {}
      window.location.assign('/demande-envoyee.html');
    } catch {
      status.textContent = 'L’envoi n’a pas pu être confirmé. Votre demande reste affichée. Vous pouvez réessayer ou utiliser « Par e-mail » ou « Par SMS » ci-dessous, puis appuyer sur Envoyer dans votre messagerie.';
      status.focus();
    } finally {
      clearTimeout(timeout);
      sending = false;
      submit.disabled = false;
      submit.textContent = 'Envoyer ma demande';
    }
  });
})();
