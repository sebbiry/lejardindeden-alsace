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
    ['nettoyage', 'entretien de sépulture'], ['fleurissement', 'fleurissement / arrosage'],
    ['regulier', 'abonnement annuel'], ['rechampissage', 'rechampissage des lettres'],
    ['amenagement', 'aménagement paysager de sépulture'], ['autres', 'jardinage / bricolage / nettoyage']
  ]);
  const town = params.get('commune');
  if (['Rixheim', 'Mulhouse', 'Saint-Louis', 'Huningue', 'Belfort'].includes(town)) {
    form.elements.place.value = town;
  }
  const formula = params.get('formule');
  if (['2', '4', '6'].includes(formula)) {
    form.elements.service.value = 'abonnement annuel';
    form.elements.passages.value = formula;
  } else if (services.has(params.get('service'))) {
    form.elements.service.value = services.get(params.get('service'));
  }
  const details = document.getElementById('annualDetails');
  const prices = {
    'Tombe simple': {2:140, 4:240, 6:330},
    'Tombe double': {2:220, 4:400, 6:540}
  };
  function showPlan() {
    details.disabled = details.hidden = form.elements.service.value !== 'abonnement annuel';
    const price = prices[form.elements.tombe.value]?.[form.elements.passages.value];
    document.getElementById('annualRate').textContent = price ? price + ' € par an' : '';
  }
  form.addEventListener('input', showPlan);
  form.addEventListener('change', showPlan);
  window.addEventListener('pageshow', () => { showPlan(); updateBackup(); });
  showPlan();
  const photo = document.getElementById('photo');
  const remove = document.getElementById('removePhoto');
  function validatePhoto() {
    const file = photo.files[0];
    remove.hidden = !file;
    const invalid = file && (file.size > 15 * 1024 * 1024 || !['image/jpeg','image/webp','image/png'].includes(file.type));
    photo.setCustomValidity(invalid ? 'Choisissez une image JPG, PNG ou WebP de 15 Mo maximum, ou retirez la photo.' : '');
    if (invalid) photo.reportValidity();
  }
  photo.addEventListener('change', validatePhoto);
  remove.addEventListener('click', () => {
    photo.value = '';
    validatePhoto();
    status.textContent = 'Photo retirée. Vous pouvez envoyer votre demande sans photo.';
    photo.focus();
  });
  // Send only a resized copy. Keep the original file and metadata on the device.
  async function preparePhoto(file) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    try {
      img.src = url;
      await img.decode();
      const ratio = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const result = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (!result || result.size > 5 * 1024 * 1024) throw new Error('Image non traitée');
      return result;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function requestText() {
    const data = new FormData(form);
    return [
      `Bonjour, je souhaite un devis pour ${data.get('service') || 'une prestation'}.`,
      ...(!details.disabled ? [data.get('tombe') || 'Type de tombe à préciser',
        data.get('passages') ? data.get('passages') + ' passages par an' : 'Fréquence à préciser'] : []),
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
    const original = photo.files[0];
    data.delete('attachment');
    if (data.get('_gotcha')) return;
    updateBackup();
    sending = true;
    submit.disabled = true;
    submit.textContent = 'Envoi en cours…';
    status.textContent = 'Transmission de votre demande en cours…';
    const controller = new AbortController();
    let timeout;
    photo.disabled = remove.disabled = true;
    try {
      if (original) {
        status.textContent = 'Préparation de la photo…';
        try {
          data.set('attachment', await preparePhoto(original), 'photo-devis.jpg');
        } catch {
          status.textContent = 'Impossible de préparer cette image. Choisissez une autre photo ou retirez-la pour envoyer la demande.';
          status.focus();
          return;
        }
      }
      status.textContent = 'Transmission de votre demande en cours…';
      timeout = setTimeout(() => controller.abort(), original ? 60000 : 15000);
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
      photo.disabled = remove.disabled = false;
      sending = false;
      submit.disabled = false;
      submit.textContent = 'Envoyer ma demande';
    }
  });
})();
