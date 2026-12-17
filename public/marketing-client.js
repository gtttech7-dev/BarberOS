/* Lightweight public interactions. Pricing is calculated by shared/marketing.ts on the server. */
(() => {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const raw = byId('marketing-settings');
  if (!raw) return;
  let config;
  try { config = JSON.parse(raw.textContent || '{}'); } catch { return; }
  if (/^#[0-9a-f]{6}$/i.test(config.brand?.accent || '')) {
    document.body.style.setProperty('--accent', config.brand.accent);
  }

  // Sticky header, responsive navigation and accessible keyboard-close behavior.
  const header = document.querySelector('.mk-header');
  const menu = byId('mk-menu-toggle');
  const nav = byId('mk-nav');
  const closeMenu = () => {
    nav?.classList.remove('open');
    menu?.setAttribute('aria-expanded', 'false');
    menu?.setAttribute('aria-label', 'Abrir menu');
  };
  menu?.addEventListener('click', () => {
    const expanded = menu.getAttribute('aria-expanded') !== 'true';
    nav?.classList.toggle('open', expanded);
    menu.setAttribute('aria-expanded', String(expanded));
    menu.setAttribute('aria-label', expanded ? 'Fechar menu' : 'Abrir menu');
  });
  nav?.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menu.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.mk-header')) closeMenu();
  });
  window.matchMedia('(min-width: 891px)').addEventListener('change', (event) => {
    if (event.matches) closeMenu();
  });
  const scrolled = () => header?.classList.toggle('scrolled', window.scrollY > 10);
  window.addEventListener('scroll', scrolled, { passive: true });
  scrolled();

  // Reveal only decoratively; all content remains visible without JavaScript.
  const canAnimate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && canAnimate) {
    document.documentElement.classList.add('mk-enhanced');
    const watcher = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('mk-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -20px 0px' });
    document.querySelectorAll('.mk-reveal').forEach((element) => {
      watcher.observe(element);
    });
  } else {
    document.querySelectorAll('.mk-reveal').forEach((element) => element.classList.add('mk-visible'));
  }

  // Demonstration mockups are intentionally illustrative and never use real customer data.
  const demoButtons = Array.from(document.querySelectorAll('[data-demo-tab]'));
  function showDemo(id, focus) {
    demoButtons.forEach((tab) => {
      const active = tab.dataset.demoTab === id;
      tab.classList.toggle('selected', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });
    document.querySelectorAll('[data-demo-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.demoPanel !== id;
    });
  }
  demoButtons.forEach((tab, index) => {
    tab.addEventListener('click', () => showDemo(tab.dataset.demoTab));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? demoButtons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + demoButtons.length) % demoButtons.length;
      showDemo(demoButtons[next].dataset.demoTab, true);
    });
  });

  // These exact, server-produced quotations come from marketingQuote(shared/marketing.ts).
  const pricing = config.pricing;
  const staffInput = byId('mk-staff');
  const period = () => document.querySelector('input[name="mk-period"]:checked')?.value || '1';
  const currency = (cents) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
  let intent = 'test';
  let current = null;
  const message = (template, quote) => String(template || '')
    .replace(/\{staff\} profissionais/g, quote.staff === 1 ? '1 profissional' : quote.staff + ' profissionais')
    .replace(/\{staff\}/g, String(quote.staff))
    .replace(/\{period\}/g, quote.period === '1' ? '1 mês' : quote.period === '3' ? '3 meses' : '1 ano')
    .replace(/\{total\}/g, currency(quote.totalCents));
  const whatsapp = (text) => {
    const digits = String(config.contact?.whatsapp || '').replace(/\D/g, '');
    return /^\d{12,13}$/.test(digits) ? 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text) : '';
  };
  const checkout = () => {
    if (!config.stripe?.enabled || !current) return null;
    const matched = config.stripe.links.find((link) => link.staff === current.staff && link.period === current.period && link.totalCents === current.totalCents);
    if (!matched) return null;
    try {
      const url = new URL(matched.url);
      if (url.protocol === 'https:' && ['buy.stripe.com', 'checkout.stripe.com'].includes(url.hostname)) return matched;
    } catch { /* reject invalid payment URLs */ }
    return null;
  };
  function updateQuote() {
    const staff = Number(staffInput?.value || pricing?.included || 3);
    const term = period();
    current = config.quotes?.[String(staff)]?.[term] || null;
    if (!current) return;
    byId('mk-staff-label')?.replaceChildren(staff === 1 ? '1 profissional' : staff + ' profissionais');
    byId('mk-total')?.replaceChildren(currency(current.totalCents));
    byId('mk-term')?.replaceChildren('Valor total para ' + (term === '1' ? '1 mês' : term === '3' ? '3 meses' : '1 ano'));
    byId('mk-per-month')?.replaceChildren(currency(current.equivalentMonthlyCents));
    byId('mk-per-staff')?.replaceChildren(currency(current.perStaffMonthlyCents));
    const savings = byId('mk-savings');
    if (savings) {
      savings.hidden = current.savingCents <= 0;
      savings.textContent = current.savingCents > 0 ? 'Economize ' + currency(current.savingCents) + ' (' + current.savingPct.toLocaleString('pt-BR') + '%) em relação ao mensal.' : '';
    }
    const stripe = byId('mk-stripe');
    const link = checkout();
    if (stripe) {
      stripe.hidden = !link;
      if (link) {
        stripe.href = link.url;
        stripe.target = '_blank';
        stripe.rel = 'noopener noreferrer';
        stripe.textContent = link.label || 'Pagar com Stripe';
      }
    }
    const direct = byId('mk-contact-direct');
    if (direct) direct.href = whatsapp(message(intent === 'test' ? config.contact.testMessage : config.contact.buyMessage, current)) || '#contato';
  }
  staffInput?.addEventListener('input', updateQuote);
  document.querySelectorAll('input[name="mk-period"]').forEach((item) => item.addEventListener('change', updateQuote));
  function chooseIntent(next) {
    intent = next === 'buy' ? 'buy' : 'test';
    document.querySelectorAll('.mk-contact-tabs button').forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.intent === intent)));
    const status = byId('mk-contact-status');
    if (status) status.textContent = '';
    updateQuote();
  }
  document.querySelectorAll('[data-intent]').forEach((item) => item.addEventListener('click', () => chooseIntent(item.dataset.intent)));

  const faqFilter = byId('mk-faq-filter');
  const normalize = (value) => String(value || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  faqFilter?.addEventListener('input', () => {
    let count = 0;
    const search = normalize(faqFilter.value);
    document.querySelectorAll('[data-faq]').forEach((entry) => {
      entry.hidden = !normalize(entry.dataset.faq).includes(search);
      if (!entry.hidden) count++;
    });
    const empty = byId('mk-faq-empty');
    if (empty) empty.hidden = count > 0;
  });

  // Theme choice is local to the public site, never the tenant workspace.
  const themeBtn = byId('mk-theme');
  let saved = 'system';
  try { saved = localStorage.getItem('barberos-marketing-theme') || 'system'; } catch { /* restricted storage */ }
  let themeMode = ['system', 'light', 'dark'].includes(saved) ? saved : 'system';
  const updateTheme = () => {
    document.body.dataset.theme = themeMode;
    if (themeBtn) {
      const names = { system: 'Sistema', light: 'Claro', dark: 'Escuro' };
      themeBtn.textContent = 'Tema: ' + names[themeMode];
      themeBtn.setAttribute('aria-label', 'Alternar tema. Atual: ' + names[themeMode]);
    }
  };
  themeBtn?.addEventListener('click', () => {
    themeMode = themeMode === 'system' ? 'light' : themeMode === 'light' ? 'dark' : 'system';
    try { localStorage.setItem('barberos-marketing-theme', themeMode); } catch { /* restricted storage */ }
    updateTheme();
  });
  updateTheme();

  // Open the conversation during the real user gesture to avoid popup blockers.
  // A lead is 'registered', not 'contacted', only after the API acknowledges it.
  const form = byId('mk-lead-form');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!current) return;
    const submit = byId('mk-contact-submit');
    const status = byId('mk-contact-status');
    const fields = new FormData(form);
    const url = whatsapp(message(intent === 'test' ? config.contact.testMessage : config.contact.buyMessage, current));
    if (!url) {
      if (status) status.textContent = 'WhatsApp comercial não configurado.';
      return;
    }
    const payload = {
      name: String(fields.get('name') || '').trim(),
      business: String(fields.get('business') || '').trim(),
      phone: String(fields.get('phone') || ''),
      consent: fields.get('consent') === 'on',
      website: String(fields.get('website') || ''),
      staff: current.staff,
      period: current.period,
      intent,
    };
    if (submit) submit.disabled = true;
    if (status) status.textContent = 'Abrindo conversa e registrando interesse…';
    const destination = document.createElement('a');
    destination.href = url;
    destination.target = '_blank';
    destination.rel = 'noopener noreferrer';
    document.body.appendChild(destination);
    destination.click();
    destination.remove();
    try {
      const response = await fetch('/api/v1/marketing/lead', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error('Registro indisponível');
      if (status) status.textContent = 'Interesse registrado. Envie sua mensagem na conversa do WhatsApp.';
    } catch {
      if (status) status.textContent = 'Não foi possível registrar o interesse. Você ainda pode conversar pelo WhatsApp.';
    } finally {
      if (status) {
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Abrir WhatsApp novamente';
        status.append(' ', link);
      }
      if (submit) submit.disabled = false;
    }
  });
  updateQuote();
})();
