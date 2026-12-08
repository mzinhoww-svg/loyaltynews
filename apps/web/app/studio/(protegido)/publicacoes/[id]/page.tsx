import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { PAPEIS_DESPUBLICAR } from '@/lib/studio/cms/despublicar';
import { ROTULO_ORIGEM, dataHora, linhaDoTempo, linkSeguro, podeDespublicar } from '@/lib/studio/publicacoes-view';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { SemBanco } from '../../../_components/SemBanco';
import { Seta } from '../../../_components/Seta';
import { Recarregar } from '../../../_components/Recarregar';
import { StatusArtigo } from '../../../_components/StatusArtigo';
import { Despublicar } from '../../cms/[id]/Despublicar';
import { despublicarPublicacaoAction } from '../actions';

export const metadata: Metadata = { title: 'Publicação' };
export const dynamic = 'force-dynamic';

export default async function PublicacaoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string; despublicar?: string }> }) {
  const { session } = await requireModule(findModule('publicacoes')!);
  const { id } = await params;
  const b = await searchParams;
  const r = await api.publicacoes.obter(id);
  if (r.status === 404) notFound();
  const voltar = (
    <p>
      <Link href="/studio/publicacoes">
        <Seta direcao="esquerda" /> Voltar às publicações
      </Link>
    </p>
  );
  if (naoConfigurado(r)) return (<><h1>Publicação</h1>{voltar}<SemBanco modulo="O módulo Publicações" /></>);
  if (ehErro(r)) {
    return (
      <>
        <h1>Publicação</h1>
        {voltar}
        <div className="st-alert err" role="alert">
          {mensagemErro(r)}
          <Recarregar />
        </div>
      </>
    );
  }
  const h = r.body.data;
  const p = h.publicacao;
  const link = linkSeguro(p.linkCanonico);
  const eventos = linhaDoTempo(h);
  const chefia = checkAccess(session, PAPEIS_DESPUBLICAR).ok;
  const pagina = `/studio/publicacoes/${encodeURIComponent(p.id)}`;
  return (
    <>
      <h1>{p.titulo}</h1>
      {voltar}
      <Flash tipo={b.tipo} aviso={b.aviso} />
      <section className="st-card" aria-label="Dados da publicação" data-publicacao={p.id}>
        <table className="st-table">
          <tbody>
            <tr>
              <th scope="row">Estado</th>
              <td><StatusArtigo status={p.status} /></td>
            </tr>
            <tr>
              <th scope="row">Origem</th>
              <td data-origem={p.origem}>{ROTULO_ORIGEM[p.origem]}</td>
            </tr>
            <tr>
              <th scope="row">Editoria</th>
              <td>{p.editoria}</td>
            </tr>
            <tr>
              <th scope="row">Publicada em</th>
              <td>{dataHora(p.publicadoEm)}</td>
            </tr>
            <tr>
              <th scope="row">Fonte</th>
              <td>{p.fonte ? (
            <a href={p.fonte.url} rel="noopener noreferrer" target="_blank">
              {p.fonte.nome}
            </a>
          ) : (
            <span className="st-hint">sem fonte nomeada</span>
          )}</td>
            </tr>
            <tr>
              <th scope="row">Link canônico</th>
              <td>{link ? (
            <a href={link} rel="noopener noreferrer" target="_blank" data-link-canonico>
              {link}
            </a>
          ) : (
            <code>/noticia/{p.slug}</code>
          )}
          {p.status === 'despublicado' ? <span className="st-hint"> (fora do ar)</span> : null}</td>
            </tr>
            <tr>
              <th scope="row">Versão</th>
              <td>{p.versao}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <p>
        <Link href={`/studio/cms/${encodeURIComponent(p.id)}`}>Abrir no CMS</Link>
      </p>

      <section aria-labelledby="h-despublicar-sec">
        <h2 id="h-despublicar-sec">Despublicar</h2>
        {!podeDespublicar(p.status) ? (
          <p className="st-hint" data-despublicar="indisponivel">
            Esta matéria já está fora do ar. Para voltar com ela, use o fluxo de correção.
          </p>
        ) : chefia ? (
          <Despublicar id={p.id} versao={p.versao} confirmando={b.despublicar === '1'} erroNaTela={b.tipo === 'err' && Boolean(b.aviso)} acao={despublicarPublicacaoAction} pagina={pagina} />
        ) : (
          <p className="st-hint" data-despublicar="sem-permissao">
            Despublicar é do editor-chefe ou do admin.
          </p>
        )}
      </section>

      <section aria-labelledby="h-historico">
        <h2 id="h-historico">Histórico</h2>
        {eventos.length === 0 ? (
          <p className="st-hint">Nenhum recibo, correção ou transição registrado para esta matéria.</p>
        ) : (
          <ol className="st-card" data-historico>
            {eventos.map((e, i) => (
              <li key={`${e.tipo}-${i}`} data-evento={e.tipo}>
                <strong>{e.titulo}</strong> <span className="st-hint">{dataHora(e.em)}</span>
                <div className="st-hint">{e.detalhe}</div>
                {e.nota ? <div>Motivo: {e.nota}</div> : null}
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
