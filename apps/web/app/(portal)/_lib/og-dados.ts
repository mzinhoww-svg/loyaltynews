// Imagem de compartilhamento das páginas de dados (spec seo_completo, R6): do dado da página para o texto do card. Só o que a página
// mostra, com data e ano por extenso: a imagem fica guardada nas redes e tem de continuar verdadeira depois que a situação muda.
import type { Metadata } from 'next';
import type { CampanhaPublica } from '@/lib/ln/campanhas';
import { ROTULO_TIPO, dataCurta, type ProgramaPublico } from '@/lib/ln/programas';
import { versaoOg, type DadosOg, type TipoOg } from '@/lib/og-pagina';
import type { ParDetalhe } from './campanhas';
import { eventWhere, isUpcoming, noon } from './events';
import type { ProgramaIndicador } from './programa-indicador';
import { OG_ALTURA, OG_LARGURA, type OgImagem } from './seo';
import { nomesDoPar } from './seo-textos';
import { SITE_NAME } from './site';
import type { EventItem } from './types';

const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const comMarca = (rotulo: string, marcas: (string | false | null | undefined)[]) => [rotulo, ...marcas.filter(Boolean)].join(' · ');

const SITUACAO_CAMPANHA: Record<CampanhaPublica['status'], string> = { ativa: 'Campanha ativa', proxima: 'Próxima campanha', encerrada: 'Campanha encerrada' };

export function ogDaCampanha(c: CampanhaPublica, exemplo = false): DadosOg {
  const encerrada = c.status === 'encerrada';
  const inicio = dataCurta(c.inicio);
  const fim = c.fim ? dataCurta(c.fim) : null;
  const periodo = fim ? (fim === inicio ? inicio : `De ${inicio} a ${fim}`) : `${encerrada ? 'Começou em' : 'A partir de'} ${inicio}`;
  // o bônus já é o número em destaque: sai do nome para não aparecer duas vezes
  const titulo = c.bonus !== null ? c.titulo.replace(/ com (?:até )?[\d.,]+% de bônus$/, '') : c.titulo;
  return {
    rotulo: comMarca(c.tipoRotulo, [c.patrocinador && 'Patrocinado', exemplo && 'Exemplo']),
    titulo,
    // destaque só para o que vale hoje: a que ainda vai começar também fica no contorno
    situacao: { texto: SITUACAO_CAMPANHA[c.status], viva: c.status === 'ativa' },
    numero: c.bonus !== null ? { antes: 'até', valor: pct(c.bonus), depois: encerrada ? 'de bônus, já encerrado' : 'de bônus' } : null,
    detalhe: periodo,
    secao: 'Campanhas',
  };
}

export function ogDoEvento(ev: EventItem, agora = new Date()): DadosOg {
  const [dia = '', mes = '', ano = ''] = dataCurta(noon(ev.startsAt)).split(' ');
  const inicio = `${dia} ${mes} ${ano}`;
  const fim = ev.endsAt ? dataCurta(noon(ev.endsAt)) : inicio;
  const terminou = ev.dateOnly ? !isUpcoming(ev, agora) : new Date(ev.endsAt ?? ev.startsAt) < agora;
  return {
    rotulo: comMarca('Evento', [ev.sponsored && 'Patrocinado', ev.mock && 'Exemplo']),
    titulo: ev.title,
    situacao: ev.status === 'cancelado' ? { texto: 'Evento cancelado', viva: false } : terminou ? { texto: 'Evento encerrado', viva: false } : null,
    numero: { valor: `${dia} ${mes}`, depois: fim === inicio ? `de ${ano}` : fim.endsWith(` ${ano}`) ? `a ${fim}` : `de ${ano} a ${fim}` },
    detalhe: eventWhere(ev),
    secao: 'Agenda',
  };
}

export function ogDoPar(d: ParDetalhe): DadosOg {
  const secao = 'Market Data';
  // chave técnica de outro tipo de campanha (compra, clube): a página mostra só o histórico, sem texto de transferência
  if (!d.slug) return { rotulo: 'Histórico de campanhas', titulo: d.rotulo, situacao: null, numero: null, detalhe: null, secao };
  const n = nomesDoPar(d);
  const base = { rotulo: 'Transferência de pontos', titulo: `${n.origem ?? 'Todos os parceiros'} para ${n.destino}`, secao };
  const vigente = d.campanhas.find((c) => c.situacao !== 'encerrada');
  if (vigente) {
    return {
      ...base,
      situacao: { texto: 'Bônus no ar', viva: true },
      numero: vigente.bonus !== null ? { antes: 'até', valor: pct(vigente.bonus), depois: 'de bônus' } : null,
      detalhe: vigente.ate ? `Válido até ${dataCurta(vigente.ate)}` : `Campanha vista em ${dataCurta(vigente.vistaEm)}`,
    };
  }
  const maior = d.resumo?.maximo12m ?? null;
  const ultima = d.campanhas[0];
  return {
    ...base,
    situacao: { texto: 'Sem bônus no ar', viva: false },
    numero: maior !== null ? { antes: 'até', valor: pct(maior), depois: 'maior bônus em 12\u00a0meses' } : null,
    detalhe: ultima ? `Última campanha vista em ${dataCurta(ultima.vistaEm)}` : null,
  };
}

export function ogDoPrograma(p: ProgramaPublico, exemplo = false): DadosOg {
  const n = p.parceiros.length;
  return {
    rotulo: comMarca('Programa de fidelidade', [exemplo && 'Exemplo']),
    titulo: p.nome,
    situacao: null,
    numero: n ? { valor: String(n), depois: n === 1 ? 'parceiro de transferência' : 'parceiros de transferência' } : null,
    detalhe: [ROTULO_TIPO[p.tipo], p.empresa].filter(Boolean).join(' · '),
    secao: 'Programas',
  };
}

export function ogDoIndicador(c: ProgramaIndicador): DadosOg {
  const noAr = [...c.comoDestino, ...c.comoOrigem].filter((p) => p.vigente);
  const bonus = noAr.map((p) => p.vigente!.bonus).filter((b): b is number => b !== null);
  const dia = dataCurta(c.d.atualizadoEm);
  return {
    rotulo: 'Bônus de transferência',
    titulo: c.nome,
    situacao: noAr.length ? { texto: 'Bônus no ar', viva: true } : { texto: 'Sem bônus no ar', viva: false },
    numero: bonus.length ? { antes: 'até', valor: pct(Math.max(...bonus)), depois: 'de bônus' } : null,
    // com a data: a contagem muda todo dia e a imagem fica guardada nas redes
    detalhe: noAr.length ? `${noAr.length} ${noAr.length === 1 ? 'transferência com bônus' : 'transferências com bônus'} em ${dia}` : `Situação em ${dia}`,
    secao: 'Market Data',
  };
}

/** Endereço da imagem da página; `v` muda com o que o card mostra (campanha que encerra ganha outro endereço). */
export function ogImagemDaPagina(tipo: TipoOg, slug: string, d: DadosOg): OgImagem {
  const numero = d.numero ? [d.numero.antes, d.numero.valor, d.numero.depois].filter(Boolean).join(' ') : null;
  return {
    url: `/og/${tipo}/${encodeURIComponent(slug)}?v=${versaoOg(d)}`, width: OG_LARGURA, height: OG_ALTURA,
    alt: [d.titulo, d.situacao?.texto, numero, d.detalhe].filter(Boolean).join('. '),
  };
}

/** `openGraph` e `twitter` da página. Sem título e descrição de propósito: o Next repete os da própria página. */
export function compartilhar(tipo: TipoOg, slug: string, path: string, d: DadosOg): Pick<Metadata, 'openGraph' | 'twitter'> {
  const imagem = ogImagemDaPagina(tipo, slug, d);
  return {
    openGraph: { type: 'website', siteName: SITE_NAME, locale: 'pt_BR', url: path, images: [imagem] },
    twitter: { card: 'summary_large_image', images: [{ url: imagem.url, alt: imagem.alt }] },
  };
}
