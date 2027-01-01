import { estudosNoAr, guiasNoAr } from '@/conteudo';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { listarArtigos } from '@/lib/blog/leitura';
import { lerCampanhas } from '../_lib/campanhas';
import { campanhasDeExemplo, campanhasLigadas } from '../_lib/campanhas-ln';
import { EDITORIAS } from '../_lib/editorias';
import { indexingBlocked } from '../_lib/indexing';
import { nomesDoPar, paresNoIndice, tituloDoPar } from '../_lib/seo-textos';
import { lerListaProgramas, programasDeExemplo } from '../_lib/programas';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '../_lib/site';
import { getSource } from '../_lib/source';

export const dynamic = 'force-dynamic';

const linha = (nome: string, path: string, nota?: string) => `- [${nome.replace(/[[\]\r\n]+/g, ' ')}](${SITE_URL}${path})${nota ? `: ${nota.replace(/\s+/g, ' ')}` : ''}`;
const secao = (titulo: string, linhas: string[]) => (linhas.length ? [`## ${titulo}`, '', ...linhas, ''] : []);

/** /llms.txt: mapa do site em texto para assistentes de busca. Mesmo bloqueio do robots: fora do índice, não existe. */
export async function GET() {
  if (indexingBlocked() || (await getSource().getSiteConfig())?.seo?.noindex === true) {
    return new Response('Não encontrado\n', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  const [programas, mercado, blog] = await Promise.all([programasDeExemplo() ? null : lerListaProgramas(), campanhasPublicasAtivas() ? lerCampanhas() : null, listarArtigos()]);
  const texto = [
    `# ${SITE_NAME}`, '', `> ${SITE_DESCRIPTION}`, '',
    ...secao('Notícias', [linha('Últimas notícias', '/noticias'), ...EDITORIAS.map((e) => linha(e.name, `/editoria/${e.slug}`, e.description))]),
    ...secao('Guias', guiasNoAr().map((g) => linha(g.titulo, `/guias/${g.slug}`, g.descricao))),
    ...secao('Estudos com dados próprios', estudosNoAr().map((e) => linha(e.titulo, `/estudos/${e.slug}`, e.descricao))),
    ...secao('Blog', (blog ?? []).map((a) => linha(a.title, `/blog/${a.slug}`, a.metaDescription))),
    ...secao('Dados e campanhas', [
      ...(campanhasLigadas() && !campanhasDeExemplo() ? [linha('Campanhas de pontos e milhas', '/campanhas', 'ativas, próximas e histórico, com a fonte de cada uma')] : []),
      ...(mercado ? [linha('Bônus de transferência', '/indicadores/transferencias', 'bônus de agora e dos últimos 12 meses por par de programas'), linha('Como lemos os dados', '/indicadores/metodologia')] : []),
      linha('Agenda de eventos', '/agenda'),
    ]),
    ...secao('Bônus de transferência por par', paresNoIndice(mercado?.pares ?? []).map((p) => linha(tituloDoPar(nomesDoPar(p)), `/indicadores/transferencias/${p.slug}`))),
    ...secao('Programas de fidelidade', (programas?.programas ?? []).map((p) => linha(p.nome, `/programas/${p.slug}`))),
    ...secao('Sobre o site', [linha('Sobre', '/sobre'), linha('Política editorial', '/politica-editorial'), linha('Correções', '/correcoes'), linha('Imprensa', '/imprensa', 'números para citar, regra de citação e logotipo'), linha('Contato', '/contato')]),
  ].join('\n');
  return new Response(texto, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
