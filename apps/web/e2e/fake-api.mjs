// MOCK de teste: servidor mínimo que imita as rotas públicas do Backend (GET /api/publico/materias[/slug], /agenda[/id], /site),
// com o mesmo formato de apps/web/app/api/_lib/articles.ts. Só serve ao e2e do portal em PORTAL_MODE=api.
// Nenhum conteúdo aqui é real.
import http from 'node:http';
import { intelligence } from './fake-api-intelligence.mjs';

const port = Number(process.env.FAKE_API_PORT ?? 3104);
// FAKE_API_STATUS=503 simula a API pública sem banco (NOT_CONFIGURED) ou com erro: toda rota /api/publico responde esse status.
const forcedStatus = Number(process.env.FAKE_API_STATUS ?? 0);

const corpoCorrigido =
  'Parágrafo de teste da matéria corrigida (MOCK).\n\n## Subtítulo de teste\n\nSegundo parágrafo de teste (MOCK).\n\nAvisos:\n- Corrigimos o valor citado (MOCK).\n  Segunda linha do aviso.\n\nFontes:\n- https://fonte.example/mock\n- Agência Câmara (Câmara dos Deputados), reportagem de Pessoa Fictícia: https://www.camara.leg.br/noticias/mock (acessado em 2026-11-19)';

const base = {
  subtitulo: null,
  assinatura: 'Redação Loyalty News',
  patrocinado: false,
  rotuloPublieditorial: null,
  fontes: [{ nome: 'Fonte de teste (MOCK)', url: 'https://www.fonte.example/mock', capturadoEm: '2026-11-19T10:00:00-03:00' }],
  erratas: [],
};

const articles = [
  {
    ...base,
    slug: 'api-titulo-120',
    // Manchete de exatamente 120 caracteres: prova de render do card de OG no limite do aceite.
    titulo: 'O varejo brasileiro amplia cashback e pontos com novas regras de resgate e testa modelos híbridos de fidelidade em 2026.',
    resumo: 'Resumo de teste com título longo (MOCK).',
    tipoConteudo: 'noticia',
    tempoLeituraMin: 2,
    editoria: 'programas',
    corpo: 'Texto simples de teste (MOCK).\n\nFontes:\n- https://fonte.example/mock',
    imagem: null,
    publicadoEm: '2026-11-18T10:00:00-03:00',
  },
  {
    ...base,
    slug: 'api-ilustracao-corrigida',
    titulo: '[MOCK API] Matéria com ilustração conceitual e errata',
    resumo: 'Resumo de teste (MOCK).',
    tipoConteudo: 'analise',
    tempoLeituraMin: 2,
    editoria: 'bancos',
    corpo: corpoCorrigido,
    // Créditos como a API real os envia (parecer 88); endereços fictícios dentro dos sites oficiais.
    fontes: [
      ...base.fontes,
      { nome: 'Agência Câmara (Câmara dos Deputados)', url: 'https://www.camara.leg.br/noticias/mock', capturadoEm: '2026-11-19T10:00:00-03:00' },
      { nome: 'Presidência da República — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/mock.htm', capturadoEm: '2026-11-19T10:00:00-03:00' },
      { nome: 'Banco Central do Brasil', url: 'https://www.bcb.gov.br/detalhenoticia/mock', capturadoEm: '2026-11-19T10:00:00-03:00' },
    ],
    imagem: {
      url: '/api/publico/midia/ilustracao-1',
      origem: 'ilustracao_gerada',
      credito: 'Loyalty News',
      baseDeDireito: 'gerada_ia',
      edicoes: [],
      textoAlternativo: 'Ilustração conceitual: cena abstrata de teste',
    },
    publicadoEm: '2026-11-20T10:00:00-03:00',
    erratas: [{ nota: 'Corrigimos o valor citado (MOCK).\nSegunda linha do aviso.', em: '2026-11-21T09:00:00-03:00' }],
    corrigida: true,
  },
  {
    ...base,
    slug: 'api-sem-imagem',
    titulo: '[MOCK API] Matéria cuja imagem venceu (imagem null)',
    resumo: 'Resumo de teste sem imagem (MOCK).',
    tipoConteudo: 'noticia',
    tempoLeituraMin: 1,
    editoria: 'pontos',
    corpo: 'Texto simples de teste (MOCK).\n\nFontes:\n- https://fonte.example/mock',
    imagem: null,
    publicadoEm: '2026-11-19T10:00:00-03:00',
  },
  {
    ...base,
    slug: 'api-foto-terceiro',
    titulo: '[MOCK API] Matéria com foto de terceiro',
    resumo: 'Resumo de teste com foto (MOCK).',
    tipoConteudo: 'flash',
    tempoLeituraMin: 1,
    editoria: 'bancos',
    corpo: 'Texto de teste com foto (MOCK).\n\nFontes:\n- https://fonte.example/mock',
    imagem: {
      url: '/api/publico/midia/foto-1',
      origem: 'fonte_terceiro',
      credito: 'Agência de teste (MOCK)',
      link: 'https://agencia.example/mock',
      baseDeDireito: 'licenca',
      edicoes: [],
      textoAlternativo: 'Foto de teste (MOCK)',
    },
    publicadoEm: '2026-11-18T10:00:00-03:00',
  },
];

// Entrevista e opinião (para /entrevistas e /opiniao). Sem imagem; só entram nas listas do seu tipo e nas gerais.
const corpoSimples = (t) => [`${t} (MOCK).`, '', 'Fontes:', '- https://fonte.example/mock'].join('\n');
articles.push(
  { ...base, slug: 'api-entrevista', titulo: '[MOCK API] Entrevista de teste (MOCK)', resumo: 'Resumo de entrevista (MOCK).', tipoConteudo: 'entrevista', tempoLeituraMin: 4, editoria: 'global', corpo: corpoSimples('Texto de entrevista'), imagem: null, publicadoEm: '2026-11-16T10:00:00-03:00' },
  { ...base, slug: 'api-opiniao', titulo: '[MOCK API] Opinião de teste (MOCK)', resumo: 'Resumo de opinião (MOCK).', tipoConteudo: 'opiniao', tempoLeituraMin: 3, editoria: 'global', corpo: corpoSimples('Texto de opinião'), imagem: null, publicadoEm: '2026-11-15T10:00:00-03:00' },
);

// Matéria com título/resumo hostis: só existe na rota de detalhe (não aparece nas listagens).
// Leitura da matéria (só abre pelo endereço, não entra em listas): corpo longo com subtítulos e citação, gravado com CRLF como o
// formulário do Studio enviava; sem imagem.
const paragrafo = (n) => `Parágrafo ${n} (MOCK). ${'Texto de exemplo para medir a leitura da matéria em telas de celular e de computador, sem nenhum fato real. '.repeat(3).trim()}`;
const leitura = {
  ...base,
  slug: 'api-leitura',
  titulo: '[MOCK API] Regra de teste fixa prazo de exemplo como padrão geral e muda o histórico',
  subtitulo: 'Linha fina de teste (MOCK), longa o bastante para quebrar em várias linhas no celular e no computador, sem fato real',
  resumo: 'Resumo de teste (MOCK): o que a matéria de exemplo diz, em duas frases. Nada aqui é fato.',
  tipoConteudo: 'analise',
  tempoLeituraMin: 3,
  editoria: 'crm',
  corpo: [paragrafo(1), '### Primeiro subtítulo (MOCK)', paragrafo(2), paragrafo(3), '### Segundo subtítulo (MOCK)', paragrafo(4), '> Citação de destaque (MOCK).', '### Terceiro subtítulo (MOCK)', paragrafo(5)].join('\r\n\r\n'),
  imagem: null,
  publicadoEm: '2026-11-20T10:00:00-03:00',
  fontes: [
    { nome: 'Presidência da República — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/mock-novo.htm', capturadoEm: '2026-11-19T10:00:00-03:00' },
    { nome: 'Presidência da República — Planalto (decreto revogado)', url: 'https://www.planalto.gov.br/ccivil_03/mock-revogado.htm', capturadoEm: '2026-11-19T10:00:00-03:00' },
  ],
};

const hostil = { ...base, slug: 'api-xss', titulo: '[MOCK API] </script><script>window.__xss_titulo=1</script> Matéria hostil', resumo: 'Resumo </script><script>window.__xss_resumo=1</script> (MOCK).', tipoConteudo: 'noticia', tempoLeituraMin: 1, editoria: 'global', corpo: 'Texto de teste (MOCK).\n\nFontes:\n- https://fonte.example/mock', imagem: { url: '/api/publico/midia/xss-1', origem: 'fonte_terceiro', credito: '</script><script>window.__xss_credito=1</script>', baseDeDireito: 'licenca', edicoes: [], textoAlternativo: 'Foto </script><script>window.__xss_alt=1</script>' }, publicadoEm: '2026-11-17T10:00:00-03:00' };

const listItem = (a) => ({
  slug: a.slug, titulo: a.titulo, subtitulo: a.subtitulo, resumo: a.resumo, tipoConteudo: a.tipoConteudo,
  tempoLeituraMin: a.tempoLeituraMin, editoria: a.editoria, assinatura: a.assinatura, patrocinado: a.patrocinado,
  rotuloPublieditorial: a.rotuloPublieditorial, publicadoEm: a.publicadoEm, corrigida: Boolean(a.corrigida),
  imagem: a.imagem ? { url: a.imagem.url, textoAlternativo: a.imagem.textoAlternativo, credito: a.imagem.credito, rotulo: a.imagem.origem === 'ilustracao_gerada' ? 'Ilustração conceitual' : null } : null,
});

// Agenda (formato de apps/web/app/api/_lib/agenda.ts, publicView): datas só com dia, relativas a hoje (nunca ficam "passadas").
const day = (n) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const agendaEvents = [
  { id: 'ev-1', titulo: '[MOCK] Congresso publicado', inicio: day(10), fim: day(11), local: 'São Paulo (MOCK)', url: 'https://evento.example/mock', editorias: [], patrocinado: false, fonteUrl: 'https://fonte.example/evento-mock' },
  { id: 'ev-2', titulo: '[MOCK] Fórum patrocinado', inicio: day(20), fim: day(20), local: 'Rio de Janeiro (MOCK)', url: null, editorias: ['bancos'], patrocinado: true, fonteUrl: 'https://fonte.example/forum-mock' },
  // Evento cuja modalidade o Studio declara no local ("Online", como a redação publica hoje): filtro de modalidade e de
  // segmento têm o que provar sem inventar campo.
  { id: 'ev-3', titulo: '[MOCK] Webinar online', inicio: day(5), fim: day(5), local: 'Online', url: 'https://evento.example/online', editorias: ['tech'], patrocinado: false, fonteUrl: 'https://fonte.example/webinar-mock' },
];
// Evento encerrado: só a rota por id (Backend: aprovado em qualquer data) o devolve; a lista pública traz só os que não terminaram.
const eventoPassado = { id: 'ev-passado', titulo: '[MOCK] Evento encerrado', inicio: day(-30), fim: day(-29), local: 'Belo Horizonte (MOCK)', url: 'https://evento.example/passado', editorias: [], patrocinado: false, fonteUrl: 'https://fonte.example/passado-mock' };
// Evento com texto hostil: só a rota por id o devolve (não entra na lista nem na home).
const eventoHostil = { id: 'ev-xss', titulo: '[MOCK] </script><script>window.__xss_evento=1</script> Evento hostil', inicio: day(15), fim: day(15), local: '</script><script>window.__xss_local=1</script>', url: 'https://evento.example/?q=</script><script>window.__xss_evurl=1</script>', editorias: [], patrocinado: false, fonteUrl: 'https://fonte.example/x?q=</script><script>window.__xss_evfonte=1</script>' };
const agendaMode = process.env.FAKE_API_AGENDA ?? 'ok'; // ok | vazia

// GET /api/publico/site (formato de apps/web/app/api/_lib/site/index.ts). FAKE_API_SITE: full (padrão) | vazio | noindex | invalido | malicioso.
const siteMode = process.env.FAKE_API_SITE ?? 'full';
const siteFull = () => ({
  home: {
    versao: 2,
    blocos: [
      { tipo: 'destaque', id: 'foco', titulo: 'Em foco do dia (MOCK)', materiaSlugs: ['api-ilustracao-corrigida', 'api-foto-terceiro'], materias: [articles[0], articles[2]].map(listItem) },
      { tipo: 'lista_editoria', id: 'pontos', editoria: 'pontos', limite: 6, titulo: 'Pontos publicados (MOCK)', materias: [articles[1]].map(listItem) },
      { tipo: 'ultimas', id: 'ultimas', limite: 10, materias: articles.slice(0, 3).map(listItem) },
      {
        tipo: 'agenda',
        id: 'agenda',
        limite: 5,
        titulo: 'Agenda do Studio (MOCK)',
        eventos: [agendaEvents[0]],
      },
      { tipo: 'publicidade', id: 'pub-topo', posicao: 'TOP', dimensao: { largura: 1280, altura: 150 } },
    ],
  },
  menus: {
    principal: { itens: [{ rotulo: 'Agenda', destino: '/agenda', filhos: [] }, { rotulo: 'Parceiro MOCK', destino: 'https://parceiro.example/mock', filhos: [] }] },
    rodape: {
      itens: [
        { rotulo: 'Institucional MOCK', destino: '/sobre', filhos: [{ rotulo: 'Sobre nós', destino: '/sobre' }, { rotulo: 'Nossa política editorial', destino: '/politica-editorial' }] },
        { rotulo: 'Fale com a redação', destino: '/contato', filhos: [] },
      ],
    },
  },
  seo: {
    tituloPadrao: 'Loyalty News — SEO publicado (MOCK)',
    descricaoPadrao: 'Descrição publicada no Studio (MOCK).',
    imagemOgUrl: 'https://cdn.example/og-mock.png',
    indexacao: siteMode === 'noindex' ? 'noindex' : 'indexar',
    jsonLd: { '@context': 'https://schema.org', '@type': 'Organization', name: 'Loyalty News MOCK', url: 'https://loyaltynews.example', sameAs: ['https://linkedin.example/mock'] },
  },
  linksInternos: [{ termo: 'matéria corrigida', destino: '/correcoes' }],
});
// Conteúdo HOSTIL (achado do QA 4 em 4bc0f69): texto do Studio com </script> e destinos que tentam sair do portal.
// O portal nunca pode executar script nem aceitar os destinos reservados. Nenhum valor aqui é real.
const XSS = (n) => `</script><script>window.__xss_${n}=1</script>`;
const siteMalicioso = () => {
  const base = siteFull();
  return {
    ...base,
    seo: { ...base.seo, tituloPadrao: `Loyalty News ${XSS('titulo')}`.slice(0, 70), jsonLd: { '@context': 'https://schema.org', '@type': 'Organization', name: XSS('name'), url: `https://x.example/?q=${XSS('url')}#${XSS('hash')}`, logo: `https://x.example/l.png?a=${XSS('logo')}`, sameAs: [`https://y.example/?q=${XSS('sameas')}`] } },
    menus: {
      principal: { itens: [{ rotulo: 'Bom MOCK', destino: '/agenda', filhos: [] }, { rotulo: 'Dots studio', destino: '/../studio/x', filhos: [] }, { rotulo: 'Dots api', destino: '/%2e%2e/api/x', filhos: [] }, { rotulo: 'Dots next', destino: '/a/../_next/x', filhos: [] }, { rotulo: 'Cru', destino: `https://z.example/?q=${XSS('menu')}`, filhos: [{ rotulo: 'Filho dots', destino: '/%2E%2E/studio', filhos: [] }] }] },
      rodape: { itens: [{ rotulo: 'Grupo MOCK', destino: '/sobre', filhos: [{ rotulo: 'Sobre MOCK', destino: '/sobre' }, { rotulo: 'Filho studio', destino: '/./studio/y' }] }, { rotulo: 'Rodapé api', destino: '/api/x', filhos: [] }] },
    },
  };
};
const sitePayload = () =>
  siteMode === 'malicioso'
    ? { data: siteMalicioso() }
    : siteMode === 'vazio'
    ? { data: { home: null, menus: { principal: null, rodape: null }, seo: null, linksInternos: [] } }
    : siteMode === 'invalido'
      ? { data: 'isto não é a configuração do site' }
      : { data: siteFull() };

const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

// GET /api/commercial/ads/plan (formato de adPlan do @ln/commercial). FAKE_API_ADS=com: TOP e SIDEBAR_1 disponíveis; qualquer outro valor: nenhuma.
const adsMode = process.env.FAKE_API_ADS ?? 'sem';
const ADS_DIM = { TOP: [1280, 150], SIDEBAR_1: [336, 280] };
// Formatos mobile do inventário do @ln/commercial (aditivo `mobile` do plano, ft/commercial-device 6f7eb48): topo 320×100 e 300×250; a sidebar só 300×250.
const ADS_MOBILE = { TOP: [{ width: 320, height: 100 }, { width: 300, height: 250 }], SIDEBAR_1: [{ width: 300, height: 250 }] };
const adPlan = (positions) => ({
  today: new Date().toISOString().slice(0, 10),
  slots: positions.map((id) => (adsMode === 'com' && ADS_DIM[id] ? { positionId: id, available: true, width: ADS_DIM[id][0], height: ADS_DIM[id][1], mobile: ADS_MOBILE[id] } : { positionId: id, available: false, width: null, height: null, mobile: [] })),
});

// Catálogo de editorias do @ln/contracts (editorias.data.ts): fora dele a API responde 400, não lista vazia.
const EDITORIAS = ['mercado', 'programas', 'pontos', 'bancos', 'varejo', 'travel', 'tech', 'crm', 'global', 'regulacao'];
const TIPOS = ['noticia', 'flash', 'analise', 'entrevista', 'opiniao', 'estudo', 'patrocinado', 'cobertura_evento'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Portão de teste do estado "carregando": q=portao-<chave> segura a resposta até POST /__portao/abrir?chave=<chave> (ou 30 s). Determinístico:
// o teste só libera depois de ver o esqueleto, sem depender de atraso fixo nem da carga da máquina.
const portoes = new Map();
const portao = (chave) => {
  let p = portoes.get(chave);
  if (!p) {
    p = {};
    p.promessa = new Promise((r) => { p.abrir = r; });
    portoes.set(chave, p);
  }
  return p;
};
// MOCK de GET /api/commercial/mediakit (formato do handler getMediaKit do @ln/commercial). Só para o e2e do portal em modo api.
const unavailable = (label, source) => ({ label, value: null, state: 'unavailable', source });
const MEDIAKIT = {
  generatedAt: '2026-12-05T12:00:00-03:00',
  // cobertura coletada: a de 30 dias é real; a de 90 dias vem marcada como demonstração (seed de staging) e NUNCA pode virar número
  coverage: [
    { id: 'articles_published_30d', label: 'Matérias publicadas (30 dias)', value: '12', state: 'ok', source: 'CMS', window: '05/11/2026 a 04/12/2026', collectedAt: '2026-12-05T08:00:00-03:00' },
    { id: 'articles_published_90d', label: '[DEMO · staging] Matérias publicadas (90 dias)', value: '20', state: 'ok', source: 'CMS', window: '05/09/2026 a 04/12/2026', collectedAt: '2026-12-05T08:00:00-03:00', demo: true },
    unavailable('Eventos futuros', 'CMS'),
  ],
  audience: {
    realtime: [unavailable('Usuários ativos agora (últimos 30 min)', 'GA4 (tempo real)')],
    historical: [
      { label: 'Sessões (30 dias)', value: '1.234', state: 'ok', source: 'GA4', window: '05/11/2026 a 04/12/2026', collectedAt: '2026-12-05T08:00:00-03:00' },
      unavailable('Usuários ativos (30 dias)', 'GA4'),
    ],
  },
  blocks: {
    // posições do inventário vindas da API (só 3 com dimensão: prova que o mapa lê a API, não a reserva do portal)
    especificacoes: {
      positions: [
        { id: 'TOP', name: 'Banner topo', desktop: '1280x150' },
        { id: 'SIDEBAR_1', name: 'Sidebar 1', desktop: '336x280' },
        { id: 'FOOTER', name: 'Rodapé', desktop: '1280x200' },
        { id: 'AGENDA', name: 'Agenda', desktop: null },
      ],
    },
    catalogo: {
      formats: [
        { id: 'banners--banner-topo', section: 'Banners', name: 'Banner topo', price: 'R$ 3.000/mês', scope: '1280 × 150; 4 cotas; mínimo 3 meses', status: 'sob_consulta' },
        { id: 'banners--retangulo-sidebar', section: 'Banners', name: 'Retângulo sidebar', price: 'R$ 1.750/mês', scope: '336 × 280; 3 posições; 10 cotas por posição', status: 'sob_consulta' },
        // DP-54: disponível para proposta com o canal ainda desligado — a ressalva vem no dado, nunca escrita no portal.
        { id: 'banners--banner-entre-secoes', section: 'Banners', name: 'Banner entre seções', price: 'R$ 2.250/mês', scope: 'Faixa intereditorias', status: 'disponivel', ressalva: 'Ressalva: a entrega só começa com o canal ativo; hoje não há entrega neste formato.' },
        // Campo opcional vazio (P3 do QA 8): o formato tem de aparecer sem ressalva, e nunca derrubar o kit inteiro.
        { id: 'banners--banner-rodape', section: 'Banners', name: 'Banner rodapé', price: 'R$ 1.250/mês', scope: '1280 × 200', status: 'disponivel', ressalva: '' },
        { id: 'the-loyal--banner-meio', section: 'The Loyal', name: 'Banner meio', price: 'R$ 1.250/mês', scope: 'Todas as edições contratadas', status: 'indisponivel' },
      ],
    },
  },
  deliveryIntegrity: { gaps: [], note: null },
};

http
  .createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', `http://localhost:${port}`);
    if (u.pathname === '/health') return send(res, 200, { ok: true });
    if (u.pathname === '/__portao/abrir' && req.method === 'POST') {
      portao(`portao-${u.searchParams.get('chave') ?? ''}`).abrir();
      return send(res, 200, { ok: true });
    }
    if (u.pathname === '/api/commercial/mediakit') {
      if (forcedStatus) return send(res, forcedStatus, { error: { code: 'NOT_CONFIGURED', message: 'Banco não configurado (detalhe interno de teste).' } });
      return send(res, 200, MEDIAKIT);
    }
    if (forcedStatus && u.pathname.startsWith('/api/publico/')) return send(res, forcedStatus, { error: { code: 'NOT_CONFIGURED', message: 'Banco não configurado (detalhe interno de teste).' } });
    if (u.pathname === '/api/commercial/ads/plan') return send(res, 200, adPlan((u.searchParams.get('positions') ?? '').split(',').filter(Boolean)));
    if (u.pathname === '/api/publico/site') return send(res, 200, sitePayload());
    // Redirecionamentos salvos no Studio (P53). A regra de laço é inválida e existe para provar que o portal a descarta.
    if (u.pathname === '/api/publico/site/redirects') {
      return send(res, 200, {
        data: [
          { origem: '/pagina-antiga', destino: '/noticia/api-ilustracao-corrigida', codigo: 301 },
          { origem: '/destino-externo', destino: 'https://exemplo.example/fora', codigo: 302 },
          { origem: '/laco', destino: '/laco', codigo: 301 },
          { origem: '/studio/antiga', destino: '/noticia/api-ilustracao-corrigida', codigo: 301 },
          { origem: '/ciclo-a', destino: '/ciclo-b', codigo: 301 },
          { origem: '/ciclo-b', destino: '/ciclo-a', codigo: 301 },
        ],
      });
    }
    if (u.pathname === '/api/publico/agenda') return send(res, 200, { data: agendaMode === 'vazia' ? [] : agendaEvents });
    const ev = /^\/api\/publico\/agenda\/([^/]+)$/.exec(u.pathname);
    if (ev) {
      const id = decodeURIComponent(ev[1]);
      const found = [...agendaEvents, eventoPassado, eventoHostil].find((e) => e.id === id);
      return found ? send(res, 200, { data: found }) : send(res, 404, { error: { code: 'NOT_FOUND', message: 'Evento não encontrado.' } });
    }
    const intel = intelligence(u);
    if (intel) return send(res, intel[0], intel[1]);
    if (u.pathname === '/api/publico/materias') {
      // Gatilhos de teste dos estados de carregando e de erro (busca): q=lento atrasa a resposta; q=falha responde 503.
      const q0 = u.searchParams.get('q');
      if (q0 === 'lento') await sleep(2500);
      if (q0?.startsWith('portao-')) await Promise.race([portao(q0).promessa, sleep(30_000)]);
      if (q0 === 'falha') return send(res, 503, { error: { code: 'NOT_CONFIGURED', message: 'Banco não configurado (detalhe interno de teste).' } });
      // Contrato (Backend 3): limit inteiro de 1 a 100; offset inteiro >= 0; editoria do catálogo. Fora disso = 400 VALIDATION_ERROR.
      const limRaw = u.searchParams.get('limit');
      const offRaw = u.searchParams.get('offset');
      const limit = limRaw === null ? 20 : /^\d+$/.test(limRaw) ? Number(limRaw) : NaN;
      const offset = offRaw === null ? 0 : /^\d+$/.test(offRaw) ? Number(offRaw) : NaN;
      if (!(limit >= 1 && limit <= 100)) return send(res, 400, { error: { code: 'VALIDATION_ERROR', message: 'limit inválido (1 a 100)' } });
      if (!(offset >= 0 && offset <= 100_000)) return send(res, 400, { error: { code: 'VALIDATION_ERROR', message: 'offset inválido' } });
      const ed = u.searchParams.get('editoria');
      if (ed !== null && !EDITORIAS.includes(ed)) return send(res, 400, { error: { code: 'VALIDATION_ERROR', message: 'editoria inválida' } });
      const q = u.searchParams.get('q')?.trim().toLowerCase();
      // Contrato: `tipo` filtra por tipoConteudo (valor inválido ou vazio = 400 VALIDATION_ERROR, não é ignorado); q aparado, até 100 caracteres (acima disso ou só espaços = 400), casando título OU resumo, como o Backend (ft/backend-3).
      const tipo = u.searchParams.get('tipo');
      if (tipo !== null && !TIPOS.includes(tipo)) return send(res, 400, { error: { code: 'VALIDATION_ERROR', message: 'tipo inválido' } });
      if (q !== undefined && (q.length > 100 || q.length === 0)) return send(res, 400, { error: { code: 'VALIDATION_ERROR', message: 'q inválido' } });
      const all = articles.filter((a) => (!ed || a.editoria === ed) && (!tipo || a.tipoConteudo === tipo) && (!q || a.titulo.toLowerCase().includes(q) || a.resumo.toLowerCase().includes(q)));
      return send(res, 200, { data: all.slice(offset, offset + limit).map(listItem), total: all.length, limit, offset });
    }
    const m = /^\/api\/publico\/materias\/([^/]+)$/.exec(u.pathname);
    if (m) {
      if (decodeURIComponent(m[1]) === 'api-falha') return send(res, 503, { error: { code: 'NOT_CONFIGURED', message: 'detalhe interno de teste' } });
      const a = [...articles, hostil, leitura].find((x) => x.slug === decodeURIComponent(m[1]));
      if (!a) return send(res, 404, { error: { code: 'NOT_FOUND', message: 'Matéria não encontrada.' } });
      const pub = { ...a };
      delete pub.corrigida;
      if (pub.imagem) pub.imagem = { ...pub.imagem, rotulo: pub.imagem.origem === 'ilustracao_gerada' ? 'Ilustração conceitual' : null };
      return send(res, 200, { data: pub });
    }
    return send(res, 404, { error: { code: 'NOT_FOUND' } });
  })
  .listen(port, () => console.log(`fake-api (MOCK) em http://localhost:${port}`));
