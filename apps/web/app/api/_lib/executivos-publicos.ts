// Cards públicos dos executivos do setor de fidelidade (DP-138; dono pediu em 16/12 que fiquem visíveis ao público, não só no Studio).
// Só sai o que a DP-138 liberou: nome, cargo e empresa atuais, segmento, foto padronizada e trajetória, mais matérias PUBLICADAS do portal e links de imprensa
// que citam a pessoa (arquivo curado, só diretores e CEOs dos programas).
// Nunca sai: sinal de troca de empresa (revisão interna), id de evidência, data de coleta interna além do mês. Cargo de fonte secundária vai
// marcado "a confirmar". Liga com a flag intelligencePessoas (J-01) e respeita a fila do titular (DP-38): pessoa removida some e dá 404.
import { careerSummary, getExecutiveCard, listExecutiveCards, relatedArticles, type CareerItem, type ExecutiveCard } from '@ln/intelligence';
import { intelDb } from './intelligence';
import { carregarEfeitos } from './intelligence/titular-publico';
import { cargoForaDoSetor } from './executivos-setor';
import { HttpError, json, type RouteFn } from './http';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ExecutivoPublico {
  id: string; nome: string; cargo: string | null; empresa: string | null; aConfirmar: boolean; segmento: string | null;
  foto: string | null; resumo: string | null; perfil: string | null; trajetoria: CareerItem[]; coletadoEm: string | null;
}
export interface NaImprensa { titulo: string; url: string; fonte: string; data: string | null }
export interface ExecutivoDetalhePublico extends ExecutivoPublico {
  noticias: { slug: string; titulo: string; publicadaEm: string | null; cita: 'pessoa' | 'empresa' }[];
  /** Matérias de outros veículos que citam a pessoa pelo nome (só diretores e CEOs dos programas; arquivo curado executivos-imprensa.v1.json). */
  imprensa: NaImprensa[];
}

interface ArquivoImprensa { pessoas: Record<string, NaImprensa[]> }
let imprensaCache: ArquivoImprensa | null = null;
async function naImprensa(perfil: string | null): Promise<NaImprensa[]> {
  if (!perfil) return [];
  imprensaCache ??= (await import('@ln/intelligence/data/executivos-imprensa.v1.json')).default as unknown as ArquivoImprensa;
  return (imprensaCache.pessoas[perfil] ?? []).filter((n) => /^https:\/\//.test(n.url)).slice(0, 5);
}

function publico(c: ExecutiveCard, nome = c.name): ExecutivoPublico {
  return {
    id: c.id, nome, cargo: c.title, empresa: c.organization, aConfirmar: c.certainty !== 'declared', segmento: c.segment,
    foto: c.photo, resumo: careerSummary(c.career), perfil: c.profileUrl, trajetoria: c.career, coletadoEm: c.collectedAt ? c.collectedAt.slice(0, 7) : null,
  };
}

export const listarExecutivosPublicos: RouteFn = async (_req, c) => {
  if (!c.deps.flags.intelligencePessoas) throw new HttpError(404, 'NOT_FOUND', 'Recurso não encontrado.');
  const q = (c.url.searchParams.get('q') ?? '').trim().slice(0, 100) || undefined;
  const segment = (c.url.searchParams.get('segmento') ?? '').trim().slice(0, 80) || undefined;
  const ef = await carregarEfeitos(c.deps.db);
  const items = (await listExecutiveCards(intelDb(c.deps.db), { q, segment }))
    .filter((x) => !ef.pessoaOculta(x.id) && !cargoForaDoSetor(x.title, x.organization))
    .map((x) => publico(x, ef.campo('pessoa', x.id, 'nome') ?? x.name));
  return json({ data: { items, total: items.length } });
};

export const lerExecutivoPublico: RouteFn = async (_req, c) => {
  if (!c.deps.flags.intelligencePessoas) throw new HttpError(404, 'NOT_FOUND', 'Recurso não encontrado.');
  const id = String(c.params.id ?? '');
  const ef = await carregarEfeitos(c.deps.db);
  if (!UUID.test(id) || ef.pessoaOculta(id)) throw new HttpError(404, 'NOT_FOUND', 'Executivo não encontrado.');
  const db = intelDb(c.deps.db);
  const card = await getExecutiveCard(db, id);
  if (!card) throw new HttpError(404, 'NOT_FOUND', 'Executivo não encontrado.');
  const noticias = (await relatedArticles(db, card.name, card.organization)).map((n) => ({ slug: n.slug, titulo: n.title, publicadaEm: n.publishedAt, cita: n.match }));
  const imprensa = await naImprensa(card.profileUrl);
  const body: ExecutivoDetalhePublico = { ...publico(card, ef.campo('pessoa', id, 'nome') ?? card.name), noticias, imprensa };
  return json({ data: body });
};
