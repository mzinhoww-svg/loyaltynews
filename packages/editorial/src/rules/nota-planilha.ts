// Planilha da recuperação de barradas (pedido do proprietário, 17/12/2026: "a lista de tudo, com coluna de aprovados ou não para eu
// validar"). CSV com ";" e BOM (abre direto no Excel em português). A coluna "Sua decisão" volta pelo botão de subir planilha:
// aprovar (ou sim), recusar (ou não), monitorar; em branco não muda nada.
import { EDITORIAS } from '@ln/contracts';

export interface LinhaPlanilhaReav {
  articleId: string; nota: number; faixa: string; proposta: string; editoria: string; secundarias: string; motivoOriginal: string;
  titulo: string; url: string; fonte: string; publicadoNaFonte: string | null; provisoria: boolean; antiga: boolean;
  justificativa: string; oportunidade: string; empresas: string; decisao: string | null;
}

export const COLUNA_ID = 'ID';
export const COLUNA_DECISAO = 'Sua decisão (aprovar, recusar ou monitorar)';
const CABECALHO = [COLUNA_ID, 'Nota', 'Faixa', 'Sistema aprova?', COLUNA_DECISAO, 'Decisão já registrada', 'Título', 'Link', 'Fonte', 'Publicada na fonte',
  'Por que foi barrada', 'Editoria', 'Editorias secundárias', 'Tipo', 'Empresas', 'Só trecho (provisória)', 'Mais de 7 dias', 'Justificativa da nota'];

const SISTEMA: Record<string, string> = { reentrada: 'sim', revisao: 'revisar', monitorar: 'não (monitorar)', descartar: 'não' };
const FAIXA: Record<string, string> = { alta: 'alta (85+)', relevante: 'relevante (70–84)', monitoramento: 'monitoramento (40–69)', descarte: 'descarte (0–39)' };
const MOTIVO: Record<string, string> = { outro: 'outros', antiga: 'antiga (mais de 7 dias)', fora_do_tema: 'fora do tema', sem_ancora: 'blog sem fonte oficial', triagem_recusou: 'recusada na triagem', duplicata: 'duplicata', falha_tecnica: 'falha técnica' };
const DECISAO: Record<string, string> = { aprovar: 'aprovada', recusar: 'recusada', monitorar: 'monitorar', reentrou: 'voltou à Fábrica', reentrada_falhou: 'reentrada falhou' };
const nomeEd = (s: string) => EDITORIAS.find((e) => e.slug === s)?.nome ?? s;

/** Célula CSV: aspas quando precisa; fórmula neutralizada (=, +, -, @ no início viram texto). */
function celula(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function planilhaReavaliacaoCsv(linhas: readonly LinhaPlanilhaReav[]): string {
  const out = [CABECALHO.map(celula).join(';')];
  for (const l of linhas) {
    out.push([
      l.articleId, l.nota, FAIXA[l.faixa] ?? l.faixa, SISTEMA[l.proposta] ?? l.proposta, '', l.decisao ? (DECISAO[l.decisao] ?? l.decisao) : '',
      l.titulo, l.url, l.fonte, l.publicadoNaFonte ? l.publicadoNaFonte.slice(0, 10) : '', MOTIVO[l.motivoOriginal] ?? l.motivoOriginal,
      nomeEd(l.editoria), l.secundarias.split(', ').filter(Boolean).map(nomeEd).join(', '), l.oportunidade.replace(/_/g, ' '), l.empresas,
      l.provisoria ? 'sim' : 'não', l.antiga ? 'sim' : 'não', l.justificativa,
    ].map(celula).join(';'));
  }
  return `\uFEFF${out.join('\r\n')}\r\n`;
}

/** Lê CSV (";" ou ","; aspas duplas) em linhas de células. */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, '');
  const primeira = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = (primeira.match(/;/g) ?? []).length >= (primeira.match(/,/g) ?? []).length ? ';' : ',';
  const linhas: string[][] = []; let linha: string[] = []; let cel = ''; let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (aspas) {
      if (c === '"') { if (t[i + 1] === '"') { cel += '"'; i++; } else aspas = false; } else cel += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(cel); cel = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; linha.push(cel); linhas.push(linha); linha = []; cel = ''; }
    else cel += c;
  }
  if (cel !== '' || linha.length) { linha.push(cel); linhas.push(linha); }
  return linhas.filter((l) => l.some((x) => x.trim() !== ''));
}

export type DecisaoPlanilha = 'aprovar' | 'recusar' | 'monitorar';
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function decisaoDaCelula(v: string): DecisaoPlanilha | null | 'invalida' {
  const s = semAcento(v);
  if (!s) return null;
  if (['aprovar', 'aprovada', 'aprovado', 'sim', 's', 'ok', 'x'].includes(s)) return 'aprovar';
  if (['recusar', 'recusada', 'recusado', 'nao', 'n'].includes(s)) return 'recusar';
  if (['monitorar', 'monitora', 'monitoramento', 'talvez'].includes(s)) return 'monitorar';
  return 'invalida';
}

/** Decisões da planilha preenchida, agrupadas; ids repetidos ficam com a última linha. */
export function decisoesDaPlanilha(texto: string): { porDecisao: Record<DecisaoPlanilha, string[]>; invalidas: number; erro?: string } {
  const linhas = lerCsv(texto);
  const cab = (linhas[0] ?? []).map((h) => semAcento(h));
  const iId = cab.indexOf(semAcento(COLUNA_ID));
  const iDec = cab.findIndex((h) => h.startsWith('sua decisao'));
  const vazio = { porDecisao: { aprovar: [], recusar: [], monitorar: [] }, invalidas: 0 };
  if (iId < 0 || iDec < 0) return { ...vazio, erro: `A planilha precisa das colunas "${COLUNA_ID}" e "${COLUNA_DECISAO}" (use a planilha baixada aqui).` };
  const mapa = new Map<string, DecisaoPlanilha>(); let invalidas = 0;
  for (const l of linhas.slice(1)) {
    const id = (l[iId] ?? '').trim(); if (!id) continue;
    const d = decisaoDaCelula(l[iDec] ?? '');
    if (d === 'invalida') { invalidas++; continue; }
    if (d) mapa.set(id, d);
  }
  const porDecisao: Record<DecisaoPlanilha, string[]> = { aprovar: [], recusar: [], monitorar: [] };
  for (const [id, d] of mapa) porDecisao[d].push(id);
  return { porDecisao, invalidas };
}

// ---------- planilha operacional da régua 2.0 (PROMPT MASTER de 17/12/2026, item 3) ----------
// Uma linha por registro reavaliado, com os campos originais preservados e as colunas novas em campos independentes.
// "ID" e "Sua decisão" mantêm os nomes da planilha 1.0: a mesma planilha volta pelo botão de subir do Studio.
export interface LinhaOperacional {
  articleId: string; decisaoRecomendada: string; nota: number; prioridade: string; decisaoRegistrada: string | null;
  titulo: string; url: string; fonte: string; publicadoNaFonte: string | null; processadoEm: string;
  editoria: string; secundarias: string; tipo: string; justificativa: string; motivoOriginal: string;
  deveSerRecuperada: boolean; validacaoOficial: boolean; potencial: string; gatesReprovados: string;
  notaAnterior: number | null; atualidade: string; confianca: string; risco: string;
  statusArtigo: string; slug: string | null; publicadoEm: string | null; empresas: string; provisoria: boolean;
}

const CAB_OPERACIONAL = [COLUNA_ID, 'Decisão recomendada pelo novo modelo', 'Nova pontuação editorial', 'Prioridade de publicação', COLUNA_DECISAO,
  'Decisão já registrada', 'Título', 'URL da fonte', 'Fonte original', 'Data original de publicação', 'Data de atualização da fonte', 'Data de processamento',
  'Editoria principal corrigida', 'Editorias secundárias', 'Tipo de conteúdo', 'Justificativa da decisão', 'Motivo original do bloqueio', 'Deve ser recuperada',
  'Necessita validação em fonte oficial', 'Potencial de pauta ou análise', 'Status de verificação', 'Score anterior', 'Diferença de score',
  'Categoria de atualidade', 'Confiança da classificação', 'Risco editorial', 'Status da produção', 'Status de publicação', 'ID da matéria publicada',
  'Link publicado', 'Data no Loyalty News', 'Modelo utilizado', 'Custo estimado de processamento', 'Empresas', 'Só trecho (provisória)'];

const PRIORIDADE: Record<string, string> = { P0: 'P0 — Publicação imediata', P1: 'P1 — Alta prioridade', P2: 'P2 — Monitoramento estratégico', P3: 'P3 — Baixa prioridade', P4: 'P4 — Descartar' };
const PUBLICADA = new Set(['publicado', 'corrigido']);

export function planilhaOperacionalCsv(linhas: readonly LinhaOperacional[], siteUrl = 'https://www.loyaltynews.com.br'): string {
  const out = [CAB_OPERACIONAL.map(celula).join(';')];
  for (const l of linhas) {
    const publicada = PUBLICADA.has(l.statusArtigo);
    const producao = l.decisaoRegistrada === 'reentrou' ? 'voltou à Fábrica' : l.decisaoRegistrada === 'reentrada_falhou' ? 'reentrada falhou' : publicada ? 'produzida' : 'não produzida';
    out.push([
      l.articleId, l.decisaoRecomendada, l.nota, PRIORIDADE[l.prioridade] ?? l.prioridade, '', l.decisaoRegistrada ? (DECISAO[l.decisaoRegistrada] ?? l.decisaoRegistrada) : '',
      l.titulo, l.url, l.fonte, l.publicadoNaFonte ? l.publicadoNaFonte.slice(0, 10) : '', '', l.processadoEm.slice(0, 16).replace('T', ' '),
      nomeEd(l.editoria), l.secundarias.split(', ').filter(Boolean).map(nomeEd).join(', '), l.tipo, l.justificativa, MOTIVO[l.motivoOriginal] ?? l.motivoOriginal,
      l.deveSerRecuperada ? 'sim' : 'não', l.validacaoOficial ? 'sim' : 'não', l.potencial, l.gatesReprovados ? `reprovado: ${l.gatesReprovados}` : '7 de 7 gates',
      l.notaAnterior ?? '', l.notaAnterior === null ? '' : l.nota - l.notaAnterior, l.atualidade, l.confianca, l.risco, producao,
      publicada ? 'publicada' : l.statusArtigo === 'aprovado' ? 'aprovada, aguardando' : 'não publicada', publicada ? l.articleId : '',
      publicada && l.slug ? `${siteUrl}/noticia/${l.slug}` : '', publicada && l.publicadoEm ? l.publicadoEm.slice(0, 10) : '',
      'régua determinística 2.0 (sem modelo)', 'US$ 0,00', l.empresas, l.provisoria ? 'sim' : 'não',
    ].map(celula).join(';'));
  }
  return `\uFEFF${out.join('\r\n')}\r\n`;
}
