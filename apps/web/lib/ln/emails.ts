// LN 2027, Fase 3 (LN-3.07, LN-3.10): modelos de e-mail da LN. Funções puras: devolvem assunto, pré-cabeçalho, HTML, versão texto e
// cabeçalhos. NADA é enviado aqui (o envio segue desligado; LN-3.09 depende do serviço que a The Loyal usar).
// Regras: tabela de 600 px com estilos inline (Gmail, Outlook, Apple Mail), contraste de ao menos 7:1 nos dois modos (cores das
// variáveis do estilo LN), color-scheme claro e escuro, versão texto sempre, descadastro em um clique em todo e-mail que não é
// transacional (link no rodapé + List-Unsubscribe e List-Unsubscribe-Post). Todo texto vindo da base é escapado; não há HTML livre.

export const CORES = {
  claro: { fundo: '#f4f6f5', cartao: '#ffffff', tinta: '#101c1c', tinta2: '#364544', acao: '#153c3c', acaoTexto: '#ffffff', linha: '#d7dedc', selo: '#e6eeec' },
  escuro: { fundo: '#0d1211', cartao: '#161c1b', tinta: '#eef3f2', tinta2: '#c4cecc', acao: '#7fd1c7', acaoTexto: '#0d1211', linha: '#2a3432', selo: '#1f2826' },
} as const;

export interface ItemEmail { titulo: string; detalhe?: string | null; href?: string | null }
export type BlocoEmail =
  | { tipo: 'campanhas_ativas'; itens: ItemEmail[] }
  | { tipo: 'mudancas_programas'; itens: ItemEmail[] }
  | { tipo: 'noticias'; itens: ItemEmail[] }
  | { tipo: 'agenda'; itens: ItemEmail[] }
  | { tipo: 'guia'; itens: ItemEmail[] }
  | { tipo: 'dado_semana'; texto: string; fonte: { nome: string; url: string } }
  | { tipo: 'webinar'; titulo: string; detalhe?: string | null; href: string }
  | { tipo: 'patrocinio'; anunciante: string; texto: string; href: string }
  | { tipo: 'texto_livre'; titulo?: string | null; texto: string };

export const TITULO_BLOCO: Record<BlocoEmail['tipo'], string> = {
  campanhas_ativas: 'Campanhas ativas', mudancas_programas: 'O que mudou nos programas', noticias: 'Notícias', agenda: 'Agenda',
  guia: 'Guia', dado_semana: 'Dado da semana', webinar: 'Webinar', patrocinio: 'Espaço patrocinado', texto_livre: 'Texto',
};

export interface EmailPronto {
  assunto: string;
  preCabecalho: string;
  html: string;
  texto: string;
  cabecalhos: Record<string, string>;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** Só https (ou caminho do próprio site, completado com a base). Qualquer outra coisa some. */
function url(href: string | null | undefined, base: string): string | null {
  if (!href) return null;
  if (href.startsWith('/') && !href.startsWith('//')) return base.replace(/\/$/, '') + href;
  return /^https:\/\/[^\s"'<>]+$/.test(href) && !/^https:\/\/[^/]*@/.test(href) ? href : null;
}

interface Moldura {
  base: string;
  titulo: string;
  preCabecalho: string;
  corpoHtml: string;
  corpoTexto: string;
  /** URL de descadastro em um clique (null em e-mail transacional). */
  descadastro: string | null;
  motivo: string;
}

function moldura(m: Moldura): { html: string; texto: string } {
  const c = CORES.claro, e = CORES.escuro;
  const rodapeDesc = m.descadastro
    ? `<a href="${esc(m.descadastro)}" style="color:${c.tinta};text-decoration:underline">Cancelar inscrição em um clique</a> · <a href="${esc(m.base)}/conta" style="color:${c.tinta};text-decoration:underline">Gerenciar na sua conta</a>`
    : `<a href="${esc(m.base)}/conta" style="color:${c.tinta};text-decoration:underline">Sua conta na LN</a>`;
  const html = `<!DOCTYPE html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(m.titulo)}</title>
<style>
  body { margin:0; padding:0; }
  a { color:${c.acao}; }
  @media (max-width: 620px) { .ln-col { width:100% !important; } .ln-pad { padding:20px !important; } }
  @media (prefers-color-scheme: dark) {
    body, .ln-fundo { background:${e.fundo} !important; }
    .ln-cartao { background:${e.cartao} !important; border-color:${e.linha} !important; }
    .ln-tinta, .ln-tinta a { color:${e.tinta} !important; }
    .ln-tinta2 { color:${e.tinta2} !important; }
    .ln-link { color:${e.acao} !important; }
    .ln-btn { background:${e.acao} !important; color:${e.acaoTexto} !important; }
    .ln-selo { background:${e.selo} !important; color:${e.tinta} !important; }
    .ln-linha { border-color:${e.linha} !important; }
  }
  [data-ogsc] .ln-tinta { color:${e.tinta} !important; }
</style>
</head>
<body class="ln-fundo" style="margin:0;padding:0;background:${c.fundo}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(m.preCabecalho)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="ln-fundo" style="background:${c.fundo}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="ln-col ln-cartao" style="width:600px;max-width:600px;background:${c.cartao};border:1px solid ${c.linha};border-radius:16px">
<tr><td class="ln-pad ln-tinta" style="padding:28px 32px 8px;font-family:Arial,Helvetica,sans-serif;color:${c.tinta}">
<p style="margin:0 0 4px;font-size:13px;font-weight:bold;letter-spacing:.04em;text-transform:uppercase">Loyalty News</p>
<h1 style="margin:0;font-size:24px;line-height:1.3;font-weight:bold">${esc(m.titulo)}</h1>
</td></tr>
<tr><td class="ln-pad ln-tinta" style="padding:8px 32px 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:${c.tinta}">
${m.corpoHtml}
</td></tr>
<tr><td class="ln-pad ln-tinta2 ln-linha" style="padding:20px 32px 28px;border-top:1px solid ${c.linha};font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:${c.tinta2}">
<p style="margin:0 0 8px">${esc(m.motivo)}</p>
<p class="ln-tinta" style="margin:0">${rodapeDesc}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const texto = [`LOYALTY NEWS`, m.titulo, '', m.corpoTexto.trim(), '', '--', m.motivo,
    m.descadastro ? `Cancelar inscrição em um clique: ${m.descadastro}` : '', `Sua conta: ${m.base}/conta`].filter((l) => l !== undefined).join('\n').replace(/\n{3,}/g, '\n\n');
  return { html, texto };
}

function botao(rotulo: string, href: string): string {
  const c = CORES.claro;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0"><tr><td class="ln-btn" style="background:${c.acao};border-radius:999px">
<a href="${esc(href)}" class="ln-btn" style="display:inline-block;padding:14px 26px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:${c.acaoTexto};text-decoration:none;border-radius:999px">${esc(rotulo)}</a>
</td></tr></table>`;
}
const p = (t: string) => `<p style="margin:0 0 14px">${esc(t)}</p>`;

function blocoHtml(b: BlocoEmail, base: string): string {
  const c = CORES.claro;
  const h2 = (t: string, selo?: string) => `<h2 style="margin:28px 0 10px;font-size:18px;line-height:1.3">${esc(t)}${selo ? ` <span class="ln-selo" style="display:inline-block;padding:2px 8px;border-radius:999px;background:${c.selo};color:${c.tinta};font-size:12px;font-weight:bold;vertical-align:middle">${esc(selo)}</span>` : ''}</h2>`;
  const lista = (itens: ItemEmail[]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${itens.map((i) => {
    const u = url(i.href, base);
    const tit = u ? `<a href="${esc(u)}" class="ln-link" style="color:${c.acao};font-weight:bold;text-decoration:underline">${esc(i.titulo)}</a>` : `<strong>${esc(i.titulo)}</strong>`;
    return `<tr><td class="ln-linha" style="padding:10px 0;border-bottom:1px solid ${c.linha}">${tit}${i.detalhe ? `<br><span class="ln-tinta2" style="color:${c.tinta2};font-size:14px">${esc(i.detalhe)}</span>` : ''}</td></tr>`;
  }).join('')}</table>`;
  switch (b.tipo) {
    case 'campanhas_ativas': case 'mudancas_programas': case 'noticias': case 'agenda': case 'guia':
      return b.itens.length ? h2(TITULO_BLOCO[b.tipo]) + lista(b.itens) : '';
    case 'dado_semana': {
      const f = url(b.fonte.url, base);
      return h2('Dado da semana') + p(b.texto) + `<p class="ln-tinta2" style="margin:0;font-size:14px;color:${c.tinta2}">Fonte: ${f ? `<a href="${esc(f)}" class="ln-link" style="color:${c.acao}">${esc(b.fonte.nome)}</a>` : esc(b.fonte.nome)}</p>`;
    }
    case 'webinar': {
      const u = url(b.href, base);
      return h2('Webinar') + `<p style="margin:0 0 8px"><strong>${esc(b.titulo)}</strong></p>${b.detalhe ? p(b.detalhe) : ''}${u ? botao('Ver o webinar', u) : ''}`;
    }
    case 'patrocinio': {
      const u = url(b.href, base);
      return h2(`Oferecido por ${b.anunciante}`, 'Patrocinado') + p(b.texto) + (u ? `<p style="margin:0"><a href="${esc(u)}" class="ln-link" style="color:${c.acao};font-weight:bold">Saiba mais</a></p>` : '');
    }
    case 'texto_livre':
      return (b.titulo ? h2(b.titulo) : '') + b.texto.split(/\n{2,}/).map((t) => p(t.trim())).join('');
  }
}

function blocoTexto(b: BlocoEmail, base: string): string {
  const it = (i: ItemEmail) => `- ${i.titulo}${i.detalhe ? ` (${i.detalhe})` : ''}${url(i.href, base) ? `\n  ${url(i.href, base)}` : ''}`;
  switch (b.tipo) {
    case 'campanhas_ativas': case 'mudancas_programas': case 'noticias': case 'agenda': case 'guia':
      return b.itens.length ? `${TITULO_BLOCO[b.tipo].toUpperCase()}\n${b.itens.map(it).join('\n')}` : '';
    case 'dado_semana': return `DADO DA SEMANA\n${b.texto}\nFonte: ${b.fonte.nome} ${url(b.fonte.url, base) ?? ''}`;
    case 'webinar': return `WEBINAR\n${b.titulo}${b.detalhe ? `\n${b.detalhe}` : ''}\n${url(b.href, base) ?? ''}`;
    case 'patrocinio': return `PATROCINADO · Oferecido por ${b.anunciante}\n${b.texto}\n${url(b.href, base) ?? ''}`;
    case 'texto_livre': return `${b.titulo ? `${b.titulo.toUpperCase()}\n` : ''}${b.texto}`;
  }
}

function cabecalhosLista(descadastro: string | null): Record<string, string> {
  return descadastro ? { 'List-Unsubscribe': `<${descadastro}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {};
}

// ---------------------------------------------------------------- modelos

export function emailLinkMagico(o: { base: string; link: string }): EmailPronto {
  const corpoHtml = p('Use o botão abaixo para entrar na sua conta da Loyalty News. O link vale por 15 minutos e só funciona uma vez.')
    + botao('Entrar na LN', o.link) + `<p class="ln-tinta2" style="margin:0;font-size:14px;color:${CORES.claro.tinta2}">Se você não pediu este e-mail, ignore. Ninguém entra na sua conta sem este link.</p>`;
  const corpoTexto = `Use o link abaixo para entrar na sua conta da Loyalty News. Ele vale por 15 minutos e só funciona uma vez.\n\n${o.link}\n\nSe você não pediu este e-mail, ignore.`;
  const { html, texto } = moldura({ base: o.base, titulo: 'Seu link para entrar', preCabecalho: 'Vale por 15 minutos e só funciona uma vez.', corpoHtml, corpoTexto, descadastro: null, motivo: 'Você recebeu este e-mail porque alguém pediu para entrar na LN com este endereço.' });
  return { assunto: 'Seu link para entrar na Loyalty News', preCabecalho: 'Vale por 15 minutos e só funciona uma vez.', html, texto, cabecalhos: {} };
}

export function emailBoasVindas(o: { base: string; nome?: string | null; programas: string[]; newsletters: string[] }): EmailPronto {
  const ola = o.nome ? `Olá, ${o.nome}.` : 'Olá.';
  const segue = o.programas.length ? `Você segue ${o.programas.join(', ')}.` : 'Você ainda não segue nenhum programa.';
  const news = o.newsletters.length ? `Você assina: ${o.newsletters.join(' e ')}.` : 'Você não assinou nenhuma newsletter.';
  const corpoHtml = p(ola) + p('Sua conta na Loyalty News está pronta.') + p(segue) + p(news) + botao('Ver minha conta', `${o.base}/conta`);
  const { html, texto } = moldura({ base: o.base, titulo: 'Boas-vindas à LN', preCabecalho: 'Sua conta está pronta.', corpoHtml, corpoTexto: `${ola}\nSua conta na Loyalty News está pronta.\n${segue}\n${news}\n\nMinha conta: ${o.base}/conta`, descadastro: null, motivo: 'Você recebeu este e-mail porque criou uma conta na LN.' });
  return { assunto: 'Sua conta na Loyalty News está pronta', preCabecalho: 'Sua conta está pronta.', html, texto, cabecalhos: {} };
}

export function emailConfirmacao(o: { base: string; newsletter: string; proxima: string; descadastro: string }): EmailPronto {
  const corpoHtml = p(`Inscrição confirmada na ${o.newsletter}.`) + p(`A próxima edição chega ${o.proxima}.`);
  const { html, texto } = moldura({ base: o.base, titulo: 'Inscrição confirmada', preCabecalho: `A próxima edição chega ${o.proxima}.`, corpoHtml, corpoTexto: `Inscrição confirmada na ${o.newsletter}.\nA próxima edição chega ${o.proxima}.`, descadastro: o.descadastro, motivo: `Você recebeu este e-mail porque assinou a ${o.newsletter}.` });
  return { assunto: `Inscrição confirmada: ${o.newsletter}`, preCabecalho: `A próxima edição chega ${o.proxima}.`, html, texto, cabecalhos: cabecalhosLista(o.descadastro) };
}

export function emailAlerta(o: { base: string; campanhas: ItemEmail[]; descadastro: string }): EmailPronto {
  const n = o.campanhas.length;
  const titulo = n === 1 ? 'Campanha nova nos seus programas' : `${n} campanhas novas nos seus programas`;
  const bloco: BlocoEmail = { tipo: 'campanhas_ativas', itens: o.campanhas };
  const corpoHtml = p('Encontramos campanhas dos programas e tipos que você escolheu.') + blocoHtml(bloco, o.base).replace(/^<h2[^>]*>.*?<\/h2>/, '') + botao('Ver o calendário', `${o.base}/campanhas`);
  const { html, texto } = moldura({ base: o.base, titulo, preCabecalho: o.campanhas.map((c) => c.titulo).join(' · ').slice(0, 140), corpoHtml,
    corpoTexto: `Encontramos campanhas dos programas e tipos que você escolheu.\n\n${o.campanhas.map((i) => `- ${i.titulo}${i.detalhe ? ` (${i.detalhe})` : ''}${url(i.href, o.base) ? `\n  ${url(i.href, o.base)}` : ''}`).join('\n')}\n\nCalendário: ${o.base}/campanhas`,
    descadastro: o.descadastro, motivo: 'Você recebeu este e-mail porque criou alertas de campanha na LN. Mude ou pause os alertas na sua conta.' });
  return { assunto: titulo, preCabecalho: o.campanhas[0]?.titulo ?? '', html, texto, cabecalhos: cabecalhosLista(o.descadastro) };
}

export function emailEdicao(o: { base: string; newsletter: 'the_loyal' | 'the_loyal_pro'; assunto: string; preCabecalho: string; blocos: BlocoEmail[]; descadastro: string; data: string }): EmailPronto {
  const nome = o.newsletter === 'the_loyal' ? 'The Loyal' : 'The Loyal Pro';
  const corpoHtml = `<p class="ln-tinta2" style="margin:0 0 6px;font-size:14px;color:${CORES.claro.tinta2}">${esc(nome)} · ${esc(o.data)}</p>` + o.blocos.map((b) => blocoHtml(b, o.base)).join('\n');
  const corpoTexto = `${nome} · ${o.data}\n\n${o.blocos.map((b) => blocoTexto(b, o.base)).filter(Boolean).join('\n\n')}`;
  const motivo = o.newsletter === 'the_loyal' ? 'Você recebeu a The Loyal porque assinou a newsletter diária da LN.' : 'Você recebeu a The Loyal Pro porque assinou a newsletter semanal para profissionais da LN.';
  const { html, texto } = moldura({ base: o.base, titulo: o.assunto, preCabecalho: o.preCabecalho, corpoHtml, corpoTexto, descadastro: o.descadastro, motivo });
  return { assunto: o.assunto, preCabecalho: o.preCabecalho, html, texto, cabecalhos: cabecalhosLista(o.descadastro) };
}

/** Contraste WCAG entre duas cores #rrggbb. */
export function contraste(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
