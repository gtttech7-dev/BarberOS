import { randomUUID } from 'node:crypto';
import { marketingMarkup } from './marketing-view.ts';
import {
  marketingQuote,
  validMarketingConfig,
  whatsappUrl,
  messageFor,
  safeMediaUrl,
  type MarketingSettings,
  type MarketingPeriod,
} from '../../shared/marketing.ts';
import { HttpError } from '../http/errors.ts';
import { adminClient } from './commands.ts';
import type { Settings } from '../integrations/supabase.ts';

type Row = {
  draft: MarketingSettings;
  published: MarketingSettings | null;
  version: number;
  updated_at?: string;
  published_at?: string;
};
const escapeMap: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, (ch) => escapeMap[ch] ?? ch);
const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};
function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: jsonHeaders });
}
const error = (message: string) => new HttpError(422, 'MARKETING_INVALID', message);
function validateConfig(input: unknown): MarketingSettings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw error('Configuração inválida.');
  const data = input as MarketingSettings;
  try {
    const check = validMarketingConfig(data);
    if (check) throw error(check);
    if (
      JSON.stringify(data).length > 95000 ||
      data.features.length > 28 ||
      data.faq.length > 90 ||
      data.media.length > 60 ||
      data.testimonials.length > 20
    )
      throw error('A configuração excede os limites.');
    for (const items of [data.faq, data.features, data.media, data.testimonials])
      for (const item of items) {
        if (Object.values(item).some((v) => typeof v === 'string' && v.length > 2500))
          throw error('Texto de mídia ou conteúdo muito longo.');
      }
    if (
      data.brand.name.length > 80 ||
      data.hero.title.length > 180 ||
      data.hero.description.length > 600 ||
      data.seo.title.length > 130 ||
      data.seo.description.length > 400
    )
      throw error('Texto maior que o limite.');
    if (
      Object.entries(data.sections).some(
        ([key, v]) =>
          !['hero', 'features', 'steps', 'media', 'pricing', 'faq', 'contact', 'testimonials'].includes(
            key,
          ) || typeof v !== 'boolean',
      )
    )
      throw error('Seções inválidas.');
    if (
      !Array.isArray(data.sectionOrder) ||
      new Set(data.sectionOrder).size !== data.sectionOrder.length ||
      data.sectionOrder.some(
        (k) =>
          !['hero', 'features', 'steps', 'media', 'pricing', 'faq', 'contact', 'testimonials'].includes(
            k,
          ),
      )
    )
      throw error('Ordem de seções inválida.');
    if (data.contact.testDays !== 3) throw error('O teste configurado nesta versão é de 3 dias.');
    if (!/^(direct|form)$/.test(data.contact.mode)) throw error('Modo de contato inválido.');
    if (
      data.pricing.soloCents < 100 ||
      data.pricing.teamCents < 100 ||
      data.pricing.maxStaff < 3 ||
      data.pricing.maxStaff > 30
    )
      throw error('Confira preços e limites.');
    for (const n of [
      data.pricing.soloCents,
      data.pricing.teamCents,
      ...data.pricing.bands.map((b) => b.incrementCents),
    ])
      if (!Number.isInteger(n) || n < 0 || n > 10000000) throw error('Valor monetário inválido.');
    for (const m of data.media)
      if (!['image', 'video', 'youtube'].includes(m.type) || !m.id || m.id.length > 70)
        throw error('Mídia inválida.');
    for (const q of data.faq)
      if (!q.question.trim() || !q.answer.trim()) throw error('Pergunta ou resposta vazia.');
    for (const link of data.stripe.links) {
      if (
        !Number.isInteger(link.staff) ||
        link.staff < 1 ||
        link.staff > 30 ||
        !['1', '3', '12'].includes(link.period) ||
        !Number.isInteger(link.totalCents) ||
        link.totalCents < 0
      )
        throw error('Oferta Stripe inválida.');
    }
    if (data.stripe.enabled)
      for (const link of data.stripe.links) {
        if (link.totalCents !== marketingQuote(data.pricing, link.staff, link.period).totalCents)
          throw error('Existe um link Stripe com preço desatualizado.');
      }
    return data;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw error('Confira todos os dados do site comercial.');
  }
}
async function service(cfg: Settings, transport: typeof fetch) {
  const db = adminClient(cfg, transport);
  return { db, token: cfg.adminKey?.startsWith('sb_secret_') ? undefined : cfg.adminKey };
}
async function getSite(cfg: Settings, transport: typeof fetch): Promise<Row> {
  const { db, token } = await service(cfg, transport);
  const rows = await db.select<Row>(
    'marketing_site',
    { select: 'draft,published,version,updated_at,published_at', id: 'eq.main' },
    token ?? '',
  );
  if (rows.length !== 1)
    throw new HttpError(503, 'MARKETING_SETUP', 'Execute a migration do Site Comercial.');
  return rows[0]!;
}
async function updateSite(cfg: Settings, transport: typeof fetch, payload: Record<string, unknown>) {
  const { db, token } = await service(cfg, transport);
  return db.call('/rest/v1/marketing_site?id=eq.main', { method: 'PATCH', token, body: payload });
}
function published(row: Row) {
  return row.published ?? null;
}
const e = (x: unknown) => esc(x);
export function renderMarketingPage(cfg: MarketingSettings, origin: string) {
  const canonical =
    (cfg.seo.canonicalOrigin && /^https:\/\/[a-z0-9.-]+$/i.test(cfg.seo.canonicalOrigin)
      ? cfg.seo.canonicalOrigin
      : origin) + '/';
  const title = e(cfg.seo.title),
    description = e(cfg.seo.description),
    og =
      cfg.seo.imageUrl && safeMediaUrl(cfg.seo.imageUrl)
        ? `<meta property="og:image" content="${e(cfg.seo.imageUrl)}"/>`
        : '';
  const data = JSON.stringify({
    pricing: cfg.pricing,
    stripe: cfg.stripe,
    contact: cfg.contact,
    brand: cfg.brand,
    sectionOrder: cfg.sectionOrder,
    quotes: Object.fromEntries(
      Array.from({ length: cfg.pricing.maxStaff }, (_, i) => [
        i + 1,
        Object.fromEntries(
          (['1', '3', '12'] as MarketingPeriod[]).map((period) => [
            period,
            marketingQuote(cfg.pricing, i + 1, period),
          ]),
        ),
      ]),
    ),
  })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  const structured = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: cfg.brand.name,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: canonical,
    description: cfg.seo.description,
  }).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="description" content="${description}"/><meta name="robots" content="index,follow"/><meta name="theme-color" content="#151515"/><title>${title}</title><link rel="canonical" href="${e(canonical)}"/><meta property="og:type" content="website"/><meta property="og:title" content="${title}"/><meta property="og:description" content="${description}"/><meta property="og:url" content="${e(canonical)}"/>${og}<meta name="twitter:card" content="summary_large_image"/><link rel="preload" href="/marketing-inter.woff2" as="font" type="font/woff2" crossorigin/><link rel="stylesheet" href="/marketing.css"/>${cfg.brand.faviconUrl && safeMediaUrl(cfg.brand.faviconUrl) ? `<link rel="icon" href="${e(cfg.brand.faviconUrl)}"/>` : ''}<script type="application/ld+json">${structured}</script></head><body data-theme="system">${marketingMarkup(cfg)}<script id="marketing-settings" type="application/json">${data}</script><script defer src="/marketing-client.js"></script></body></html>`;
}
export async function marketingPublic(
  request: Request,
  cfg: Settings,
  transport: typeof fetch,
  view: 'page' | 'public' | 'sitemap' | 'robots',
) {
  const row = await getSite(cfg, transport),
    v = published(row);
  if (!v) throw new HttpError(503, 'MARKETING_UNPUBLISHED', 'Site comercial ainda não publicado.');
  if (view === 'public') return reply({ settings: v, version: row.version });
  if (view === 'robots')
    return new Response(
      'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /app\nDisallow: /login\nDisallow: /api/\nSitemap: ' +
        (v.seo.canonicalOrigin || cfg.origin) +
        '/sitemap.xml\n',
      { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  if (view === 'sitemap')
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc((v.seo.canonicalOrigin || cfg.origin) + '/')}</loc></url></urlset>`,
      {
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      },
    );
  return new Response(renderMarketingPage(v, cfg.origin), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
export async function marketingAdmin(
  request: Request,
  cfg: Settings,
  transport: typeof fetch,
  actor: string,
  action: string,
  data: Record<string, unknown>,
) {
  const row = await getSite(cfg, transport);
  if (action === 'get') return reply({ ...row });
  if (action === 'preview')
    return reply({ html: renderMarketingPage(validateConfig(data.settings), cfg.origin) });
  if (action === 'save') {
    const draft = validateConfig(data.settings);
    await updateSite(cfg, transport, { draft, updated_by: actor, updated_at: new Date().toISOString() });
    return reply({ ok: true });
  }
  if (action === 'publish') {
    const draft = validateConfig(row.draft);
    const now = new Date().toISOString();
    await updateSite(cfg, transport, {
      published: draft,
      version: row.version + 1,
      published_at: now,
      updated_by: actor,
    });
    const { db, token } = await service(cfg, transport);
    await db.call('/rest/v1/marketing_revisions', {
      method: 'POST',
      token,
      body: { version: row.version + 1, snapshot: draft, published_at: now, actor_id: actor },
    });
    return reply({ ok: true, version: row.version + 1 });
  }
  if (action === 'revisions') {
    const { db, token } = await service(cfg, transport);
    return reply({
      revisions: await db.select(
        'marketing_revisions',
        { select: 'version,published_at', order: 'version.desc', limit: '25' },
        token ?? '',
      ),
    });
  }
  if (action === 'restore') {
    const version = Number(data.version);
    if (!Number.isInteger(version) || version < 1) throw error('Versão inválida.');
    const { db, token } = await service(cfg, transport);
    const revisions = await db.select<{ version: number; snapshot: MarketingSettings }>(
      'marketing_revisions',
      { select: 'version,snapshot', version: 'eq.' + version, limit: '1' },
      token ?? '',
    );
    if (!revisions.length) throw new HttpError(404, 'NOT_FOUND', 'Versão não encontrada.');
    await updateSite(cfg, transport, {
      draft: validateConfig(revisions[0]!.snapshot),
      updated_by: actor,
      updated_at: new Date().toISOString(),
    });
    return reply({ ok: true });
  }
  if (action === 'leads') {
    const { db, token } = await service(cfg, transport);
    const leads = await db.select(
      'marketing_leads',
      {
        select: 'id,created_at,name,business,phone,staff,period,intent,total_cents,status,note,source',
        order: 'created_at.desc',
        limit: '150',
      },
      token ?? '',
    );
    return reply({ leads });
  }
  if (action === 'lead_update') {
    const id = String(data.id ?? ''),
      status = String(data.status ?? '');
    if (
      !/^[0-9a-f-]{36}$/i.test(id) ||
      !['new', 'contacted', 'trial', 'customer', 'lost', 'archived'].includes(status)
    )
      throw error('Atualização inválida.');
    const { db, token } = await service(cfg, transport);
    await db.call('/rest/v1/marketing_leads?id=eq.' + id, {
      method: 'PATCH',
      token,
      body: { status, note: String(data.note ?? '').slice(0, 1500) },
    });
    return reply({ ok: true });
  }
  if (action === 'lead_delete') {
    const id = String(data.id ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw error('Identificador inválido.');
    const { db, token } = await service(cfg, transport);
    await db.call('/rest/v1/marketing_leads?id=eq.' + id, { method: 'DELETE', token });
    return reply({ ok: true });
  }
  if (action === 'upload_sign') {
    const mime = String(data.mime ?? ''),
      size = typeof data.size === 'number' ? data.size : NaN,
      type = mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : '';
    const allow =
      type === 'image' ? ['image/png', 'image/jpeg', 'image/webp'] : ['video/mp4', 'video/webm'];
    if (
      !type ||
      !allow.includes(mime) ||
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > (type === 'image' ? 4 : 25) * 1024 * 1024
    )
      throw error('Arquivo inválido. Imagens até 4 MiB, vídeos até 25 MiB.');
    const ext =
        mime === 'image/png'
          ? 'png'
          : mime === 'image/webp'
            ? 'webp'
            : mime === 'image/jpeg'
              ? 'jpg'
              : mime === 'video/mp4'
                ? 'mp4'
                : 'webm',
      key = 'site/' + randomUUID() + '.' + ext,
      apiKey = cfg.adminKey!;
    const response = await transport(
      cfg.url + '/storage/v1/object/upload/sign/barberos-marketing/' + key,
      {
        method: 'POST',
        headers: {
          apikey: apiKey,
          ...(apiKey.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + apiKey }),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ upsert: false }),
        signal: AbortSignal.timeout(15000),
      },
    ).catch(() => {
      throw new HttpError(503, 'UPLOAD_UNAVAILABLE', 'Falha de conexão ao solicitar autorização ao Storage. Tente novamente.');
    });
    if (!response.ok)
      throw new HttpError(503, 'UPLOAD_UNAVAILABLE', [401,403].includes(response.status)
        ? 'O Storage recusou a autorização. Confira as permissões do editor.'
        : 'Não foi possível autorizar o upload.');
    const obj = (await response.json().catch(()=>null)) as { url?: string; token?: string } | null;
    if (typeof obj?.url !== 'string' || !obj.url)
      throw new HttpError(503, 'UPLOAD_UNAVAILABLE', 'O Storage não retornou o endereço de upload.');
    const expectedPath = '/storage/v1/object/upload/sign/barberos-marketing/' + key;
    const raw = obj.url.startsWith('/object/') ? '/storage/v1' + obj.url : obj.url;
    let signed: URL;
    try {
      signed = new URL(raw, cfg.url + '/storage/v1/');
      if (
        signed.origin !== new URL(cfg.url).origin ||
        signed.pathname !== expectedPath ||
        signed.username ||
        signed.password ||
        !signed.searchParams.get('token')
      )
        throw Error();
    } catch {
      throw new HttpError(503, 'UPLOAD_UNAVAILABLE', 'O Storage devolveu uma autorização inválida.');
    }
    return reply({
      signedUrl: signed.href,
      url: cfg.url + '/storage/v1/object/public/barberos-marketing/' + key,
    });
  }
  throw error('Ação desconhecida.');
}
export async function marketingLead(
  request: Request,
  cfg: Settings,
  transport: typeof fetch,
  data: Record<string, unknown>,
) {
  const row = await getSite(cfg, transport),
    v = published(row);
  if (!v) throw new HttpError(503, 'MARKETING_SETUP', 'Site indisponível.');
  const name = String(data.name ?? '').trim(),
    business = String(data.business ?? '').trim(),
    phone = String(data.phone ?? '').replace(/\D/g, ''),
    staff = Number(data.staff),
    period = String(data.period ?? '1') as MarketingPeriod,
    intent = String(data.intent ?? 'test');
  if (
    data.website ||
    data.consent !== true ||
    name.length < 2 ||
    name.length > 90 ||
    business.length < 2 ||
    business.length > 110 ||
    !/^\d{10,13}$/.test(phone) ||
    !Number.isInteger(staff) ||
    staff < 1 ||
    staff > v.pricing.maxStaff ||
    !['1', '3', '12'].includes(period) ||
    !['buy', 'test'].includes(intent)
  )
    throw error('Revise os dados e confirme a autorização de contato.');
  const quote = marketingQuote(v.pricing, staff, period),
    message = messageFor(
      intent === 'test' ? v.contact.testMessage : v.contact.buyMessage,
      staff,
      period,
      quote.totalCents,
    ),
    url = whatsappUrl(v.contact.whatsapp, message);
  if (!url) throw new HttpError(503, 'MARKETING_CONTACT', 'Contato comercial indisponível.');
  // Dedupe in a bounded time window without relying on browser identity.
  const { db, token } = await service(cfg, transport);
  const recent = await db.select<{ id: string }>(
    'marketing_leads',
    {
      select: 'id',
      phone: 'eq.' + phone,
      created_at: 'gte.' + new Date(Date.now() - 15 * 60_000).toISOString(),
      limit: '1',
    },
    token ?? '',
  );
  if (recent.length)
    throw new HttpError(
      429,
      'LEAD_DUPLICATE',
      'Já recebemos uma solicitação recente desse número. Você pode continuar pelo WhatsApp.',
    );
  await db.call('/rest/v1/marketing_leads', {
    method: 'POST',
    token,
    body: {
      name,
      business,
      phone,
      staff,
      period,
      intent,
      total_cents: quote.totalCents,
      status: 'new',
      source: 'landing',
    },
  });
  return reply({ url, recorded: true });
}
