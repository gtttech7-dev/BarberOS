/**
 * Public, server-rendered marketing experience. Pure presentation; commercial prices,
 * authorization and publication continue to live in shared/marketing and marketing.ts.
 */
import {
  centsBR,
  marketingQuote,
  safeMediaUrl,
  youtubeEmbed,
  type MarketingSettings,
} from '../../shared/marketing.ts';

const htmlEntities: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};
const escapeHtml = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (character) => htmlEntities[character] ?? character);

const iconPaths: Record<string, string> = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h3m-3 4h3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18m0-18c5 5 5 13 0 18"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 9V6a2 2 0 0 1 2-2h13m3 7h-6a2 2 0 0 0 0 4h6"/>',
  package: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/>',
  chart: '<path d="M4 20h16M6 17v-5m6 5V5m6 12V9"/>',
  star: '<path d="m12 2 3 6 7 .9-5 5 .9 7-5.9-3.1L6 21l1-7.1-5-5L9 8z"/>',
  paint: '<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4 2 2 0 0 1 1-3h2a4 4 0 0 0 4-4 9 9 0 0 0-9-7Z"/><path d="M7 12h.01M9 7h.01M15 7h.01M17 11h.01"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 12 12M14 10l6-6m-12 12 4-4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  arrow: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
};
const icon = (name: string, size = 24) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] ?? iconPaths.star}</svg>`;

const demoPanels: Record<string, { title: string; caption: string; eyebrow: string; content: string }> = {
  agenda: {
    title: 'Um dia de atendimentos, sem confusão.',
    caption: 'Acompanhe os horários e os profissionais em uma visão organizada.',
    eyebrow: '01 / AGENDAMENTOS',
    content: `<div class="mk-demo-days"><span class="selected">SEG 14</span><span>TER 15</span><span>QUA 16</span><span>QUI 17</span><span>SEX 18</span></div>
      <div class="mk-demo-schedule"><div class="mk-demo-hour"><b>09:00</b><div class="mk-demo-slot booked"><span>Atendimento exemplo</span><small>Corte masculino · Profissional A</small></div></div><div class="mk-demo-hour"><b>10:00</b><div class="mk-demo-slot"><span>Horário disponível</span><small>Disponibilidade organizada por profissional</small></div></div><div class="mk-demo-hour"><b>11:00</b><div class="mk-demo-slot booked"><span>Atendimento exemplo</span><small>Barba e corte · Profissional B</small></div></div></div>`,
  },
  finance: {
    title: 'Saiba o que entrou, o que saiu e o que falta conferir.',
    caption: 'Visualize categorias e movimentações em um único lugar.',
    eyebrow: '02 / FINANCEIRO',
    content: `<div class="mk-demo-finance-grid"><div><small>Entradas</small><strong>Recebimentos</strong><span>Serviços e produtos</span></div><div><small>Saídas</small><strong>Despesas</strong><span>Custos e pagamentos</span></div><div><small>Rotina</small><strong>Fechamento</strong><span>Conferência de caixa</span></div></div><div class="mk-demo-flow"><span>Visão por categoria</span><div><i style="width:68%"></i></div><div><i style="width:43%"></i></div><div><i style="width:82%"></i></div><small>Gráfico demonstrativo, sem dados reais</small></div>`,
  },
  inventory: {
    title: 'Produtos e movimentações sempre à vista.',
    caption: 'Consulte o cadastro, acompanhe o estoque e encontre o que precisa de atenção.',
    eyebrow: '03 / ESTOQUE',
    content: `<div class="mk-demo-table"><div class="mk-demo-table-head"><span>Produto</span><span>Categoria</span><span>Situação</span></div><div><strong>Pomada modeladora</strong><span>Finalização</span><em class="ok">Disponível</em></div><div><strong>Shampoo profissional</strong><span>Cuidados</span><em class="attention">Verificar</em></div><div><strong>Óleo para barba</strong><span>Barba</span><em class="ok">Disponível</em></div></div><small class="mk-demo-disclaimer">Itens e status apenas ilustrativos</small>`,
  },
  customers: {
    title: 'O histórico do cliente não precisa ficar espalhado.',
    caption: 'Encontre cadastros e informações do relacionamento com sua clientela.',
    eyebrow: '04 / CLIENTES',
    content: `<div class="mk-demo-customer"><div class="mk-avatar">CE</div><div><strong>Cliente de exemplo</strong><small>Ficha demonstrativa</small></div><span class="mk-demo-chip">Histórico organizado</span></div><div class="mk-demo-customer-rows"><div><span>Cadastro</span><b>Informações em um lugar</b></div><div><span>Atendimentos</span><b>Histórico por cliente</b></div><div><span>Relacionamento</span><b>Continuidade no cuidado</b></div></div>`,
  },
  team: {
    title: 'Cada profissional com seu lugar na operação.',
    caption: 'Organize equipe, permissões e informações de comissões.',
    eyebrow: '05 / EQUIPE',
    content: `<div class="mk-demo-team"><div><span class="mk-avatar">PA</span><strong>Profissional A</strong><small>Agenda e atendimentos</small></div><div><span class="mk-avatar">PB</span><strong>Profissional B</strong><small>Agenda e atendimentos</small></div><div><span class="mk-avatar">PC</span><strong>Profissional C</strong><small>Agenda e atendimentos</small></div></div><div class="mk-demo-team-note">Perfis, acessos e gestão de equipe em um só sistema.</div>`,
  },
};
const demoTabs = [
  { id: 'agenda', label: 'Agenda', icon: 'calendar' },
  { id: 'finance', label: 'Financeiro', icon: 'wallet' },
  { id: 'inventory', label: 'Estoque', icon: 'package' },
  { id: 'customers', label: 'Clientes', icon: 'users' },
  { id: 'team', label: 'Equipe', icon: 'scissors' },
] as const;

function hero(cfg: MarketingSettings): string {
  const secondaryLink = cfg.hero.secondaryLabel.toLocaleLowerCase('pt-BR').includes('plan') && cfg.sections.pricing ? '#simulador' : cfg.sections.media ? '#demo' : cfg.sections.features ? '#features' : '#contato';
  return `<section class="mk-hero" id="inicio" data-marketing-section="hero"><div class="mk-hero-glow" aria-hidden="true"></div><div class="mk-wrap mk-hero-grid">
    <div class="mk-hero-content"><span class="mk-eyebrow"><span class="mk-eyebrow-dot"></span>${escapeHtml(cfg.hero.eyebrow)}</span>
      <h1>${escapeHtml(cfg.hero.title)}</h1>
      <p class="mk-hero-description">${escapeHtml(cfg.hero.description)}</p>
      <div class="mk-actions"><a class="mk-btn mk-btn-primary" href="#contato" data-intent="test">${escapeHtml(cfg.hero.primaryLabel)}${icon('arrow', 18)}</a><a class="mk-btn mk-btn-ghost" href="${secondaryLink}">${escapeHtml(cfg.hero.secondaryLabel)}</a></div>
      <div class="mk-hero-points"><span>${icon('check', 16)} Agendamentos organizados</span><span>${icon('check', 16)} Financeiro em um só lugar</span></div>
      <p class="mk-hero-note">Teste de 3 dias · Liberação manual · Sem cartão de crédito</p>
    </div>
    <div class="mk-hero-art" aria-label="Prévia ilustrativa do painel de gestão">
      <div class="mk-orbit mk-orbit-one" aria-hidden="true"></div><div class="mk-orbit mk-orbit-two" aria-hidden="true"></div>
      <div class="mk-hero-device"><div class="mk-device-top"><span class="mk-device-dots"><i></i><i></i><i></i></span><span>Visão da barbearia</span><span class="mk-device-online"><i></i> Exemplo</span></div>
        <div class="mk-device-body"><aside><span class="mk-mini-brand">B<span>OS</span></span><span class="mk-mini-nav active">${icon('chart', 16)} Visão geral</span><span class="mk-mini-nav">${icon('calendar', 16)} Agenda</span><span class="mk-mini-nav">${icon('wallet', 16)} Financeiro</span><span class="mk-mini-nav">${icon('package', 16)} Estoque</span><span class="mk-mini-nav">${icon('users', 16)} Equipe</span></aside>
          <div class="mk-device-content"><div class="mk-device-greeting"><div><small>MEU NEGÓCIO</small><strong>Gestão em um só lugar.</strong></div><div class="mk-device-user">OS</div></div>
            <div class="mk-device-stats"><div><span>${icon('calendar', 17)}</span><small>Agenda</small><strong>Organizada</strong></div><div><span>${icon('wallet', 17)}</span><small>Caixa</small><strong>Visível</strong></div><div><span>${icon('users', 17)}</span><small>Equipe</small><strong>Conectada</strong></div></div>
            <div class="mk-device-bottom"><div class="mk-device-activity"><div><strong>Próximos horários</strong><span>Agenda da equipe</span></div><div class="mk-device-appointment"><b>09:00</b><span>Atendimento de exemplo<small>Profissional A</small></span><i></i></div><div class="mk-device-appointment"><b>10:30</b><span>Horário reservado<small>Profissional B</small></span><i></i></div><div class="mk-device-appointment"><b>11:00</b><span>Disponível<small>Profissional A</small></span><i class="is-free"></i></div></div><div class="mk-device-control"><strong>Sua operação</strong><div class="mk-device-mini-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><small>Visualização ilustrativa</small></div></div>
          </div>
        </div>
      </div>
      <div class="mk-hero-float"><span class="mk-float-icon">${icon('check', 19)}</span><div><strong>Mais clareza na rotina</strong><small>Agenda, caixa e equipe</small></div></div>
      <span class="mk-art-disclaimer">Interface ilustrativa · Sem dados reais</span>
    </div></div><div class="mk-hero-edge" aria-hidden="true"></div></section>`;
}

function features(cfg: MarketingSettings): string {
  const visible = cfg.features.filter((feature) => feature.visible);
  return `<section id="features" data-marketing-section="features" class="mk-section mk-features-section"><div class="mk-wrap">
    <div class="mk-problem-intro mk-reveal"><div><span class="mk-overline">PARECE FAMILIAR?</span><h2>Administrar uma barbearia não deveria ser um quebra-cabeça.</h2></div><p>Quando agenda, despesas, produtos e equipe ficam em lugares diferentes, até as decisões simples se tornam difíceis. O BarberOS reúne o essencial na mesma rotina.</p></div>
    <div class="mk-problem-list mk-reveal"><div><span>01</span><p>Horários anotados em vários lugares</p></div><div><span>02</span><p>Entradas e saídas difíceis de acompanhar</p></div><div><span>03</span><p>Estoque e equipe sem visão centralizada</p></div></div>
    <div class="mk-section-heading mk-reveal"><div><span class="mk-overline">UMA PLATAFORMA, VÁRIAS POSSIBILIDADES</span><h2>${escapeHtml(cfg.sectionTitles.features ?? 'Sua operação em um só lugar')}</h2></div><p>Entenda como cada área pode ajudar você a organizar o trabalho, do primeiro agendamento ao fechamento do caixa.</p></div>
    <div class="mk-feature-grid">${visible.map((feature, index) => `<article class="mk-feature mk-reveal"><div class="mk-feature-top"><span class="mk-feature-icon">${icon(feature.icon, 23)}</span><span class="mk-feature-index">${String(index + 1).padStart(2, '0')}</span></div><h3>${escapeHtml(feature.title)}</h3><p>${escapeHtml(feature.description)}</p><span class="mk-feature-line"></span></article>`).join('')}</div>
  </div></section>`;
}

function steps(cfg: MarketingSettings): string {
  const items = [
    ['01', 'Conheça o sistema', 'Explore as funções e visualize como sua barbearia pode ser organizada.'],
    ['02', 'Solicite seu teste', 'Converse pelo WhatsApp e peça seu acesso gratuito de 3 dias.'],
    ['03', 'Configure sua barbearia', 'Após a liberação manual, cadastre profissionais, serviços e horários.'],
    ['04', 'Escolha seu plano', 'Se fizer sentido para seu negócio, simule o valor e combine a contratação.'],
  ];
  return `<section data-marketing-section="steps" class="mk-section mk-steps" id="como-funciona"><div class="mk-wrap"><div class="mk-section-heading mk-reveal"><div><span class="mk-overline">SEM COMPLICAÇÃO</span><h2>${escapeHtml(cfg.sectionTitles.steps ?? 'Simples de começar.')}</h2></div><p>Sem instalação complexa. O acesso é liberado manualmente e você pode começar a conhecer a plataforma.</p></div>
    <div class="mk-step-grid">${items.map(([n, name, text]) => `<article class="mk-step mk-reveal"><span class="mk-step-number">${n}</span><div class="mk-step-connector" aria-hidden="true"></div><h3>${name}</h3><p>${text}</p></article>`).join('')}</div></div></section>`;
}

function media(cfg: MarketingSettings): string {
  const items = cfg.media.filter((item) => item.visible && (item.type === 'youtube' ? youtubeEmbed(item.url) : safeMediaUrl(item.url))).sort((a, b) => a.order - b.order);
  return `<section data-marketing-section="media" class="mk-section mk-demo" id="demo"><div class="mk-wrap"><div class="mk-section-heading mk-reveal"><div><span class="mk-overline">VEJA COMO FUNCIONA</span><h2>${escapeHtml(cfg.sectionTitles.media ?? 'Conheça a plataforma por dentro.')}</h2></div><p>Escolha uma área e descubra como o BarberOS ajuda a manter seu negócio organizado.</p></div>
    <div class="mk-demo-selector" role="tablist" aria-label="Áreas do sistema">${demoTabs.map((tab, index) => `<button type="button" class="mk-demo-tab ${index === 0 ? 'selected' : ''}" id="mk-demo-tab-${tab.id}" role="tab" aria-selected="${index === 0}" aria-controls="mk-demo-panel-${tab.id}" tabindex="${index === 0 ? '0' : '-1'}" data-demo-tab="${tab.id}">${icon(tab.icon, 18)}<span>${tab.label}</span></button>`).join('')}</div>
    <div class="mk-demo-stage"><div class="mk-demo-browser"><div class="mk-demo-bar"><span class="mk-device-dots"><i></i><i></i><i></i></span><div class="mk-demo-url">BarberOS / Demonstração ilustrativa</div><span class="mk-demo-tag">PRÉVIA</span></div>
      ${demoTabs.map((tab, index) => `<div id="mk-demo-panel-${tab.id}" class="mk-demo-panel" data-demo-panel="${tab.id}" role="tabpanel" aria-labelledby="mk-demo-tab-${tab.id}" ${index === 0 ? '' : 'hidden'}><div class="mk-demo-copy"><span class="mk-overline">${demoPanels[tab.id]!.eyebrow}</span><h3>${demoPanels[tab.id]!.title}</h3><p>${demoPanels[tab.id]!.caption}</p></div><div class="mk-demo-content">${demoPanels[tab.id]!.content}</div></div>`).join('')}
      <div class="mk-demo-foot"><span>Experiência conceitual baseada nos módulos existentes</span><a href="#contato" data-intent="test">Conhecer na prática ${icon('arrow', 16)}</a></div></div></div>
    ${items.length ? `<div class="mk-gallery-heading"><h3>Fotos e vídeos do sistema</h3><p>Material disponibilizado pela equipe BarberOS</p></div><div class="mk-gallery">${items.map((item) => `<article class="mk-media"><div class="mk-media-frame">${item.type === 'image' ? `<img loading="lazy" decoding="async" src="${escapeHtml(item.url)}" alt="${escapeHtml(item.alt || item.title)}"/>` : item.type === 'youtube' ? `<iframe loading="lazy" src="${escapeHtml(youtubeEmbed(item.url))}" title="${escapeHtml(item.title)}" allow="fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>` : `<video controls preload="none" src="${escapeHtml(item.url)}" aria-label="${escapeHtml(item.title)}"></video>`}</div><h3>${escapeHtml(item.title)}</h3>${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}</article>`).join('')}</div>` : ''}
  </div></section>`;
}

function pricing(cfg: MarketingSettings): string {
  const plan = cfg.pricing;
  const first = marketingQuote(plan, 1, '1'), team = marketingQuote(plan, plan.included, '1');
  const planCard = (name: string, description: string, amount: number, staff: number, featured: boolean) => `<article class="mk-plan ${featured ? 'mk-plan-featured' : ''}">${featured ? '<span class="mk-plan-tag">PARA SUA EQUIPE</span>' : '<span class="mk-plan-tag mk-tag-outline">COMECE AQUI</span>'}<h3>${escapeHtml(name)}</h3><p>${escapeHtml(description)}</p><div class="mk-plan-money"><strong>${escapeHtml(centsBR(amount))}</strong><span>/mês</span></div><p class="mk-plan-limit">${staff === 1 ? '1 profissional com agenda' : `Até ${staff} profissionais com agenda`}</p><a href="#simulador" class="mk-btn ${featured ? 'mk-btn-primary' : 'mk-btn-outline'}">Calcular meu plano ${icon('arrow', 17)}</a></article>`;
  return `<section data-marketing-section="pricing" class="mk-section mk-pricing" id="simulador"><div class="mk-wrap"><div class="mk-section-heading mk-reveal"><div><span class="mk-overline">PREÇOS SEM SURPRESAS</span><h2>${escapeHtml(cfg.sectionTitles.pricing ?? 'Um plano do tamanho da sua equipe.')}</h2></div><p>Simule seus profissionais e o período de contratação. Os valores são calculados com a tabela comercial atual.</p></div>
    <div class="mk-plans">${planCard(plan.soloTitle, plan.soloDescription, first.monthlyCents, 1, false)}${planCard(plan.teamTitle, plan.teamDescription, team.monthlyCents, plan.included, true)}</div>
    <div class="mk-simulator"><div class="mk-simulator-controls"><span class="mk-overline">FAÇA SUA SIMULAÇÃO</span><h3>Quanto fica para a minha barbearia?</h3><label class="mk-range-label" for="mk-staff"><span>Profissionais com agenda</span><strong><output id="mk-staff-label" for="mk-staff">3 profissionais</output></strong></label><input type="range" id="mk-staff" min="1" max="${plan.maxStaff}" value="3" step="1"/><div class="mk-range-ticks"><span>1 profissional</span><span>${plan.maxStaff} profissionais</span></div><fieldset class="mk-periods"><legend>Escolha o período</legend><label><input type="radio" name="mk-period" value="1" checked/><span>Mensal</span></label><label><input type="radio" name="mk-period" value="3"/><span>Trimestral</span></label><label><input type="radio" name="mk-period" value="12"/><span>Anual</span></label></fieldset><p class="mk-simulator-hint">Seus valores são calculados automaticamente. A liberação de acesso permanece manual.</p></div>
    <div class="mk-quote"><span class="mk-overline">SEU PLANO PERSONALIZADO</span><strong id="mk-total">${escapeHtml(centsBR(team.totalCents))}</strong><p id="mk-term">Valor total para 1 mês</p><div id="mk-savings" class="mk-savings" hidden></div><dl><div><dt>Equivalente por mês</dt><dd id="mk-per-month">${escapeHtml(centsBR(team.equivalentMonthlyCents))}</dd></div><div><dt>Por profissional / mês</dt><dd id="mk-per-staff">${escapeHtml(centsBR(team.perStaffMonthlyCents))}</dd></div></dl><a id="mk-buy" href="#contato" class="mk-btn mk-btn-primary" data-intent="buy">Solicitar contratação ${icon('arrow', 18)}</a><a id="mk-stripe" class="mk-btn mk-btn-outline" hidden rel="noopener noreferrer">Pagar com Stripe</a><small>Valor informativo. Contratação e acesso acertados diretamente com a equipe.</small></div></div>
  </div></section>`;
}

function faq(cfg: MarketingSettings): string {
  const items = cfg.faq.filter((item) => item.visible);
  return `<section data-marketing-section="faq" class="mk-section mk-faq" id="faq"><div class="mk-wrap"><div class="mk-section-heading mk-reveal"><div><span class="mk-overline">PERGUNTAS FREQUENTES</span><h2>${escapeHtml(cfg.sectionTitles.faq ?? 'Tire suas dúvidas.')}</h2></div><p>Respostas claras sobre testes, planos, acesso e o funcionamento do sistema.</p></div>
    <div class="mk-faq-layout"><div class="mk-faq-aside"><h3>Ficou com alguma pergunta?</h3><p>Estamos disponíveis pelo WhatsApp para explicar como o sistema funciona.</p><a href="#contato" class="mk-text-link" data-intent="test">Conversar com a equipe ${icon('arrow', 17)}</a></div><div><label class="mk-faq-search" for="mk-faq-filter"><span>Pesquisar perguntas</span><input id="mk-faq-filter" type="search" autocomplete="off" placeholder="Ex.: como funciona o teste?"/></label><div class="mk-faq-list" id="mk-faq-list">${items.map((item) => `<details data-faq="${escapeHtml((item.question + ' ' + item.answer + ' ' + item.category).toLowerCase())}"><summary>${escapeHtml(item.question)}<span class="mk-faq-plus" aria-hidden="true">+</span></summary><p>${escapeHtml(item.answer)}</p></details>`).join('')}</div><p id="mk-faq-empty" hidden>Nenhuma pergunta encontrada. Entre em contato para tirar sua dúvida.</p></div></div>
  </div></section>`;
}

function contact(cfg: MarketingSettings): string {
  const direct = `https://wa.me/${cfg.contact.whatsapp.replace(/\D/g, '')}`;
  const directAllowed = /^https:\/\/wa\.me\/\d{12,13}$/.test(direct);
  return `<section data-marketing-section="contact" class="mk-section mk-contact" id="contato"><div class="mk-wrap mk-contact-layout"><div class="mk-contact-copy"><span class="mk-overline">A PRÓXIMA ETAPA É SUA</span><h2>${escapeHtml(cfg.sectionTitles.contact ?? 'Mais organização começa aqui.')}</h2><p>Conheça uma maneira mais simples de acompanhar agenda, vendas, despesas e equipe. Solicite o teste grátis de 3 dias ou fale com a gente sobre a contratação.</p><div class="mk-contact-benefits"><span>${icon('check', 18)} Solicitação via WhatsApp</span><span>${icon('check', 18)} Acesso liberado manualmente</span><span>${icon('check', 18)} Sem cobrança automática no teste</span></div></div>
    <div class="mk-contact-card"><div class="mk-contact-card-heading"><span class="mk-overline">FALE COM NOSSA EQUIPE</span><h3>Vamos organizar sua rotina?</h3><p>Escolha o assunto e abra a conversa no WhatsApp.</p></div><div class="mk-contact-tabs"><button id="mk-test-tab" type="button" data-intent="test" aria-pressed="true">Quero testar</button><button id="mk-buy-tab" type="button" data-intent="buy" aria-pressed="false">Quero contratar</button></div>
    ${cfg.contact.mode === 'form' ? `<form id="mk-lead-form"><label>Seu nome<input name="name" required maxlength="90" autocomplete="name" placeholder="Como podemos te chamar?"/></label><label>Nome da barbearia<input name="business" required maxlength="110" autocomplete="organization" placeholder="Nome da sua loja"/></label><label>Seu WhatsApp com DDD<input name="phone" type="tel" required inputmode="tel" autocomplete="tel" maxlength="22" placeholder="(64) 99999-9999"/></label><label class="mk-consent"><input type="checkbox" name="consent" required/><span>Autorizo o contato sobre esta solicitação, de acordo com a <a href="/legal/privacy" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>.</span></label><input class="mk-hidden" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"/><button class="mk-btn mk-btn-primary" type="submit" id="mk-contact-submit">Continuar no WhatsApp ${icon('arrow', 18)}</button></form>` : `<a class="mk-btn mk-btn-primary" id="mk-contact-direct" target="_blank" rel="noopener noreferrer" href="${directAllowed ? escapeHtml(direct) : '#contato'}">Conversar pelo WhatsApp ${icon('arrow', 18)}</a>`}
    <div class="mk-contact-status" id="mk-contact-status" role="status" aria-live="polite"></div><small>Ao abrir o WhatsApp, você ainda precisará enviar sua mensagem.</small></div></div></section>`;
}

function testimonials(cfg: MarketingSettings): string {
  const available = cfg.testimonials.filter((item) => item.visible && item.author.trim() && item.quote.trim());
  if (!available.length) return '';
  return `<section data-marketing-section="testimonials" class="mk-section mk-testimonials"><div class="mk-wrap"><div class="mk-section-heading"><div><span class="mk-overline">DEPOIMENTOS</span><h2>Experiências compartilhadas com a gente.</h2></div></div><div class="mk-testimonials-grid">${available.map((item) => `<blockquote><p>“${escapeHtml(item.quote)}”</p><footer><strong>${escapeHtml(item.author)}</strong><span>${escapeHtml(item.role)}</span></footer></blockquote>`).join('')}</div></div></section>`;
}

/** Server-ordered, publicly indexable content; order does not depend on hydration. */
export function marketingMarkup(cfg: MarketingSettings): string {
  const sections: Record<string, () => string> = {
    hero: () => hero(cfg),
    features: () => features(cfg),
    steps: () => steps(cfg),
    media: () => media(cfg),
    pricing: () => pricing(cfg),
    faq: () => faq(cfg),
    testimonials: () => testimonials(cfg),
    contact: () => contact(cfg),
  };
  const allKeys = Object.keys(sections);
  const order = [...new Set([...cfg.sectionOrder, ...allKeys])].filter((item) => allKeys.includes(item));
  const navLinks: [string, string, string][] = [
    ['#inicio', 'Início', 'hero'],
    ['#features', 'Funcionalidades', 'features'],
    ['#como-funciona', 'Como funciona', 'steps'],
    ['#demo', 'Demonstração', 'media'],
    ['#simulador', 'Planos', 'pricing'],
    ['#faq', 'Dúvidas', 'faq'],
  ];
  const topNav = navLinks.filter((item) => cfg.sections[item[2]]).map(([href, label]) => `<a href="${href}">${label}</a>`).join('');
  return `<a class="mk-skip" href="#conteudo">Ir para o conteúdo</a><header class="mk-header" id="topo"><div class="mk-wrap mk-header-inner"><a class="mk-logo" href="/" aria-label="${escapeHtml(cfg.brand.name)} — página inicial">${cfg.brand.logoUrl && safeMediaUrl(cfg.brand.logoUrl) ? `<img src="${escapeHtml(cfg.brand.logoUrl)}" alt=""/>` : '<span class="mk-logo-symbol">B<span>.</span></span>'}<span>${escapeHtml(cfg.brand.name)}</span></a>
    <nav class="mk-nav" id="mk-nav" aria-label="Navegação comercial">${topNav}</nav><div class="mk-header-actions"><button id="mk-theme" type="button" class="mk-theme" aria-label="Alterar tema">Tema</button><a class="mk-signin" href="/login">Entrar</a>${cfg.sections.contact ? '<a class="mk-btn mk-btn-small mk-btn-primary mk-header-cta" href="#contato" data-intent="test">Testar grátis</a>' : ''}<button class="mk-menu-toggle" id="mk-menu-toggle" type="button" aria-expanded="false" aria-controls="mk-nav" aria-label="Abrir menu"><span></span><span></span><span></span></button></div></div></header>
    <main id="conteudo">${order.map((key) => cfg.sections[key] ? sections[key]?.() ?? '' : '').join('')}</main><footer class="mk-footer"><div class="mk-wrap"><div class="mk-footer-primary"><div><a class="mk-logo" href="/"><span class="mk-logo-symbol">B<span>.</span></span><span>${escapeHtml(cfg.brand.name)}</span></a><p>Uma nova forma de acompanhar sua barbearia — do agendamento ao fechamento do caixa.</p></div><div><strong>Explore</strong>${navLinks.filter((item) => cfg.sections[item[2]]).map(([url, label]) => `<a href="${url}">${label}</a>`).join('')}</div><div><strong>Plataforma</strong><a href="/login">Entrar</a>${cfg.sections.contact ? '<a href="#contato">Solicitar teste</a>' : ''}<a href="/legal/terms">Termos de uso</a><a href="/legal/privacy">Privacidade</a><a href="/legal/cookies">Cookies</a></div></div><div class="mk-footer-bottom"><span>© ${new Date().getFullYear()} ${escapeHtml(cfg.brand.name)}. Software de gestão para barbearias.</span><span>Organização para cada etapa do seu negócio.</span></div></div></footer>`;
}
