// Small extras. Every page works without this file, except sending a form (the spam check needs it).

// The year in the footer
document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

// Local time of each office
const clocks = document.querySelectorAll('time[data-zone]');
const tick = () => clocks.forEach(el => {
  el.firstChild.data = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: el.dataset.zone }).format();
});
if (clocks.length) { tick(); setInterval(tick, 30000); }

// Menu on small screens: close it with Escape or a click elsewhere
const menu = document.querySelector('.mnav');
document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
});

// Contact page: /contact-us/#riyadh and the links on the office cards choose that office in the form
const chooseOffice = id => document.querySelectorAll('input[name=office]').forEach(el => {
  if (el.value.toLowerCase() === id) el.checked = true;
});
chooseOffice(location.hash.slice(1));
addEventListener('hashchange', () => chooseOffice(location.hash.slice(1)));
document.querySelectorAll('[data-office]').forEach(el => el.addEventListener('click', () => chooseOffice(el.dataset.office)));

// Forms
let spamCheck;
const loadSpamCheck = () => spamCheck ??= new Promise((ready, failed) => {
  const script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  script.onload = ready;
  script.onerror = failed;
  document.head.append(script);
});

document.querySelectorAll('form.enquiry').forEach(form => {
  form.noValidate = true; // our own messages, under each field
  const button = form.querySelector('button[type=submit]');
  const say = form.querySelector('.say');
  const box = form.querySelector('.check');
  const done = form.nextElementSibling;
  const preview = 'preview' in form.dataset;
  const mail = form.dataset.mail;
  let widget, token = '';

  const noCheck = () => { say.textContent = `The spam check could not be loaded, so this form cannot be sent. Please email us at ${mail}.`; };
  if (!preview) new IntersectionObserver((seen, watcher) => {
    if (!seen.some(entry => entry.isIntersecting)) return;
    watcher.disconnect();
    loadSpamCheck().then(() => {
      widget = turnstile.render(box, {
        sitekey: box.dataset.key, theme: 'dark', size: box.clientWidth < 300 ? 'compact' : 'flexible',
        callback: value => { token = value; say.textContent = ''; },
        'expired-callback': () => { token = ''; },
        'error-callback': noCheck,
      });
    }).catch(noCheck);
  }, { rootMargin: '600px' }).observe(form);

  // One message under each field that needs attention
  const mark = (field, wrong) => {
    field.classList.toggle('bad', wrong);
    field.querySelectorAll('input, select, textarea').forEach(el => el.setAttribute('aria-invalid', wrong));
  };
  const isWrong = field => [...field.querySelectorAll('input, select, textarea')].some(el => !el.checkValidity() || (el.required && !el.value.trim()));
  form.addEventListener('change', event => {
    const field = event.target.closest('.field');
    if (field?.classList.contains('bad')) mark(field, isWrong(field));
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    say.textContent = '';
    const fields = [...form.querySelectorAll('.field')];
    fields.forEach(field => mark(field, isWrong(field)));
    const first = form.querySelector('.bad :is(input, select, textarea)');
    if (first) return first.focus();
    if (!preview && !token) { say.textContent = 'Please wait until the spam check above is finished, then send again.'; return; }

    if (!preview) {
      const label = button.firstElementChild;
      const before = label.textContent;
      label.textContent = 'Sending';
      button.disabled = true;
      try {
        const reply = await fetch(form.action, { method: 'POST', body: new FormData(form) });
        const answer = await reply.json();
        if (!answer.ok) {
          (answer.fields ?? []).forEach(id => { const el = form.querySelector(`[data-field="${CSS.escape(id)}"]`); if (el) mark(el, true); });
          form.querySelector('.bad :is(input, select, textarea)')?.focus();
          say.textContent = answer.message;
          return;
        }
      } catch {
        say.textContent = `Your message could not be sent. Please try again, or email us at ${mail}.`;
        return;
      } finally {
        label.textContent = before;
        button.disabled = false;
        token = '';
        turnstile.reset(widget); // a check counts for one try only
      }
    }
    done.querySelector('[data-email]').textContent = form.elements.email.value;
    form.hidden = true;
    done.hidden = false;
    done.querySelector('h2').focus();
  });

  done.querySelector('button').addEventListener('click', () => {
    form.reset();
    done.hidden = true;
    form.hidden = false;
    form.querySelector('input, select, textarea').focus();
  });
});
