// Reclassificação de editorias das matérias já publicadas (pedido do proprietário em 17/12/2026: editorias mal distribuídas,
// "Bancos & Cartões" com 3 matérias e Travel com 43% do portal). Roda na subida do worker, uma vez na prática:
//  - muda SÓ a coluna `articles.editoria` (onde o portal lista e filtra). O rascunho editorial e o recibo de publicação ficam como
//    estão: o hash do recibo sai do rascunho (approvedSha), então o recibo continua válido e a matéria NÃO aparece como corrigida;
//  - só troca quando a matéria ainda está na editoria de origem (`de`): mudança feita depois no Studio nunca é desfeita, e a
//    segunda subida não acha nada para trocar (idempotente);
//  - trava consultiva + uma transação: duas instâncias não rodam juntas e erro desfaz tudo; cada troca grava uma linha em
//    editorial_audit (ação editoria.reclassificacao, autor sistema:reclassificacao-editorias);
//  - LN_RECLASSIFICACAO_EDITORIAS=off desliga. Logs: só contagens.
// Critério de cada troca: o protagonista do fato, a mesma regra de desempate da triagem (packages/editorial/src/factory/prompts.ts).
import { EDITORIAS } from '@ln/contracts';

const LOCK_KEY = 'ln:editorias-reclassificacao';
export const RECLASSIFICACAO_ACAO = 'editoria.reclassificacao';
const AUTOR = 'sistema:reclassificacao-editorias';

export interface Reclassificacao { slug: string; de: string; para: string }

/** Lista revisada em 17/12/2026 sobre as 156 matérias publicadas naquela manhã. */
export const RECLASSIFICACOES_2026_12_17: readonly Reclassificacao[] = [
  { slug: "boeing-entrega-45-avioes-em-novembro-o-menor-volume-mensal-de-2026", de: 'travel', para: 'global' }, // Boeing entrega 45 aviões em novembro, o menor volume mensal de 2026
  { slug: "iberia-leva-a-starlink-ao-primeiro-aviao-de-curto-alcance-da-frota", de: 'travel', para: 'global' }, // Iberia leva a Starlink ao primeiro avião de curto alcance da frota
  { slug: "associacao-de-companhias-aereas-dos-eua-apoia-plano-aereo-holandes", de: 'travel', para: 'global' }, // Associação de companhias aéreas dos EUA apoia plano aéreo holandês
  { slug: "riyadh-air-mostra-cabines-dos-a321neo-e-a321lr-com-suites-no-segundo", de: 'travel', para: 'global' }, // Riyadh Air mostra cabines dos A321neo e A321LR, com suítes no segundo
  { slug: "universal-e-sphere-entertainment-planejam-arena-em-orlando", de: 'travel', para: 'global' }, // Universal e Sphere Entertainment planejam arena em Orlando
  { slug: "air-france-abrira-cinco-rotas-sazonais-da-europa-a-partir-de-paris-em-2027", de: 'travel', para: 'global' }, // Air France abrirá cinco rotas sazonais da Europa a partir de Paris em 2027
  { slug: "air-europa-exerce-opcao-e-eleva-para-40-o-total-de-airbus-a350-900", de: 'travel', para: 'global' }, // Air Europa exerce opções e fecha 40 Airbus A350-900 encomendados
  { slug: "peru-muda-venda-de-ingressos-de-machu-picchu-e-libera-datas-por-365-dias", de: 'travel', para: 'global' }, // Peru muda venda de ingressos de Machu Picchu e libera datas por 365 dias
  { slug: "nova-york-abre-reservas-com-25-de-desconto-em-hoteis-no-inverno-de-2027", de: 'travel', para: 'global' }, // Nova York abre reservas com 25% de desconto em hotéis no inverno de 2027
  { slug: "four-seasons-prepara-volta-ao-mundo-de-jato-privativo-em-maio-de-2028", de: 'travel', para: 'global' }, // Four Seasons prepara volta ao mundo de jato privativo em maio de 2028
  { slug: "jetblue-inaugura-o-bluefirst-cabine-premium-para-rotas-domesticas-sem-mint", de: 'travel', para: 'global' }, // JetBlue inaugura o BlueFirst, cabine premium para rotas domésticas sem Mint
  { slug: "aravel-group-fica-no-plano-institucional-air-france-e-klm-mantem-nomes-no-brasil", de: 'travel', para: 'mercado' }, // Aravel Group fica no plano institucional; Air France e KLM mantêm nomes no Brasi
  { slug: "hilton-porto-alegre-troca-comando-e-poe-eventos-corporativos-como-foco", de: 'travel', para: 'mercado' }, // Hilton Porto Alegre troca gerente geral e mira eventos e gastronomia
  { slug: "accor-separa-operacoes-das-americas-por-franquia-e-administracao", de: 'travel', para: 'mercado' }, // Accor separa operações das Américas por franquia e administração
  { slug: "latam-brasil-ve-2027-desafiador-mas-mantem-plano-de-crescer", de: 'travel', para: 'mercado' }, // Latam Brasil vê 2027 desafiador, mas mantém plano de crescer
  { slug: "sx-corp-migra-operacao-para-plataforma-propria-voltada-ao-setor-publico", de: 'travel', para: 'tech' }, // SX Corp migra operação para plataforma própria voltada ao setor público
  { slug: "teresa-perez-cria-plataforma-de-reservas-so-para-agencias-parceiras", de: 'travel', para: 'tech' }, // Teresa Perez cria plataforma de reservas só para agências parceiras
  { slug: "acai-travel-conecta-seu-agente-de-ia-a-sherpa-para-checar-vistos", de: 'travel', para: 'tech' }, // Acai Travel conecta seu agente de IA à Sherpa para checar vistos
  { slug: "pontos-pra-voar-analisa-em-video-tendencias-da-decolar-sobre-ia-e-turismo", de: 'travel', para: 'tech' }, // Pontos pra Voar analisa em vídeo tendências da Decolar sobre IA e turismo
  { slug: "fitur-2027-tera-122-expositores-de-tecnologia-em-pavilhao-proprio", de: 'travel', para: 'tech' }, // Fitur 2027 terá 122 expositores de tecnologia em pavilhão próprio
  { slug: "latam-tem-site-e-app-fora-do-ar-e-prioriza-atendimento-por-whatsapp", de: 'travel', para: 'crm' }, // Latam tem site e app fora do ar e prioriza atendimento por WhatsApp
  { slug: "cartoes-visa-infinite-private-santander-lidera-pontos-no-brasil-bb-e-xp-no", de: 'pontos', para: 'bancos' }, // Cartões Visa Infinite Private: Santander lidera pontos no Brasil; BB e XP no ext
  { slug: "latam-pass-da-35-de-bonus-a-quem-ativar-o-modo-no-ultravioleta", de: 'pontos', para: 'bancos' }, // Latam Pass dá 35% de bônus a quem ativar o modo no Ultravioleta
  { slug: "cashback-do-picpay-passa-a-virar-pontos-azul-com-bonus-de-ate-100", de: 'pontos', para: 'bancos' }, // Cashback do PicPay passa a virar pontos Azul, com bônus de até 100%
  { slug: "club-tap-miles-go-libera-ate-170-mil-milhas-em-planos-anuais-diz-blog", de: 'pontos', para: 'global' }, // Club TAP Miles&Go libera até 170 mil milhas em planos anuais, diz blog
  { slug: "american-airlines-da-100-milhas-a-contas-selecionadas-do-aadvantage", de: 'pontos', para: 'global' }, // American Airlines dá 100 milhas a contas selecionadas do AAdvantage
  { slug: "hyatt-e-etihad-ampliam-alianca-e-liberam-troca-de-milhas-por-pontos", de: 'pontos', para: 'global' }, // Hyatt e Etihad ampliam aliança e liberam troca de milhas por pontos
  { slug: "marriott-bonvoy-abre-leiloes-de-pontos-para-o-carnaval-do-rio-de-2027", de: 'pontos', para: 'programas' }, // Marriott Bonvoy abre leilões de pontos para o Carnaval do Rio de 2027
  { slug: "livelo-reabre-campanha-de-adesao-ao-clube-essencial-ate-11-de-dezembro", de: 'pontos', para: 'programas' }, // Livelo reabre campanha de adesão ao Clube Essencial até 11 de dezembro
  { slug: "livelo-abre-upgrade-ao-clube-premium-com-ate-382-mil-pontos-em-12-meses", de: 'pontos', para: 'programas' }, // Livelo abre upgrade ao Clube Premium com até 382 mil pontos em 12 meses
  { slug: "pesquisa-da-livelo-aponta-que-87-dos-usuarios-veem-pontos-como-economia", de: 'pontos', para: 'mercado' }, // Pesquisa da Livelo aponta que 87% dos usuários veem pontos como economia
  { slug: "smiles-sorteia-4-5-milhoes-de-milhas-entre-titulares-de-cartoes-gol", de: 'programas', para: 'bancos' }, // Smiles sorteia 4,5 milhões de milhas entre titulares de cartões GOL
  { slug: "tim-acaba-com-internet-gratis-a-bordo-em-voos-de-gol-e-latam", de: 'programas', para: 'travel' }, // TIM encerra Wi-Fi grátis em voos selecionados de GOL e LATAM
  { slug: "camara-aprova-mp-que-leva-meis-ao-desenrola-3-0-texto-vai-ao-senado", de: 'regulacao', para: 'bancos' }, // Câmara aprova MP que leva MEIs ao Desenrola 3.0; texto vai ao Senado
  { slug: "projeto-exige-atendimento-humano-para-idosos-em-credito-por-telefone", de: 'regulacao', para: 'bancos' }, // Comissão da Câmara aprova atendimento humano a idosos em crédito por telefone
  { slug: "tag-heuer-abre-boutique-no-cidade-jardim-e-aposta-em-relacionamento", de: 'mercado', para: 'varejo' }, // TAG Heuer abre boutique no Cidade Jardim e aposta em relacionamento
];

type Query = <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
export interface ReclassificacaoConnection { db: { query: Query }; release: () => void }

export type ReclassificacaoResult =
  | { status: 'off' }
  | { status: 'skipped'; reason: 'locked' | 'invalid'; detail?: string }
  | { status: 'done'; trocadas: number; jaNoLugar: number; ausentes: number };

/** Confere a lista (pura): slug único, editorias oficiais, origem diferente do destino. */
export function validarReclassificacoes(lista: readonly Reclassificacao[]): string[] {
  const oficiais = new Set<string>(EDITORIAS.map((e) => e.slug));
  const vistos = new Set<string>();
  const p: string[] = [];
  for (const r of lista) {
    if (vistos.has(r.slug)) p.push(`slug repetido: ${r.slug}`);
    vistos.add(r.slug);
    if (!oficiais.has(r.de) || !oficiais.has(r.para)) p.push(`editoria fora das 10: ${r.slug}`);
    if (r.de === r.para) p.push(`origem igual ao destino: ${r.slug}`);
  }
  return p;
}

export async function bootReclassificacaoEditorias(deps: {
  connect: () => Promise<ReclassificacaoConnection>;
  env?: NodeJS.ProcessEnv;
  lista?: readonly Reclassificacao[];
  now?: () => Date;
  log?: (line: string) => void;
}): Promise<ReclassificacaoResult> {
  const env = deps.env ?? process.env;
  const log = deps.log ?? ((l: string) => console.log(l));
  if ((env['LN_RECLASSIFICACAO_EDITORIAS'] ?? '').toLowerCase() === 'off') return { status: 'off' };
  const lista = deps.lista ?? RECLASSIFICACOES_2026_12_17;
  const problemas = validarReclassificacoes(lista);
  if (problemas.length) {
    log(`[workers] reclassificação de editorias recusada: ${problemas.length} problema(s) na lista`);
    return { status: 'skipped', reason: 'invalid', detail: problemas.join('; ') };
  }
  const now = deps.now ?? (() => new Date());
  const conn = await deps.connect();
  const q = conn.db.query;
  let locked = false;
  try {
    const lk = await q<{ ok: boolean }>(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_KEY]);
    locked = Boolean(lk.rows[0]?.ok);
    if (!locked) return { status: 'skipped', reason: 'locked' };
    let trocadas = 0; let jaNoLugar = 0; let ausentes = 0;
    await q('BEGIN');
    try {
      for (const r of lista) {
        const up = await q<{ id: string }>(`UPDATE articles SET editoria = $1 WHERE slug = $2 AND editoria = $3 RETURNING id`, [r.para, r.slug, r.de]);
        const id = up.rows[0]?.id;
        if (!id) {
          const ex = await q(`SELECT 1 FROM articles WHERE slug = $1`, [r.slug]);
          if (ex.rows.length) jaNoLugar++; else ausentes++;
          continue;
        }
        const at = now().toISOString();
        await q(`INSERT INTO editorial_audit (at, record) VALUES ($1, $2::json)`, [
          at, JSON.stringify({ at, userId: null, action: RECLASSIFICACAO_ACAO, target: id, detail: `${r.de} -> ${r.para}; ${AUTOR}` }),
        ]);
        trocadas++;
      }
      await q('COMMIT');
    } catch (e) {
      await q('ROLLBACK').catch(() => undefined);
      throw e;
    }
    log(`[workers] reclassificação de editorias: ${trocadas} trocada(s), ${jaNoLugar} já fora da origem, ${ausentes} ausente(s)`);
    return { status: 'done', trocadas, jaNoLugar, ausentes };
  } finally {
    if (locked) await q(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_KEY]).catch(() => undefined);
    conn.release();
  }
}
