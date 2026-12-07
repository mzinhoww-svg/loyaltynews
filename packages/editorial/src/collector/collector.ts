import type { Evidence, Source } from '../types';
import { ACESSO_VIA_PROVEDOR, sourceTier } from '../types';
import { eligibility } from '../sources/registry';
import { canonicalUrl, sha256 } from '../dedupe/dedupe';
import { allowedEntry, isAllowedSource } from './allowlist';
import type { CollectorAllowlist } from './allowlist';
import { EXCLUDED_SOURCES, isExcludedSource, isRestrictedBlog, RESTRICTED_BLOGS } from './restricted';
import { assertAllowedUrl, UrlRejected } from './ssrf';
import { isAllowedByRobots, parseRobots } from './robots';
import { detectGate } from './paywall';
import { detectChallenge } from './crawl-guards.mjs';
import { parseFeed, parseHtml, parseSitemap } from './parse';
import type { SitemapEntry } from './parse';
import { sanitize, stripHtml } from './sanitize';
import { isPlaceholder, placeholderReason, placeholderSignals } from './placeholder';
import { DEFAULT_MAX_DECOMPRESSED_BYTES, GzipError, gunzipCapped, isGzip } from './gzip';
import type { EditorialFlagOverrides } from '../flags';
import { requireFlag } from '../flags';
import type { Family, Resolver } from './net';
import { resolvePublic, systemResolver } from './net';

/**
 * Porta de rede. O Fetcher DEVE conectar em `address` (IP já validado como público pelo coletor), sem resolver DNS de novo,
 * sem seguir redirecionamentos e sem credenciais (ver http-fetcher.ts). Isso fecha o DNS rebinding.
 */
/** `bytes`: só quando o corpo é gzip (magic 1f 8b); nesse caso `body` vem vazio e o coletor descomprime com teto (sitemap .xml.gz). */
export interface HttpResponse { status: number; headers: Record<string, string>; body: string; bytes?: Uint8Array }
export interface FetchOptions { userAgent: string; address: string; family: Family }
export interface Fetcher { get(url: string, opts: FetchOptions): Promise<HttpResponse> }

/**
 * DP-31 (restringida pela ADR-007 v8, J-14 A): leitura de página PÚBLICA por serviço de busca e extração (Tavily ou similar) no lugar do
 * GET direto, só para fontes com acesso 'via-provedor'. O coletor confere o robots.txt do alvo ANTES de chamar o serviço (proíbe, ilegível
 * ou com erro = não lê), não usa serviço que resolve CAPTCHA/proxy e para em desafio, CAPTCHA, login ou paywall. Sem lista nominal de
 * exceções, não há exceção. status = o da leitura (200 ok; 429 pedido de pausa; 403/5xx falha).
 */
export interface ReaderResult { status: number; body: string; format?: 'html' | 'text'; retryAfterSec?: number | null; /** o serviço não conseguiu ler ESTA URL (site recusou/não renderizou): para a coleta da fonte, sem repetir */ failedUrl?: boolean; /** a COTA do serviço acabou em todas as chaves: não é culpa da fonte, mas a coleta DP-31 não tem como seguir */ quotaExhausted?: boolean }
/**
 * Orçamento de leituras DP-31 por host em janela deslizante. Em produção precisa ser GLOBAL (banco), senão duas instâncias do
 * worker somariam o dobro do teto. reserve() já registra a leitura quando permite; devolve o instante da leitura anterior do host.
 */
export interface ReadBudget {
  /** Reserva a próxima leitura do host: `waitMs` é quanto esperar (espaçamento desde a leitura anterior, de qualquer instância); a leitura fica registrada em nowMs + waitMs. */
  reserve(host: string, nowMs: number, max: number, windowMs: number, spacingMs: number): Promise<{ allowed: boolean; used: number; waitMs: number }>;
  /** O site respondeu 403 ou 429: nada mais sai para este host durante a pausa, em qualquer instância. */
  pause?(host: string, nowMs: number): Promise<void>;
}
export class MemoryReadBudget implements ReadBudget {
  private readonly reads = new Map<string, number[]>();
  async reserve(host: string, nowMs: number, max: number, windowMs: number, spacingMs: number) {
    const win = (this.reads.get(host) ?? []).filter((t) => nowMs - t < windowMs);
    if (win.length >= max) { this.reads.set(host, win); return { allowed: false, used: win.length, waitMs: 0 }; }
    const waitMs = Math.max(0, (win.at(-1) ?? -Infinity) + spacingMs - nowMs);
    win.push(nowMs + waitMs); this.reads.set(host, win);
    return { allowed: true, used: win.length, waitMs };
  }
}

export interface ReaderPort {
  readonly name: string;
  /** O provedor faz desbloqueio (CAPTCHA e proxies próprios). Pela ADR-007 o coletor NÃO usa leitor com `unlocks`. */
  readonly unlocks?: boolean;
  read(url: string): Promise<ReaderResult>;
  /** Descoberta de matérias novas da fonte (busca restrita ao domínio). Opcional. */
  discover?(source: Source, limit: number): Promise<Array<{ url: string; title?: string; publishedAt?: string | null }>>;
}

/**
 * Vários provedores em ordem (cada um com as suas contas/chaves na cota gratuita). Passa ao próximo SÓ quando o anterior esgota a COTA
 * (quotaExhausted). Falha por URL (o site recusou ou não renderizou) e 429 por ritmo NÃO trocam de provedor: insistir por outro caminho
 * seria contornar a recusa (ADR-007). Provedores com desbloqueio são ignorados; se só houver desses, a cadeia se declara `unlocks`.
 */
export class ChainedReader implements ReaderPort {
  readonly name: string;
  readonly unlocks: boolean;
  private readonly exhausted = new Set<ReaderPort>();
  private readonly readers: ReaderPort[];
  constructor(all: ReaderPort[]) {
    if (!all.length) throw new Error('ChainedReader: nenhum provedor');
    this.name = all.map((r) => r.name).join('>');
    this.readers = all.filter((r) => r.unlocks !== true);
    this.unlocks = this.readers.length === 0;
  }
  async read(url: string): Promise<ReaderResult> {
    let last: ReaderResult = { status: 432, body: '', quotaExhausted: true };
    for (const r of this.readers) {
      if (this.exhausted.has(r)) continue;
      const res = await r.read(url);
      if (res.quotaExhausted) { this.exhausted.add(r); last = res; continue; }
      return res;
    }
    return last;
  }
  async discover(source: Source, limit: number): Promise<Array<{ url: string; title?: string; publishedAt?: string | null }>> {
    let lastErr: unknown = new Error('nenhum provedor com descoberta');
    for (const r of this.readers) {
      if (this.exhausted.has(r) || !r.discover) continue;
      try { return await r.discover(source, limit); } catch (e) { lastErr = e; if (/cota do serviço esgotada/.test(String((e as Error).message))) this.exhausted.add(r); }
    }
    throw lastErr;
  }
}

/**
 * Só ASCII: o fetcher do Node manda o cabeçalho em latin1, e o "í" de "determinístico" saía como o byte 0xED (UTF-8 inválido).
 * Servidores PHP respondem 500 a isso (E-commerce Brasil: robots.txt com 500, logo robots_unavailable em toda rodada).
 */
export const USER_AGENT = 'LoyaltyNewsBot/0.1 (+coletor deterministico; respeita robots.txt)';
const MAX_REDIRECTS = 3;
/** Validade do robots.txt em memória: regras lidas e leitura que falhou (um coletor vive tanto quanto o processo). */
const ROBOTS_TTL_MS = 24 * 3_600_000;
const ROBOTS_FAILED_TTL_MS = 3_600_000;
const MAX_BODY_CHARS = 2_000_000;

export type SkipCode =
  | 'source_not_eligible' | 'source_not_allowed' | 'url_rejected' | 'robots_disallow' | 'robots_unavailable' | 'gated'
  | 'http_error' | 'too_many_redirects' | 'empty_content' | 'placeholder_body' | 'body_too_large' | 'rate_limited' | 'crawl_delay_excessive' | 'challenge' | 'reader_unavailable'
  /** sitemap .xml.gz corrompido, ou que descomprime acima do teto (proteção contra zip bomb) */
  | 'gzip_invalid' | 'decompressed_too_large' | 'sitemap_index_too_large'
  /** aviso (não para a coleta): sitemap com entradas descartadas (malformadas) ou sem nenhuma página sob o prefixo */
  | 'sitemap_entries_dropped' | 'sitemap_no_items' | 'sitemap_child_no_items' | 'sitemap_http_upgraded';

/**
 * A fonte pediu para parar (429 / Retry-After, Crawl-delay excessivo), recusou (403) ou serviu página de desafio/CAPTCHA (direto ou pelo
 * provedor): o laço de coleta da fonte PARA. Nunca insistir, repetir com outro cliente ou contornar.
 */
export const stopsCollection = (k: { code: SkipCode; detail: string; viaProvider?: true }): boolean =>
  k.code === 'rate_limited' || k.code === 'crawl_delay_excessive' || k.code === 'challenge' || k.code === 'reader_unavailable'
  || (k.code === 'http_error' && (k.detail === '403' || k.detail === '401' || k.detail === 'reader_failed'));

/**
 * Guarda de parada de um laço de coleta (feed, sitemap, descoberta, âncoras, autoral). Para SEMPRE em 429, 403, desafio, Crawl-delay
 * excessivo, serviço de leitura ausente ou falha do serviço por URL; e para depois de 2 páginas seguidas com login/paywall
 * (gated) ou 3 falhas seguidas (HTTP de erro / conteúdo vazio): uma fonte que só devolve isso não pode ser martelada.
 * Um sucesso zera as sequências.
 */
export const GATED_LIMIT = 2;
export const FAIL_LIMIT = 3;
export class StopGuard {
  private gated = 0;
  private fails = 0;
  /** Registra o resultado de uma URL; devolve true quando a coleta da fonte deve PARAR. */
  note(skip: Skip | undefined): boolean {
    if (!skip) { this.gated = 0; this.fails = 0; return false; }
    if (stopsCollection(skip)) return true;
    if (skip.code === 'gated') { this.fails = 0; return ++this.gated >= GATED_LIMIT; }
    if (skip.code === 'http_error' || skip.code === 'empty_content') { this.gated = 0; return ++this.fails >= FAIL_LIMIT; }
    return false; // robots/url_rejected/etc.: decisão nossa, não hostilidade da fonte
  }
}

export interface DirectReadEvent { url: string; sourceId: string; status: number; body?: string; ms: number }
export interface Skip {
  url: string; code: SkipCode; detail: string;
  /** O desafio/CAPTCHA veio pela leitura via provedor (registro; para a coleta como no caminho direto). */
  viaProvider?: true;
}
export interface CollectResult { evidences: Evidence[]; skipped: Skip[]; /** Itens já na Fábrica, pulados sem leitura. */ known?: number; knownUrls?: string[] }

export interface CollectorOptions {
  now?: () => Date; userAgent?: string; resolver?: Resolver; flags?: EditorialFlagOverrides;
  /** Espera entre requisições (injetável para teste). Padrão: setTimeout. */
  sleep?: (ms: number) => Promise<void>;
  /** Crawl-delay acima disto (segundos) não é esperado: a coleta da fonte é pulada ('crawl_delay_excessive'). Padrão 120. */
  maxCrawlDelaySec?: number;
  /** Intervalo mínimo entre requisições ao MESMO host, mesmo sem Crawl-delay (ms). Padrão 3000. Os testes passam 0. */
  minSpacingMs?: number;
  /**
   * Observador das leituras DIRETAS de página (shadow ao vivo do roteador de scraping, só medição). Chamado depois de cada GET de matéria
   * (não de robots.txt, feed nem sitemap) com status, corpo (efêmero: o observador só pode medir tamanho/hash) e latência. Nunca altera o
   * resultado do coletor: erro do observador é engolido e o retorno não é aguardado.
   */
  onDirectRead?: (e: DirectReadEvent) => void;
  /** DP-31: serviço de leitura das fontes com acesso 'via-provedor'. Sem ele, essas fontes são puladas ('reader_unavailable'). */
  reader?: ReaderPort;
  /** DP-31: contador GLOBAL de leituras por host (ex.: StoreReadBudget, no banco). Padrão: em memória (por instância; só para testes/dev). */
  readBudget?: ReadBudget;
  /** Trava das fontes permitidas (decisão registrada). Presente: só elas são lidas, qualquer que seja o cadastro. Os workers sempre passam. */
  allowlist?: CollectorAllowlist;
  /**
   * Teto por hora PERSISTENTE (vale entre rodadas e instâncias): cada requisição direta, inclusive robots.txt e redirecionamento, reserva
   * uma vaga do host antes de sair, com `maxRequestsPerHour` da fonte. Falha do contador = não requisita. Os workers sempre passam.
   */
  hostBudget?: ReadBudget;
  /** Contador persistente só dos blogs com restrição (restricted.ts), para os usos sem `hostBudget`. Sem nenhum dos dois, eles não são lidos. */
  restrictedBudget?: ReadBudget;
  /** DP-31: intervalo mínimo entre leituras do mesmo host (ms). Padrão 10000 (mínimo do proprietário). */
  dp31SpacingMs?: number;
  /** DP-31: páginas por host em 24 h ("poucas por dia"). Padrão 5; acima disso, 'rate_limited'. */
  dp31MaxPagesPerDay?: number;
  /** DP-31: só se guarda um trecho curto do texto (nunca o texto integral). Padrão 1500 caracteres. */
  dp31MaxStoredChars?: number;
  /**
   * DP-127 (proprietário, 07/12/2026): intervalo mínimo entre DESCOBERTAS (busca no serviço) da mesma fonte via provedor, em ms.
   * Cada busca custa crédito do serviço; 0 = toda rodada (padrão, testes). O worker usa 12 h (LN_PROVEDOR_DESCOBERTA_H).
   */
  dp31DiscoverEveryMs?: number;
  /** Teto de bytes de um sitemap DESCOMPRIMIDO (.xml.gz). Padrão 10 MB; acima disso a leitura é recusada ('decompressed_too_large'). */
  sitemapMaxDecompressedBytes?: number;
  /** Máximo de filhos que um índice de sitemap SEM lastmod pode ter para ser lido inteiro (cada filho é uma requisição). Padrão 12. */
  sitemapMaxChildren?: number;
  /**
   * Teto de PÁGINAS coletadas por fonte de sitemap em cada rodada, qualquer que seja o `limit` pedido (o worker usa 20 por padrão). Padrão 5
   * (`materiasPorRodada` do piloto; decisão do PM): é o que faz o limite por hora do HOST (ex.: 40 em www.gov.br) valer em toda rodada, sem depender de
   * alguém lembrar de passar 5. Só limita; nunca aumenta o `limit` recebido.
   */
  sitemapMaxPagesPerRun?: number;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Códigos de UrlRejected que viram motivo de skip próprio (os demais viram 'url_rejected'). */
const OWN_SKIP_CODES = ['source_not_allowed', 'too_many_redirects', 'rate_limited', 'crawl_delay_excessive', 'robots_disallow', 'robots_unavailable'] as const;
/** Páginas por fonte de sitemap em cada rodada (decisão do PM): o teto que segura o limite por hora do host. */
export const SITEMAP_MAX_PAGES_PER_RUN = 5;
/** Anexos e mídia que aparecem nos sitemaps (gov.br lista as imagens e PDFs de cada matéria): nunca são matéria. */
const NON_PAGE_EXT = /\.(png|jpe?g|gif|svg|webp|avif|bmp|tiff?|ico|pdf|docx?|xlsx?|pptx?|odt|ods|csv|zip|gz|rar|7z|mp3|mp4|m4a|wav|webm|mov|avi|xml|json)$/i;
/** Tira da lista o que a Fábrica já tem (sem leitura); a contagem vai em `out.known`. URL inválida fica (o coletor recusa adiante). */
function skipKnown<T>(items: T[], urlOf: (i: T) => string, known: ((url: string) => boolean) | undefined, out: CollectResult): T[] {
  if (!known) return items;
  const novos: T[] = [];
  for (const i of items) {
    let k: boolean;
    try { k = known(urlOf(i)); } catch { k = false; }
    if (k) { out.known = (out.known ?? 0) + 1; (out.knownUrls ??= []).push(urlOf(i)); } else novos.push(i);
  }
  return novos;
}

const skipCodeOf = (e: unknown): SkipCode =>
  e instanceof UrlRejected ? ((OWN_SKIP_CODES as readonly string[]).includes(e.code) ? (e.code as SkipCode) : 'url_rejected') : 'http_error';

/** Coletor determinístico: sem LLM, sem decisão editorial. Só rede + parse + saneamento + hash. */
export class Collector {
  private readonly fetcher: Fetcher;
  private readonly now: () => Date;
  private readonly ua: string;
  private readonly resolver: Resolver;
  private readonly flags: EditorialFlagOverrides | undefined;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly maxCrawlDelaySec: number;
  private readonly minSpacingMs: number;
  private readonly reader: ReaderPort | undefined;
  private readonly onDirectRead: ((e: DirectReadEvent) => void) | undefined;
  private readonly dp31SpacingMs: number;
  private readonly dp31MaxPagesPerDay: number;
  private readonly dp31MaxStoredChars: number;
  private readonly dp31DiscoverEveryMs: number;
  /** robots.txt lido PELO SERVIÇO (DP-127), por host, quando a leitura direta falha. */
  private readonly robotsViaReaderCache = new Map<string, { rules: ReturnType<typeof parseRobots> | null; at: number }>();
  private readonly sitemapMaxDecompressedBytes: number;
  private readonly sitemapMaxChildren: number;
  private readonly sitemapMaxPagesPerRun: number;
  private readonly readBudget: ReadBudget;
  private readonly allowlist: CollectorAllowlist | undefined;
  private readonly hostBudget: ReadBudget | undefined;
  private readonly restrictedBudget: ReadBudget | undefined;
  /** Instante (ms) da última requisição por host e janela de 1 h de requisições, para Crawl-delay e limite por hora. */
  private readonly lastRequestAt = new Map<string, number>();
  private readonly hourWindow = new Map<string, number[]>();
  private readonly robotsCache = new Map<string, { rules: ReturnType<typeof parseRobots> | null; at: number }>();
  constructor(fetcher: Fetcher, opts: CollectorOptions = {}) {
    this.fetcher = fetcher;
    this.now = opts.now ?? (() => new Date());
    // com a trava, o coletor se identifica sempre pelo próprio nome
    this.ua = opts.allowlist ? USER_AGENT : opts.userAgent ?? USER_AGENT;
    this.resolver = opts.resolver ?? systemResolver;
    this.flags = opts.flags;
    this.sleep = opts.sleep ?? realSleep;
    this.maxCrawlDelaySec = opts.maxCrawlDelaySec ?? 120;
    this.minSpacingMs = opts.minSpacingMs ?? 3000;
    // com a trava, nada passa por provedor de leitura nem pela sombra: eles releriam a página fora do teto e com outra identificação
    this.reader = opts.allowlist ? undefined : opts.reader;
    this.onDirectRead = opts.allowlist ? undefined : opts.onDirectRead;
    this.readBudget = opts.readBudget ?? new MemoryReadBudget();
    this.allowlist = opts.allowlist;
    this.hostBudget = opts.hostBudget;
    this.restrictedBudget = opts.restrictedBudget;
    this.dp31SpacingMs = opts.dp31SpacingMs ?? 10_000;
    this.dp31MaxPagesPerDay = opts.dp31MaxPagesPerDay ?? 5;
    this.dp31MaxStoredChars = opts.dp31MaxStoredChars ?? 1500;
    this.dp31DiscoverEveryMs = opts.dp31DiscoverEveryMs ?? 0;
    this.sitemapMaxDecompressedBytes = opts.sitemapMaxDecompressedBytes ?? DEFAULT_MAX_DECOMPRESSED_BYTES;
    this.sitemapMaxChildren = opts.sitemapMaxChildren ?? 12;
    this.sitemapMaxPagesPerRun = opts.sitemapMaxPagesPerRun ?? SITEMAP_MAX_PAGES_PER_RUN;
  }

  /** Motivo de recusa quando a trava está ligada e a fonte (id E host) não está nela. */
  private notAllowed(source: Source): string | null {
    if (isExcludedSource(source)) return `fonte excluída por termos (decisão do PM de 28/11, sob a ${EXCLUDED_SOURCES.decisionId}; ver ${EXCLUDED_SOURCES.record}): não é lida em nenhum uso`;
    if (isRestrictedBlog(source)) {
      if (source.acesso === ACESSO_VIA_PROVEDOR) return `leitura por provedor não permitida para este blog (decisão ${RESTRICTED_BLOGS.decisionId}): só o coletor direto`;
      if (!this.budgetFor(source)) return `blog só é lido com contador persistente (decisão ${RESTRICTED_BLOGS.decisionId})`;
    }
    if (!this.allowlist) return null;
    if (!isAllowedSource(source, this.allowlist)) return `fora da lista permitida (decisão ${this.allowlist.decisionId}, ${this.allowlist.decidedOn})`;
    if (source.acesso === ACESSO_VIA_PROVEDOR) return `leitura por provedor não permitida (decisão ${this.allowlist.decisionId}): só o coletor direto`;
    return null;
  }

  /** O site recusou (403, 429 ou desafio contra robô): pausa persistente do host. Falha ao gravar não muda a resposta. */
  private async pauseHost(source: Source): Promise<void> {
    try { await this.budgetFor(source)?.pause?.(source.host.toLowerCase(), this.now().getTime()); } catch { /* o StopGuard ainda para esta rodada */ }
  }

  /** Contador persistente que vale para a fonte: o geral (lista permitida) ou, nos blogs com restrição, o deles. */
  private budgetFor(source: Source): ReadBudget | undefined {
    return this.hostBudget ?? (isRestrictedBlog(source) ? this.restrictedBudget : undefined);
  }

  /** Nome com que o coletor se apresenta: nos blogs com restrição, sempre o próprio. */
  private uaFor(source: Source): string {
    return isRestrictedBlog(source) ? USER_AGENT : this.ua;
  }

  /** Teto por hora que vale: o do cadastro ou o da lista permitida, o que for menor. */
  private hourlyCap(source: Source): number {
    const entry = this.allowlist ? allowedEntry(source, this.allowlist) : undefined;
    const cap = entry ? Math.min(source.maxRequestsPerHour, entry.maxPerHour) : source.maxRequestsPerHour;
    return isRestrictedBlog(source) ? Math.min(cap, RESTRICTED_BLOGS.maxPerHour) : cap;
  }

  /**
   * Cortesia com a fonte, antes de cada requisição que não seja o robots.txt:
   * (a) limite por hora da fonte (maxRequestsPerHour) — acima dele, 'rate_limited' (não espera horas);
   * (b) Crawl-delay do robots.txt — espera o intervalo desde a última requisição ao host; se o delay exceder
   *     maxCrawlDelaySec, a fonte é pulada ('crawl_delay_excessive') em vez de travar o worker.
   */
  private async throttle(source: Source): Promise<void> {
    const host = source.host;
    const nowMs = () => this.now().getTime();
    const win = (this.hourWindow.get(host) ?? []).filter((t) => nowMs() - t < 3_600_000);
    const cap = this.hourlyCap(source);
    if (win.length >= cap) {
      this.hourWindow.set(host, win);
      throw new UrlRejected('rate_limited', `limite de ${cap} requisições/hora atingido para ${host}`);
    }
    const delaySec = this.robotsCache.get(host)?.rules?.crawlDelaySec ?? 0;
    if (delaySec > this.maxCrawlDelaySec) throw new UrlRejected('crawl_delay_excessive', `Crawl-delay de ${delaySec}s excede o máximo de ${this.maxCrawlDelaySec}s`);
    this.hourWindow.set(host, win);
  }

  /** Espera o maior entre o Crawl-delay do robots.txt e o intervalo mínimo (padrão 3 s) desde a última requisição ao host. */
  private async space(host: string): Promise<void> {
    const delayMs = Math.max((this.robotsCache.get(host)?.rules?.crawlDelaySec ?? 0) * 1000, this.minSpacingMs);
    const last = this.lastRequestAt.get(host);
    if (delayMs > 0 && last !== undefined) {
      const wait = last + delayMs - this.now().getTime();
      if (wait > 0) await this.sleep(wait);
    }
  }

  private record(host: string): void {
    const t = this.now().getTime();
    this.lastRequestAt.set(host, t);
    const w = this.hourWindow.get(host) ?? [];
    w.push(t);
    this.hourWindow.set(host, w);
  }

  /**
   * Busca com validação anti-SSRF em CADA salto: URL literal (host/prefixo) + resolução DNS com TODOS os IPs públicos;
   * a conexão é fixada no IP validado (sem nova resolução entre validar e conectar).
   */
  private async safeGet(url: string, source: Source): Promise<HttpResponse> {
    let cur = url;
    // Leitura do robots.txt: os saltos de redirecionamento dela continuam sendo a leitura do robots.txt (BNDES manda /robots.txt para
    // /export/sites/abn/robots.txt). Antes, o salto pedia o robots.txt de novo para conferir a si mesmo, que redirecionava de novo: laço sem fim.
    const robotsFetch = new URL(url).pathname === '/robots.txt';
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      const isRobots = robotsFetch || new URL(cur).pathname === '/robots.txt';
      const here = assertAllowedUrl(cur, [source.host], source.pathPrefix, { allowRobots: new URL(cur).pathname === '/robots.txt' });
      if (i > 0 && !isRobots) {
        // Redirecionamento: o destino também precisa passar pelo robots.txt (mesmo host; outro host já é recusado acima).
        const rules = await this.robotsFor(source);
        if (!rules) throw new UrlRejected('robots_unavailable', 'robots.txt indisponível ao seguir redirecionamento');
        if (!isAllowedByRobots(rules, here.pathname + here.search)) throw new UrlRejected('robots_disallow', `redirecionamento para caminho vedado pelo robots.txt: ${here.pathname}`);
      }
      if (!isRobots) await this.throttle(source);
      await this.space(source.host);
      const { pinned } = await resolvePublic(new URL(cur).hostname, this.resolver);
      // última barreira antes da rede: trava das fontes e vaga no contador persistente do host
      const refused = this.notAllowed(source);
      if (refused) throw new UrlRejected('source_not_allowed', refused);
      const hostKey = source.host.toLowerCase();
      const budget = this.budgetFor(source);
      if (budget) {
        const cap = this.hourlyCap(source);
        let slot: { allowed: boolean };
        try { slot = await budget.reserve(hostKey, this.now().getTime(), cap, 3_600_000, 0); } catch {
          throw new UrlRejected('rate_limited', `contador de requisições indisponível para ${hostKey}: nada sai`);
        }
        if (!slot.allowed) throw new UrlRejected('rate_limited', `limite de ${cap} requisições/hora ou pausa por recusa do site: ${hostKey} (contador persistente)`);
      }
      const r = await this.fetcher.get(cur, { userAgent: this.uaFor(source), address: pinned.address, family: pinned.family });
      this.record(source.host);
      // a coleta desta rodada já para por causa do status; a pausa segura as próximas
      if (r.status === 403 || r.status === 429) await this.pauseHost(source);
      if (r.status >= 300 && r.status < 400 && r.headers['location']) {
        cur = new URL(r.headers['location'], cur).toString();
        continue;
      }
      return r;
    }
    throw new UrlRejected('too_many_redirects', `mais de ${MAX_REDIRECTS} redirecionamentos`);
  }

  private async robotsFor(source: Source): Promise<ReturnType<typeof parseRobots> | null> {
    const cached = this.robotsCache.get(source.host);
    if (cached && this.now().getTime() - cached.at < (cached.rules ? ROBOTS_TTL_MS : ROBOTS_FAILED_TTL_MS)) return cached.rules;
    let rules: ReturnType<typeof parseRobots> | null;
    try {
      const r = await this.safeGet(`https://${source.host}/robots.txt`, source);
      if (r.status === 200) {
        // 200 com HTML ou desafio no lugar do robots.txt não é "sem restrição": é falha de leitura (fail closed).
        const html = /<\s*(html|head|body|!doctype)/i.test(r.body.slice(0, 1000));
        const challenge = detectChallenge({ status: 200, headers: r.headers, html: r.body, text: r.body });
        if (challenge) await this.pauseHost(source);
        rules = html || challenge ? null : parseRobots(r.body, this.uaFor(source));
      }
      else if (r.status === 404) rules = parseRobots('', this.uaFor(source)); // sem robots = sem restrição (decide pelo módulo comum)
      else rules = null; // 401/403/5xx: tratar como indisponível => não coletar (fail closed)
    } catch (e) {
      // teto por hora: não é falha do robots.txt; não guarda no cache, para a próxima janela poder ler
      if (e instanceof UrlRejected && e.code === 'rate_limited') throw e;
      rules = null;
    }
    this.robotsCache.set(source.host, { rules, at: this.now().getTime() });
    return rules;
  }

  /** Coleta uma URL de uma fonte elegível. */
  async collectUrl(source: Source, url: string, hint?: { title?: string; publishedAt?: string | null }): Promise<{ evidence?: Evidence; skip?: Skip }> {
    requireFlag(this.flags, 'editorialCollector'); // desligada por padrão (contratos)
    const el = eligibility(source);
    if (!el.ok) return { skip: { url, code: 'source_not_eligible', detail: el.reasons.join(',') } };
    const refused = this.notAllowed(source);
    if (refused) return { skip: { url, code: 'source_not_allowed', detail: refused } };
    let u: URL;
    try { u = assertAllowedUrl(url, [source.host], source.pathPrefix); } catch (e) {
      return { skip: { url, code: 'url_rejected', detail: e instanceof UrlRejected ? e.code : 'invalid' } };
    }
    if (source.acesso === ACESSO_VIA_PROVEDOR) return this.collectUrlViaReader(source, u, hint);
    let rules: ReturnType<typeof parseRobots> | null;
    try { rules = await this.robotsFor(source); } catch (e) { return { skip: { url, code: skipCodeOf(e), detail: e instanceof Error ? e.message : 'erro' } }; }
    if (!rules) return { skip: { url, code: 'robots_unavailable', detail: 'robots.txt indisponível; não coletar' } };
    if (!isAllowedByRobots(rules, u.pathname + u.search)) return { skip: { url, code: 'robots_disallow', detail: u.pathname } };
    let r: HttpResponse;
    const t0 = Date.now();
    try { r = await this.safeGet(u.toString(), source); } catch (e) {
      this.notifyDirect({ url, sourceId: source.id, status: 0, ms: Date.now() - t0 }, source);
      return { skip: { url, code: skipCodeOf(e), detail: e instanceof Error ? e.message : 'erro' } };
    }
    // Página servida em gzip mesmo com 'accept-encoding: identity' (ex.: exame.com): o fetcher entrega só os bytes e o corpo vazio
    // virava 'empty_content'. Descomprime com teto (mesma defesa de zip bomb dos sitemaps) antes de qualquer leitura do corpo.
    if (!r.body && r.bytes && isGzip(r.bytes)) {
      try { r = { ...r, body: await gunzipCapped(r.bytes, MAX_BODY_CHARS * 2) }; } catch (e) {
        if (e instanceof GzipError) return { skip: { url, code: e.code, detail: e.code === 'decompressed_too_large' ? `página descomprimida passa de ${MAX_BODY_CHARS * 2} bytes` : e.message } };
        throw e;
      }
    }
    this.notifyDirect({ url, sourceId: source.id, status: r.status, body: r.body, ms: Date.now() - t0 }, source);
    // Ordem importa: 429 e erros HTTP vêm ANTES de paywall/desafio (uma página de erro com "faça login" não pode esconder o 429 e manter a coleta insistindo).
    if (r.status === 429) return { skip: { url, code: 'rate_limited', detail: `HTTP 429 da fonte${r.headers['retry-after'] ? ` (Retry-After: ${r.headers['retry-after']})` : ''}` } };
    if (r.status < 200 || r.status >= 300) return { skip: { url, code: 'http_error', detail: String(r.status) } };
    const chal = detectChallenge({ status: r.status, headers: r.headers, html: r.body, text: stripHtml(r.body) });
    if (chal) { await this.pauseHost(source); return { skip: { url, code: 'challenge', detail: chal } }; }
    const gate = detectGate(r);
    if (gate.gated) return { skip: { url, code: 'gated', detail: gate.reasons.join(',') } };
    if (r.body.length > MAX_BODY_CHARS) return { skip: { url, code: 'body_too_large', detail: String(r.body.length) } };
    return this.toEvidence(source, u, r.body, hint);
  }

  /**
   * Lê UMA página pelas mesmas travas do coletor (elegibilidade, trava das fontes, robots.txt, SSRF, teto por hora, intervalo, pausa
   * por recusa, desafio contra robô), mas devolve o HTML em vez de virar evidência. Usado pela agenda de eventos, que extrai fatos
   * (nome, data, local) da página. Só leitura direta: fonte "via provedor" é recusada.
   */
  async fetchPage(source: Source, url: string): Promise<{ body: string; skip?: undefined } | { skip: Skip; body?: undefined }> {
    requireFlag(this.flags, 'editorialCollector');
    const el = eligibility(source);
    if (!el.ok) return { skip: { url, code: 'source_not_eligible', detail: el.reasons.join(',') } };
    const refused = this.notAllowed(source);
    if (refused) return { skip: { url, code: 'source_not_allowed', detail: refused } };
    if (source.acesso === ACESSO_VIA_PROVEDOR) return { skip: { url, code: 'source_not_allowed', detail: 'leitura de página só direta' } };
    let u: URL;
    try { u = assertAllowedUrl(url, [source.host], source.pathPrefix); } catch (e) {
      return { skip: { url, code: 'url_rejected', detail: e instanceof UrlRejected ? e.code : 'invalid' } };
    }
    let rules: ReturnType<typeof parseRobots> | null;
    try { rules = await this.robotsFor(source); } catch (e) { return { skip: { url, code: skipCodeOf(e), detail: e instanceof Error ? e.message : 'erro' } }; }
    if (!rules) return { skip: { url, code: 'robots_unavailable', detail: 'robots.txt indisponível; não coletar' } };
    if (!isAllowedByRobots(rules, u.pathname + u.search)) return { skip: { url, code: 'robots_disallow', detail: u.pathname } };
    let r: HttpResponse;
    try { r = await this.safeGet(u.toString(), source); } catch (e) {
      return { skip: { url, code: skipCodeOf(e), detail: e instanceof Error ? e.message : 'erro' } };
    }
    if (!r.body && r.bytes && isGzip(r.bytes)) {
      try { r = { ...r, body: await gunzipCapped(r.bytes, MAX_BODY_CHARS * 2) }; } catch (e) {
        if (e instanceof GzipError) return { skip: { url, code: e.code, detail: e.message } };
        throw e;
      }
    }
    if (r.status === 429) return { skip: { url, code: 'rate_limited', detail: 'HTTP 429 da fonte' } };
    if (r.status < 200 || r.status >= 300) return { skip: { url, code: 'http_error', detail: String(r.status) } };
    const chal = detectChallenge({ status: r.status, headers: r.headers, html: r.body, text: stripHtml(r.body) });
    if (chal) { await this.pauseHost(source); return { skip: { url, code: 'challenge', detail: chal } }; }
    if (r.body.length > MAX_BODY_CHARS) return { skip: { url, code: 'body_too_large', detail: String(r.body.length) } };
    return { body: r.body };
  }

  /** Aviso ao observador (shadow). Nunca lança e nunca é aguardado: o coletor não depende dele. */
  private notifyDirect(e: DirectReadEvent, source: Source): void {
    // a sombra releria a página por outros provedores: nunca para os blogs com restrição
    if (!this.onDirectRead || isRestrictedBlog(source)) return;
    try { this.onDirectRead(e); } catch { /* medição não pode afetar a coleta */ }
  }

  /** Do corpo HTML ao Evidence (parse, saneamento, injeção em comentário, hash). `acesso`/`maxChars` só no caminho DP-31. */
  private toEvidence(source: Source, u: URL, body: string, hint: { title?: string; publishedAt?: string | null } | undefined, dp31 = false): { evidence?: Evidence; skip?: Skip } {
    const url = u.toString();
    const r = { body };
    const meta = parseHtml(r.body, u.toString());
    const san = sanitize(meta.bodyHtml);
    if (!san.text) return { skip: { url, code: 'empty_content', detail: '' } };
    const ph = placeholderSignals(san.text);
    if (isPlaceholder(ph)) return { skip: { url, code: 'placeholder_body', detail: `source=${source.id}; ${placeholderReason(ph)}` } };
    // A extração por parágrafos descarta comentários HTML: confere-os na página inteira (onde se esconde instrução para modelos).
    const comments = [...r.body.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]!).join('\n');
    const csan = comments ? sanitize(comments) : { suspicious: false, reasons: [] as string[] };
    if (csan.suspicious) { san.suspicious = true; san.reasons = [...new Set([...san.reasons, ...csan.reasons])]; }
    let canon: string;
    try { canon = canonicalUrl(meta.canonical ? new URL(meta.canonical, u).toString() : u.toString()); } catch { canon = canonicalUrl(u.toString()); }
    const hash = sha256(r.body);
    const fetchedAt = this.now().toISOString();
    const evidence: Evidence = {
      id: `ev_${hash.slice(0, 16)}`, sourceId: source.id, url: u.toString(), canonicalUrl: canon, fetchedAt,
      contentSha256: hash, title: meta.title || hint?.title || '', text: san.text,
      publishedAt: meta.publishedAt ?? hint?.publishedAt ?? null,
      suspicious: san.suspicious, suspiciousReasons: san.reasons,
      sourceTier: sourceTier(source.kind),
      ...(meta.links.length ? { outboundLinks: meta.links } : {}),
      ...(meta.image ? { imageUrl: meta.image } : {}),
      ...(dp31 ? { acesso: ACESSO_VIA_PROVEDOR } : {}),
    };
    if (dp31) evidence.text = capText(evidence.text, this.dp31MaxStoredChars);
    return { evidence };
  }

  /** Coleta o feed da fonte e cada item (limite configurável). */
  /**
   * `known`: URLs que a Fábrica já tem (matéria no banco). São puladas ANTES da leitura da página: não gastam o teto de leituras
   * por host (6 a 8 por hora) nem entram no `limit`, para que a rodada leia o que é NOVO no feed/sitemap.
   */
  async collectFeed(source: Source, limit = 20, known?: (url: string) => boolean): Promise<CollectResult> {
    requireFlag(this.flags, 'editorialCollector');
    const out: CollectResult = { evidences: [], skipped: [] };
    const el = eligibility(source);
    if (!el.ok) { out.skipped.push({ url: source.feedUrl ?? source.host, code: 'source_not_eligible', detail: el.reasons.join(',') }); return out; }
    const refused = this.notAllowed(source);
    if (refused) { out.skipped.push({ url: source.feedUrl ?? source.host, code: 'source_not_allowed', detail: refused }); return out; }
    if (source.acesso === ACESSO_VIA_PROVEDOR) return this.collectDp31(source, limit, known);
    if (!source.feedUrl) { out.skipped.push({ url: source.host, code: 'empty_content', detail: 'fonte sem feedUrl cadastrado' }); return out; }
    const f = await this.collectRaw(source, source.feedUrl);
    if (f.skip) { out.skipped.push(f.skip); return out; }
    const guard = new StopGuard();
    for (const it of skipKnown(parseFeed(f.body!), (i) => i.link, known, out).slice(0, limit)) {
      const r = await this.collectUrl(source, it.link, { title: it.title, publishedAt: it.publishedAt });
      if (r.evidence) { out.evidences.push(r.evidence); guard.note(undefined); }
      else if (r.skip) { out.skipped.push(r.skip); if (guard.note(r.skip)) break; }
    }
    return out;
  }

  /** ADR-007: sem serviço, ou com serviço de desbloqueio, a fonte via provedor não é lida. */
  private readerRefusal(url: string): Skip | undefined {
    if (!this.reader) return { url, code: 'reader_unavailable', detail: `fonte com acesso ${ACESSO_VIA_PROVEDOR} e nenhum serviço de leitura configurado` };
    if (this.reader.unlocks === true) return { url, code: 'reader_unavailable', detail: 'ADR-007: serviço com desbloqueio (CAPTCHA/proxy) não é usado' };
    return undefined;
  }

  /** robots.txt, janela de 24 h, espaçamento mínimo e leitura pelo serviço. Nunca repete, nunca tenta outro caminho. */
  private async readViaReader(source: Source, url: string): Promise<{ r?: ReaderResult; skip?: Skip }> {
    const refused = this.notAllowed(source);
    if (refused) return { skip: { url, code: 'source_not_allowed', detail: refused } };
    const refusal = this.readerRefusal(url);
    if (refusal || !this.reader) return { skip: refusal! };
    const host = source.host;
    let rules: ReturnType<typeof parseRobots> | null;
    try { rules = await this.robotsFor(source); } catch (e) { return { skip: { url, code: skipCodeOf(e), detail: e instanceof Error ? e.message : 'erro' } }; }
    // DP-127: o site barra a leitura direta do robots.txt (WAF/CDN contra IP de nuvem). Para fonte via provedor, lê o robots.txt pelo próprio
    // serviço; se nem assim, vale a conferência registrada no cadastro (verification.robots === 'permitido'). Proibição explícita continua valendo.
    if (!rules) rules = await this.robotsViaReader(source);
    if (!rules) return { skip: { url, code: 'robots_unavailable', detail: 'robots.txt indisponível (direto e pelo serviço); não coletar' } };
    const target = new URL(url);
    if (!isAllowedByRobots(rules, target.pathname + target.search)) return { skip: { url, code: 'robots_disallow', detail: target.pathname } };
    const delaySec = rules.crawlDelaySec ?? 0;
    if (delaySec > this.maxCrawlDelaySec) return { skip: { url, code: 'crawl_delay_excessive', detail: `Crawl-delay de ${delaySec}s excede o máximo de ${this.maxCrawlDelaySec}s` } };
    // Espera o intervalo desde a leitura anterior do host (de QUALQUER instância) e só então reserva a leitura no orçamento global.
    const slot = await this.readBudget.reserve(host, this.now().getTime(), this.dp31MaxPagesPerDay, 86_400_000, Math.max(this.dp31SpacingMs, delaySec * 1000));
    if (!slot.allowed) return { skip: { url, code: 'rate_limited', detail: `DP-31: limite de ${this.dp31MaxPagesPerDay} páginas por dia atingido para ${host} (${slot.used} nas últimas 24 h)` } };
    if (slot.waitMs > 0) await this.sleep(slot.waitMs);
    let r: ReaderResult;
    try { r = await this.reader.read(url); } catch (e) { return { skip: { url, code: 'http_error', detail: e instanceof Error ? e.message.slice(0, 160) : 'erro do serviço de leitura' } }; }
    if (r.quotaExhausted) return { skip: { url, code: 'reader_unavailable', detail: 'cota do serviço de leitura esgotada em todas as chaves' } };
    if (r.failedUrl) return { skip: { url, code: 'http_error', detail: 'reader_failed' } };
    if (r.status === 429) return { skip: { url, code: 'rate_limited', detail: `HTTP 429 (${this.reader.name})${r.retryAfterSec ? ` (Retry-After: ${r.retryAfterSec})` : ''}` } };
    if (r.status < 200 || r.status >= 300) return { skip: { url, code: 'http_error', detail: String(r.status) } };
    return { r };
  }

  /**
   * DP-127: robots.txt pelo serviço de leitura. 200 com texto (não HTML) = regras lidas; 404 = sem restrição; qualquer outra resposta cai na
   * conferência registrada no cadastro: só 'permitido' libera (regras vazias). Cache de 24 h por host (o serviço cobra por leitura).
   */
  private async robotsViaReader(source: Source): Promise<ReturnType<typeof parseRobots> | null> {
    if (!this.reader) return null;
    const cached = this.robotsViaReaderCache.get(source.host);
    if (cached && this.now().getTime() - cached.at < ROBOTS_TTL_MS) return cached.rules;
    let rules: ReturnType<typeof parseRobots> | null = null;
    try {
      const r = await this.reader.read(`https://${source.host}/robots.txt`);
      const body = r.body ?? '';
      if (!r.quotaExhausted && !r.failedUrl && r.status === 200 && body.trim() && !/<\s*(html|head|body|!doctype)/i.test(body.slice(0, 1000))
        && /(user-agent|disallow|allow|sitemap)\s*:/i.test(body)) rules = parseRobots(body, this.uaFor(source));
      else if (r.status === 404) rules = parseRobots('', this.uaFor(source));
    } catch { rules = null; }
    if (!rules && source.verification?.robots === 'permitido') rules = parseRobots('', this.uaFor(source));
    this.robotsViaReaderCache.set(source.host, { rules, at: this.now().getTime() });
    return rules;
  }

  /** Corpo do serviço → HTML mínimo (o serviço devolve texto/markdown): parágrafos escapados dentro de <article>. */
  private asHtml(r: ReaderResult): string {
    if (r.format !== 'text') return r.body;
    const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const paras = r.body.split(/\n{2,}/).map((x) => x.replace(/^#+\s*/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    return `<html><head><title>${esc((paras[0] ?? '').slice(0, 160))}</title></head><body><article>${paras.map((x) => `<p>${esc(x)}</p>`).join('')}</article></body></html>`;
  }

  /** DP-31 + ADR-007: respeita robots.txt; para em desafio/CAPTCHA, login/paywall, 429 e limites de ritmo. */
  private async collectUrlViaReader(source: Source, u: URL, hint?: { title?: string; publishedAt?: string | null }): Promise<{ evidence?: Evidence; skip?: Skip }> {
    const url = u.toString();
    const g = await this.readViaReader(source, url);
    if (g.skip) return { skip: g.skip };
    const html = this.asHtml(g.r!);
    if (html.length > MAX_BODY_CHARS) return { skip: { url, code: 'body_too_large', detail: String(html.length) } };
    const chal = detectChallenge({ status: g.r!.status, headers: {}, html, text: stripHtml(html) });
    if (chal) return { skip: { url, code: 'challenge', detail: chal, viaProvider: true } };
    const gate = detectGate({ status: g.r!.status, headers: {}, body: html });
    if (gate.gated) return { skip: { url, code: 'gated', detail: gate.reasons.join(',') } };
    return this.toEvidence(source, u, html, hint, true);
  }

  /** DP-31: descoberta por busca restrita ao domínio (discover) ou pelo feed lido pelo serviço; depois lê cada página, parando como na coleta normal. */
  private async collectDp31(source: Source, limit: number, known?: (url: string) => boolean): Promise<CollectResult> {
    const out: CollectResult = { evidences: [], skipped: [] };
    const refusal = this.readerRefusal(source.host);
    if (refusal || !this.reader) { out.skipped.push(refusal!); return out; }
    let items: Array<{ url: string; title?: string; publishedAt?: string | null }> = [];
    if (this.reader.discover && this.dp31DiscoverEveryMs > 0) {
      // DP-127: uma descoberta por fonte a cada intervalo (crédito do serviço). Fora da janela a rodada não busca nada, sem erro.
      const slot = await this.readBudget.reserve(`descoberta:${source.id}`, this.now().getTime(), 1, this.dp31DiscoverEveryMs, 0);
      if (!slot.allowed) return out;
    }
    if (this.reader.discover) {
      try { items = await this.reader.discover(source, limit); } catch (e) { out.skipped.push({ url: source.host, code: 'http_error', detail: e instanceof Error ? e.message.slice(0, 160) : 'erro na descoberta' }); return out; }
    } else if (source.feedUrl) {
      const f = await this.collectRaw(source, source.feedUrl);
      if (f.skip) { out.skipped.push(f.skip); return out; }
      items = parseFeed(f.body!).map((i) => ({ url: i.link, title: i.title, publishedAt: i.publishedAt }));
    }
    const guard = new StopGuard();
    for (const it of skipKnown(items, (i) => i.url, known, out).slice(0, limit)) {
      const r = await this.collectUrl(source, it.url, { ...(it.title ? { title: it.title } : {}), publishedAt: it.publishedAt ?? null });
      if (r.evidence) { out.evidences.push(r.evidence); guard.note(undefined); }
      else if (r.skip) { out.skipped.push(r.skip); if (guard.note(r.skip)) break; }
    }
    return out;
  }

  /**
   * Coleta por SITEMAP (fontes sem feed que declaram sitemap no robots.txt). Mesmas salvaguardas do feed: elegibilidade, robots,
   * host/pathPrefix, ritmo e parada em 429. Índice de sitemaps: abre só os 2 filhos de data mais recente. As páginas mais recentes
   * (lastmod) que casam com sitemapPathPrefix são coletadas até o limite.
   */
  async collectSitemap(source: Source, limit = 20, known?: (url: string) => boolean): Promise<CollectResult> {
    requireFlag(this.flags, 'editorialCollector');
    const out: CollectResult = { evidences: [], skipped: [] };
    const el = eligibility(source);
    if (!el.ok) { out.skipped.push({ url: source.sitemapUrl ?? source.host, code: 'source_not_eligible', detail: el.reasons.join(',') }); return out; }
    const refused = this.notAllowed(source);
    if (refused) { out.skipped.push({ url: source.sitemapUrl ?? source.host, code: 'source_not_allowed', detail: refused }); return out; }
    if (!source.sitemapUrl) { out.skipped.push({ url: source.host, code: 'empty_content', detail: 'fonte sem sitemapUrl cadastrado' }); return out; }
    // Sem prefixo de caminho verificado para a seção de notícias, o sitemap traria páginas quaisquer (produtos, institucional): não coletar.
    if (!source.sitemapPathPrefix) { out.skipped.push({ url: source.sitemapUrl, code: 'empty_content', detail: 'sitemap sem sitemapPathPrefix verificado (seção de notícias não identificada)' }); return out; }
    const prefix = source.sitemapPathPrefix;
    // http:// do PRÓPRIO host da fonte sobe para https:// (o gov.br serve o espelho http com <loc> corrompido: "http://www.gov.br/anachttps://…").
    // Só esse caso: outro host continua sendo recusado pelo SSRF/host; nada é reescrito além do esquema.
    let upgraded = 0;
    const toHttps = (loc: string): string => {
      try {
        const u = new URL(loc);
        if (u.protocol === 'http:' && u.hostname === source.host) { u.protocol = 'https:'; upgraded++; return u.toString(); }
      } catch { /* URL inválida: segue como veio e o SSRF recusa */ }
      return loc;
    };
    const sitemapUrl = toHttps(source.sitemapUrl);
    const top = await this.collectRaw(source, sitemapUrl);
    if (top.skip) { out.skipped.push(top.skip); return out; }
    const parsed = parseSitemap(top.body!);
    // Visibilidade (sitemap malformado não pode virar "0 matérias" em silêncio): cada sitemap lido (índice e cada filho) que descartou
    // entradas gera um aviso próprio, com contagem por motivo e amostra. O aviso NÃO para a coleta (não é hostilidade da fonte).
    const stats = { sitemaps: 1, blocos: parsed.blocos, descartadas: parsed.drops.total, foraDoPrefixo: 0, anexos: 0, duplicadas: 0, excluidas: 0 };
    // Padrões do cadastro (validados no SourceRegistry); um padrão que não compila nunca derruba a coleta: é ignorado.
    const exclude: RegExp[] = [];
    for (const p of source.sitemapPathExclude ?? []) { try { exclude.push(new RegExp(p)); } catch { /* ignorado */ } }
    const noteDrops = (url: string, p: ReturnType<typeof parseSitemap>) => {
      if (p.drops.total === 0) return;
      const mot = [p.drops.sem_loc ? `sem_loc ${p.drops.sem_loc}` : '', p.drops.loc_nao_http ? `loc_nao_http ${p.drops.loc_nao_http}` : '', p.drops.loc_url_embutida ? `loc_url_embutida ${p.drops.loc_url_embutida}` : ''].filter(Boolean).join(', ');
      out.skipped.push({ url, code: 'sitemap_entries_dropped', detail: `${p.drops.total} de ${p.blocos} entradas descartadas (${mot})${p.drops.amostra.length ? `; amostra: ${p.drops.amostra.map((a) => JSON.stringify(a)).join(' ')}` : ''}` });
    };
    noteDrops(sitemapUrl, parsed);
    // Grupos de páginas: o sitemap simples, ou cada filho do índice (para avisar o filho que não rende nenhuma página).
    const groups: Array<{ url: string; entries: SitemapEntry[]; blocos: number; descartadas: number; isChild: boolean }> = [];
    if (parsed.kind === 'index') {
      // Com lastmod no índice: os 2 filhos mais recentes. SEM lastmod (gov.br: sitemap1.xml.gz … sitemapN.xml.gz) a ordem dos filhos NÃO
      // é cronológica (matérias novas aparecem em qualquer filho): lê todos, até `sitemapMaxChildren` (cada filho é 1 requisição, sujeita
      // ao espaçamento e ao limite por hora do cadastro); índice maior que isso é recusado em vez de ser lido pela metade.
      const hasLastmod = parsed.entries.some((e) => e.lastmod);
      let children = parsed.entries;
      if (hasLastmod) children = [...parsed.entries].sort((a, b) => (b.lastmod ?? '').localeCompare(a.lastmod ?? '')).slice(0, 2);
      else if (children.length > this.sitemapMaxChildren) {
        out.skipped.push({ url: sitemapUrl, code: 'sitemap_index_too_large', detail: `índice com ${children.length} filhos e sem lastmod (máximo ${this.sitemapMaxChildren})` });
        return out;
      }
      for (const c of children) {
        const childUrl = toHttps(c.loc);
        const sub = await this.collectRaw(source, childUrl);
        if (sub.skip) { out.skipped.push(sub.skip); if (stopsCollection(sub.skip)) return out; continue; }
        const child = parseSitemap(sub.body!);
        stats.sitemaps++; stats.blocos += child.blocos; stats.descartadas += child.drops.total;
        noteDrops(childUrl, child);
        groups.push({ url: childUrl, entries: child.entries, blocos: child.blocos, descartadas: child.drops.total, isChild: true });
      }
    } else groups.push({ url: sitemapUrl, entries: parsed.entries, blocos: parsed.blocos, descartadas: parsed.drops.total, isChild: false });
    const seen = new Set<string>();
    const candidates: SitemapEntry[] = [];
    for (const g of groups) {
      const mine = { fora: 0, anexos: 0, duplicadas: 0, excluidas: 0, boas: 0 };
      for (const e0 of g.entries) {
        const loc = toHttps(e0.loc);
        let path: string;
        try { path = new URL(loc).pathname; } catch { stats.descartadas++; continue; }
        if (!path.startsWith(prefix)) { mine.fora++; stats.foraDoPrefixo++; continue; }
        if (NON_PAGE_EXT.test(path)) { mine.anexos++; stats.anexos++; continue; }
        if (exclude.some((r) => r.test(path))) { mine.excluidas++; stats.excluidas++; continue; }
        if (seen.has(loc)) { mine.duplicadas++; stats.duplicadas++; continue; }
        seen.add(loc); mine.boas++; candidates.push({ loc, lastmod: e0.lastmod });
      }
      // Filho que não rende nenhuma página (pode ser legítimo: filhos do gov.br misturam seções; ou defeito do sitemap): aviso com os números.
      if (g.isChild && mine.boas === 0) {
        out.skipped.push({ url: g.url, code: 'sitemap_child_no_items', detail: `0 páginas sob ${prefix}: ${g.blocos} entradas, ${g.descartadas} descartadas, ${mine.fora} fora do prefixo, ${mine.anexos} anexos, ${mine.duplicadas} duplicadas${mine.excluidas ? `, ${mine.excluidas} excluídas` : ''}` });
      }
    }
    if (upgraded > 0) out.skipped.push({ url: sitemapUrl, code: 'sitemap_http_upgraded', detail: `${upgraded} endereço(s) http:// do próprio host passaram para https://` });
    // Nenhuma página candidata: pode ser legítimo (sem notícia nova) ou sinal de sitemap quebrado/prefixo errado; o aviso traz os números.
    if (candidates.length === 0) {
      out.skipped.push({ url: sitemapUrl, code: 'sitemap_no_items', detail: `0 páginas sob ${prefix}: ${stats.sitemaps} sitemap(s), ${stats.blocos} entradas, ${stats.descartadas} descartadas, ${stats.foraDoPrefixo} fora do prefixo, ${stats.anexos} anexos, ${stats.duplicadas} duplicadas${stats.excluidas ? `, ${stats.excluidas} excluídas` : ''}` });
    }
    const chosen = skipKnown(candidates, (c) => c.loc, known, out)
      .sort((a, b) => (b.lastmod ?? '').localeCompare(a.lastmod ?? ''))
      .slice(0, Math.min(limit, this.sitemapMaxPagesPerRun));
    const guard = new StopGuard();
    for (const e of chosen) {
      const r = await this.collectUrl(source, e.loc, { publishedAt: e.lastmod });
      if (r.evidence) { out.evidences.push(r.evidence); guard.note(undefined); }
      else if (r.skip) { out.skipped.push(r.skip); if (guard.note(r.skip)) break; }
    }
    return out;
  }

  private async collectRaw(source: Source, url: string): Promise<{ body?: string; skip?: Skip }> {
    let u: URL;
    try { u = assertAllowedUrl(url, [source.host], source.pathPrefix); } catch (e) {
      return { skip: { url, code: 'url_rejected', detail: e instanceof UrlRejected ? e.code : 'invalid' } };
    }
    const refused = this.notAllowed(source);
    if (refused) return { skip: { url, code: 'source_not_allowed', detail: refused } };
    if (source.acesso === ACESSO_VIA_PROVEDOR) {
      const g = await this.readViaReader(source, url);
      if (g.skip) return { skip: g.skip };
      const chal = detectChallenge({ status: g.r!.status, headers: {}, html: g.r!.body, text: g.r!.body });
      return chal ? { skip: { url, code: 'challenge', detail: chal, viaProvider: true } } : { body: g.r!.body };
    }
    let rules: ReturnType<typeof parseRobots> | null;
    try { rules = await this.robotsFor(source); } catch (e) { return { skip: { url, code: skipCodeOf(e), detail: e instanceof Error ? e.message : 'erro' } }; }
    if (!rules) return { skip: { url, code: 'robots_unavailable', detail: 'robots.txt indisponível' } };
    if (!isAllowedByRobots(rules, u.pathname + u.search)) return { skip: { url, code: 'robots_disallow', detail: u.pathname } };
    try {
      let r = await this.safeGet(u.toString(), source);
      if (r.status === 429) return { skip: { url, code: 'rate_limited', detail: `HTTP 429 da fonte${r.headers['retry-after'] ? ` (Retry-After: ${r.headers['retry-after']})` : ''}` } };
      if (r.status !== 200) return { skip: { url, code: 'http_error', detail: String(r.status) } };
      // Sitemap .xml.gz: descomprime com teto ANTES de qualquer outra leitura do corpo (zip bomb → 'decompressed_too_large').
      if (r.bytes && isGzip(r.bytes)) {
        try { r = { ...r, body: await gunzipCapped(r.bytes, this.sitemapMaxDecompressedBytes) }; } catch (e) {
          if (e instanceof GzipError) return { skip: { url, code: e.code, detail: e.message } };
          throw e;
        }
      }
      const chal = detectChallenge({ status: r.status, headers: r.headers, html: r.body, text: stripHtml(r.body) });
      if (chal) { await this.pauseHost(source); return { skip: { url, code: 'challenge', detail: chal } }; }
      // Feed/sitemap em XML é só a lista de links: a palavra "paywall" ou "assinantes" no TEXTO de um item (ex.: matéria do Brazil Journal
      // sobre o paywall de um jornal) travava o feed inteiro. Cada página listada continua passando pelo detectGate em collectUrl;
      // corpo em HTML (página de login no lugar do feed) continua conferido aqui.
      if (!looksLikeXmlListing(r.body)) {
        const gate = detectGate(r);
        if (gate.gated) return { skip: { url, code: 'gated', detail: gate.reasons.join(',') } };
      }
      return { body: r.body };
    } catch (e) {
      return { skip: { url, code: skipCodeOf(e), detail: e instanceof Error ? e.message : 'erro' } };
    }
  }
}

/** Corpo é um feed (RSS/Atom/RDF) ou sitemap em XML, e não uma página HTML? Olha só o começo do documento (BOM, declaração XML e comentários ignorados). */
export function looksLikeXmlListing(body: string): boolean {
  const head = body.slice(0, 2000).replace(/^\uFEFF/, '').replace(/<\?xml[^>]*\?>/gi, '').replace(/<!--[\s\S]*?-->/g, '').trimStart();
  return /^<(rss|feed|rdf:RDF|urlset|sitemapindex)[\s>]/i.test(head);
}

/** Trecho curto (DP-31): corta no fim de frase quando dá, sem passar de `max` caracteres. */
export function capText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  if (end > max * 0.5) return cut.slice(0, end + 1);
  return cut.slice(0, Math.max(max - 1, 0)).trimEnd() + '…'; // a reticência ocupa 1 caractere: o total nunca passa de `max`
}

/** Evidência sem URL, data ou hash é rejeitada (ADR-007). */
export function validateEvidence(e: Partial<Evidence>): string[] {
  const errs: string[] = [];
  if (!e.url) errs.push('missing_url');
  if (!e.fetchedAt || Number.isNaN(Date.parse(e.fetchedAt))) errs.push('missing_date');
  if (!e.contentSha256 || !/^[0-9a-f]{64}$/.test(e.contentSha256)) errs.push('missing_hash');
  if (!e.sourceId) errs.push('missing_source');
  return errs;
}
