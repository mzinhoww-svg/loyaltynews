// Prévia do programa no Studio: o mesmo componente da página pública, com o conteúdo de trabalho (ainda não publicado).
import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, TituloTela } from '@ln/ui';
import { findModule } from '@/lib/studio/modules';
import { apiLn } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { fotoPublica, type Bloco, type FontePublica } from '@/lib/ln/programas';
import { PaginaPrograma } from '@/app/(portal)/programas/_components/PaginaPrograma';
import { requireModule } from '../../../../_lib/guard';
import { SemBanco } from '../../../../_components/SemBanco';

export const metadata: Metadata = { title: 'Prévia do programa', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function PreviaProgramaPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule(findModule('programas')!);
  const { id } = await params;
  const r = await apiLn.programas.obter(id);
  if (naoConfigurado(r)) return <div data-estilo="ln"><TituloTela titulo="Prévia" /><SemBanco modulo="A base de programas" /></div>;
  if (ehErro(r)) return <div data-estilo="ln"><TituloTela titulo="Prévia" /><EstadoErro href="/studio/programas">{mensagemErro(r)}</EstadoErro></div>;
  const d = r.body.data;
  const m = d.marcas.find((x) => x.id === d.brandId);
  const fontes: Partial<Record<Bloco, FontePublica[]>> = {};
  for (const [b, l] of Object.entries(d.fontes)) fontes[b as Bloco] = (l ?? []).map(({ url, titulo, verificadoEm }) => ({ url, titulo, verificadoEm }));
  const agora = new Date().toISOString();
  const p = fotoPublica({ ...d.conteudo, slug: d.slug }, {
    marca: m ? { slug: m.slug, nome: m.nome, logo: m.logo, logoNegativo: null } : null,
    parceiros: d.conteudo.transferPartners.map((pid) => ({ slug: null, nome: d.programas.find((x) => x.id === pid)?.nome ?? 'Programa removido' })),
    fontes,
    verificadoEm: d.verificadoEm ?? d.atualizadoEm ?? agora,
    publicadoEm: agora,
  });
  const mudancas = d.mudancas.map((x) => ({ data: x.data, categoria: x.categoria, resumo: x.resumo, fonte: x.fonte, noticiaId: x.noticiaId }));
  return (
    <div data-estilo="ln" className="lnk-tela">
      <div className="lnk-fontes" role="note">
        <p className="lnk-fontes__titulo">Prévia do conteúdo: os mesmos blocos e textos da página do portal</p>
        <p className="lnk-ajuda" style={{ margin: 0 }}>Conteúdo de trabalho, ainda não publicado.{d.semFonte.length ? ' Blocos sem fonte oficial não podem ir ao ar.' : ''}</p>
        <div><BotaoLink href={`/studio/programas/${d.id}`} variante="quieto" icone="arrow-left">Voltar à edição</BotaoLink></div>
      </div>
      <PaginaPrograma p={p} mudancas={mudancas} noticias={[]} exemplo={d.exemplo} linkPrograma={() => '#'} />
    </div>
  );
}
