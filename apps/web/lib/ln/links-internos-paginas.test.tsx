import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Article, ArticleRef, PortalSource } from '../../app/(portal)/_lib/types';
import { esquecerCache } from '../cache-leitura';
import { resetRuntimeFlagsForTest } from '../runtime-flags';

// R3 na página renderizada: blocos novos, sem bloco vazio, e a regra antiga quando o acervo falha.
const estado = vi.hoisted(() => ({ fonte: null as unknown }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); }, permanentRedirect: (u: string) => { throw new Error(`REDIRECT ${u}`); }, usePathname: () => '/', useRouter: () => ({}) }));
vi.mock('../../app/(portal)/_lib/source', () => ({ getSource: () => estado.fonte, isMockSource: () => true }));
// o require condicional dos exemplos só resolve no bundle do Next
vi.mock('../../app/(portal)/_lib/programas', async (o) => {
  const ex = await vi.importActual<typeof import('../../app/(portal)/_lib/fixtures/programas.mock')>('../../app/(portal)/_lib/fixtures/programas.mock');
  return { ...(await o<object>()), programasDeExemplo: () => false, lerListaProgramas: async () => ex.listaExemplo(), lerDetalhePrograma: async (s: string) => ex.detalheExemplo(s) };
});
// componentes assíncronos do entorno (lateral e anúncio) não entram no renderToStaticMarkup
vi.mock('../../app/(portal)/_components/Sidebar', () => ({ WithSidebar: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../app/(portal)/_components/ui', async (o) => ({ ...(await o<object>()), AdSlot: () => null }));

const { mockSource } = await import('../../app/(portal)/_lib/fixtures/portal.mock');
const { listaExemplo } = await import('../../app/(portal)/_lib/fixtures/campanhas.mock');
const { default: Materia } = await import('../../app/(portal)/noticia/[slug]/page');
const { default: Evento } = await import('../../app/(portal)/agenda/[slug]/page');
const { default: Campanha } = await import('../../app/(portal)/campanhas/[slug]/page');
const { default: Programa } = await import('../../app/(portal)/programas/[slug]/page');
const { lerLinksDaMateria, materiasDoPrograma } = await import('../../app/(portal)/_lib/acervo');

const html = async (Pagina: (p: { params: Promise<{ slug: string }> }) => Promise<ReactElement>, slug: string) => renderToStaticMarkup(await Pagina({ params: Promise.resolve({ slug }) }));
const bloco = (h: string, id: string) => new RegExp(`<section[^>]*id="${id}".*?</section>`, 's').exec(h)?.[0] ?? '';
const destinos = (h: string, prefixo: string) => [...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!).filter((x) => x.startsWith(prefixo));

const materia = (i: number, extra: Partial<Article> = {}): Article => ({
  slug: `m-${i}`, title: `Matéria ${i}`, summary: 'Resumo.', editoriaSlug: 'pontos', contentType: 'noticia', authorLabel: 'Redação Loyalty News', publishedAt: `2026-12-${String(i).padStart(2, '0')}T12:00:00Z`,
  readingMinutes: 1, body: [{ type: 'paragraph', text: 'Texto.' }], sources: [], corrections: [], tags: [], ...extra,
});
function fonte(materias: Article[], extra: Partial<PortalSource> = {}): PortalSource {
  return {
    ...mockSource,
    getArticle: async (s) => ({ article: materias.find((m) => m.slug === s) ?? null }),
    getRelated: async (a, n = 3) => materias.filter((m) => m.slug !== a.slug).slice(0, n),
    listAcervo: async () => materias as ArticleRef[],
    getCards: async (ss) => ss.flatMap((s) => materias.find((m) => m.slug === s) ?? []),
    ...extra,
  };
}

beforeEach(() => { esquecerCache(); resetRuntimeFlagsForTest(); vi.stubEnv('APP_ENV', 'production'); estado.fonte = mockSource; });
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); resetRuntimeFlagsForTest(); esquecerCache(); });

describe('matéria', () => {
  const dez = Array.from({ length: 10 }, (_, i) => materia(i + 1));

  it('cartões, mais desta editoria, anterior e próxima, sem repetir', async () => {
    estado.fonte = fonte(dez);
    const h = await html(Materia, 'm-5');
    const tudo = destinos(h, '/noticia/');
    expect(destinos(bloco(h, 'continue-lendo'), '/noticia/')).toHaveLength(3);
    expect(destinos(bloco(h, 'mais-materias'), '/noticia/')).toEqual(['/noticia/m-3', '/noticia/m-2']);
    expect(h).toContain('Mais desta editoria');
    expect(h).toMatch(/Matéria anterior<\/span>Matéria 4/);
    expect(h).toMatch(/Próxima matéria<\/span>Matéria 6/);
    expect(new Set(tudo).size).toBe(tudo.length);
    expect(tudo).not.toContain('/noticia/m-5');
  });

  it('lista com matéria de outra editoria muda o título; patrocinada leva o rótulo', async () => {
    estado.fonte = fonte([materia(1), materia(2, { editoriaSlug: 'travel', sponsored: true }), materia(3, { editoriaSlug: 'travel' })]);
    const h = await html(Materia, 'm-1');
    expect(h).toContain('Leia também');
    expect(h).not.toContain('Mais desta editoria');
    expect(bloco(h, 'mais-materias')).toMatch(/Patrocinado<\/span>.*Matéria 2/s);
    expect(h).not.toContain('id="continue-lendo"');
  });

  it('única matéria: nenhum bloco vazio', async () => {
    estado.fonte = fonte([materia(1)]);
    const h = await html(Materia, 'm-1');
    for (const t of ['id="continue-lendo"', 'id="mais-materias"', 'pt-vizinhas', 'Mais de ']) expect(h).not.toContain(t);
  });

  it('acervo fora do ar: só as relacionadas de antes', async () => {
    estado.fonte = fonte(dez, { listAcervo: async () => null });
    const h = await html(Materia, 'm-5');
    expect(destinos(bloco(h, 'continue-lendo'), '/noticia/')).toEqual(['/noticia/m-1', '/noticia/m-2', '/noticia/m-3']);
    expect(h).not.toContain('id="mais-materias"');
    expect(h).not.toContain('pt-vizinhas');
  });

  it('cartões fora do ar: relacionadas de antes, sem repetir as da lista', async () => {
    estado.fonte = fonte(dez, { getCards: async () => null });
    const tudo = destinos(await html(Materia, 'm-5'), '/noticia/');
    expect(tudo).toContain('/noticia/m-1');
    expect(new Set(tudo).size).toBe(tudo.length);
  });

  it('despublicada some em até 60 s, mesmo escolhida antes; falha não é guardada', async () => {
    vi.stubEnv('LN_CACHE_LEITURA', 'on');
    vi.useFakeTimers({ now: Date.parse('2026-12-20T12:00:00Z') });
    let noAr = dez;
    let falha = true;
    const leituras = vi.fn(async () => (falha ? null : (noAr as ArticleRef[])));
    estado.fonte = { ...fonte(dez), listAcervo: leituras };
    const slugs = async () => { const l = await lerLinksDaMateria(dez[4]!); return [...l.relacionadas, ...l.mais, l.anterior, l.proxima].flatMap((x) => x?.slug ?? []); };
    expect((await lerLinksDaMateria(dez[4]!)).mais).toEqual([]);
    falha = false;
    const antes = await slugs();
    await slugs();
    expect(leituras).toHaveBeenCalledTimes(2);
    noAr = dez.filter((m) => m.slug === 'm-5' || !antes.includes(m.slug));
    vi.advanceTimersByTime(60_000);
    expect((await slugs()).filter((s) => antes.includes(s))).toEqual([]);
  });
});

describe('evento, campanha e programa', () => {
  it('evento: outros eventos e as matérias que citam o evento', async () => {
    const eventos = (await mockSource.listEvents()).items;
    const base = eventos[0]!;
    const agenda = ['Fitur 2027', 'ITB Berlin 2027', 'Festuris 2027'].map((title, i) => ({ ...base, slug: `e-${i}`, title, startsAt: `2027-0${i + 1}-10` }));
    estado.fonte = fonte([materia(1, { title: 'Fitur terá pavilhão novo' }), materia(2)], { listEvents: async () => ({ items: agenda }), getEvent: async (s) => ({ event: agenda.find((e) => e.slug === s) ?? null }) });
    const h = await html(Evento, 'e-0');
    expect(destinos(bloco(h, 'outros-eventos'), '/agenda/')).toEqual(['/agenda/e-1', '/agenda/e-2']);
    expect(destinos(bloco(h, 'materias-do-evento'), '/noticia/')).toEqual(['/noticia/m-1']);
    estado.fonte = fonte([], { listEvents: async () => ({ items: [], unavailable: true }), getEvent: async () => ({ event: agenda[0]! }) });
    const sem = await html(Evento, 'e-0');
    expect(sem).not.toContain('Outros eventos');
    expect(sem).not.toContain('Leia também');
  });

  it('campanha: bloco "Outras campanhas" sem repetir o histórico', async () => {
    const { campanhas } = listaExemplo();
    const c = campanhas[0]!;
    const h = await html(Campanha, c.slug);
    expect(h).toContain('Outras campanhas');
    const links = destinos(h, '/campanhas/exemplo-');
    expect(new Set(links).size).toBe(links.length);
    expect(links).not.toContain(`/campanhas/${c.slug}`);
  });

  it('programa: matérias que o citam e outros programas', async () => {
    estado.fonte = fonte([materia(1, { title: 'Voar Mais muda regras' }), materia(2)]);
    expect((await materiasDoPrograma('voar-mais-exemplo')).map((m) => m.slug)).toEqual(['m-1']);
    const h = await html(Programa, 'voar-mais-exemplo');
    expect(destinos(h, '/noticia/')).toEqual(['/noticia/m-1']);
    const links = destinos(h, '/programas/');
    expect(new Set(links).size).toBe(links.length);
    expect(links).not.toContain('/programas/voar-mais-exemplo');
  });
});
