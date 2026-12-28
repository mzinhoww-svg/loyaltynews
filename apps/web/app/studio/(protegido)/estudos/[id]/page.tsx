import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, CampoTexto, EstadoErro, Indicador, LinhaDeIndicadores, Painel, Selecao, TituloTela } from '@ln/ui';
import { can } from '@ln/auth';
import { findModule } from '@/lib/studio/modules';
import { apiEstudos } from '@/lib/studio/rotas-estudos';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { dataCurta } from '@/lib/ln/programas';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { SemBanco } from '../../../_components/SemBanco';
import { editarEstudoAction, mudarStatusAction, trocarArquivoAction } from '../actions';
import { COR_STATUS, OPCOES_ACESSO, ROTULO_ACESSO, ROTULO_STATUS, programado, tamanhoLegivel } from '../_rotulos';

export const metadata: Metadata = { title: 'Estudo' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string }> };

export default async function EstudoStudioPage({ params, searchParams }: Props) {
  const { session } = await requireModule(findModule('estudos')!);
  const { id } = await params;
  const { tipo, aviso } = await searchParams;
  const r = await apiEstudos.detalhar(id);
  if (naoConfigurado(r)) return <div data-estilo="ln"><TituloTela titulo="Estudo" /><SemBanco modulo="Os estudos" /></div>;
  if (ehErro(r)) return <div data-estilo="ln"><TituloTela titulo="Estudo" /><EstadoErro href="/studio/estudos">Não foi possível abrir o estudo. {mensagemErro(r)}</EstadoErro></div>;
  const e = r.body.data;
  const role = session.role;
  const podeEditar = can(role, 'estudos', 'update');
  const podePublicar = can(role, 'estudos', 'publish');
  const podeExportar = can(role, 'leads', 'update');
  const m = podeEditar ? await apiEstudos.marcas() : null;
  const marcas = m && !ehErro(m) ? m.body.data.filter((x) => x.status !== 'retirado' || x.id === e.patrocinador?.id) : [];
  // a lista de marcas falhou: mantém o patrocinador atual como opção, para salvar não apagar o patrocínio
  if (e.patrocinador && !marcas.some((x) => x.id === e.patrocinador!.id)) marcas.push({ id: e.patrocinador.id, nome: e.patrocinador.nome, status: 'aprovado' });
  const csv = `/api/studio/estudos/${encodeURIComponent(e.id)}/leads`;
  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela
        titulo={e.titulo}
        subtitulo={<>/pro/estudos/{e.slug} · {ROTULO_ACESSO[e.acesso]} · <span className={`lnk-status ${programado(e) ? COR_STATUS.rascunho : COR_STATUS[e.status]}`}>{programado(e) ? 'Programado' : ROTULO_STATUS[e.status]}</span></>}
        acao={<BotaoLink href="/studio/estudos" variante="quieto">Voltar à lista</BotaoLink>}
      />
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Downloads do estudo">
        <Indicador rotulo="Downloads" valor={String(e.downloads)} contexto="pessoas únicas; repetir não conta de novo" />
        <Indicador rotulo="Consentiram ao patrocinador" valor={e.patrocinador ? String(e.consentimentos) : 'Sem patrocinador'} />
        <Indicador rotulo={programado(e) ? 'Sai em' : 'Publicado em'} valor={e.publicadoEm ? dataCurta(e.publicadoEm) : 'Ainda não'} />
      </LinhaDeIndicadores>

      {podePublicar || podeEditar ? (
        <Painel titulo="Publicação">
          <div className="lnk-barra-acoes">
            {podePublicar && e.status !== 'publicado' ? (
              <form action={mudarStatusAction}>
                <input type="hidden" name="id" value={e.id} /><input type="hidden" name="para" value="publicado" />
                <button type="submit" className="lnk-btn lnk-btn--acao" disabled={!e.arquivo}>Publicar</button>
              </form>
            ) : null}
            {podePublicar && e.status === 'publicado' ? (
              <form action={mudarStatusAction}>
                <input type="hidden" name="id" value={e.id} /><input type="hidden" name="para" value="despublicado" />
                <button type="submit" className="lnk-btn lnk-btn--perigo">{programado(e) ? 'Cancelar a data' : 'Despublicar'}</button>
              </form>
            ) : null}
            {podeEditar && e.status === 'despublicado' ? (
              <form action={mudarStatusAction}>
                <input type="hidden" name="id" value={e.id} /><input type="hidden" name="para" value="rascunho" />
                <button type="submit" className="lnk-btn lnk-btn--quieto">Voltar a rascunho</button>
              </form>
            ) : null}
            {!podePublicar ? <p className="lnk-ajuda" style={{ margin: 0 }}>Publicar e despublicar é da chefia.</p> : null}
          </div>
        </Painel>
      ) : null}

      {podeExportar ? (
        <Painel titulo="Exportar leads" subtitulo="Toda exportação fica registrada (quem, quando e quantos).">
          <div className="lnk-barra-acoes">
            <a className="lnk-btn lnk-btn--quieto" href={csv} download>Exportar todos (uso interno)</a>
            {e.patrocinador ? <a className="lnk-btn lnk-btn--quieto" href={`${csv}?patrocinador=1`} download>Exportar para {e.patrocinador.nome} (só quem consentiu)</a> : null}
          </div>
          <p className="lnk-ajuda">O arquivo do patrocinador leva só quem marcou o consentimento, sem telefone e sem dados internos.</p>
        </Painel>
      ) : null}

      <Painel titulo="Arquivo">
        {e.arquivo ? (
          <p>{e.arquivo.nome} · {tamanhoLegivel(e.arquivo.tamanho)} · enviado em {dataCurta(e.arquivo.enviadoEm)}</p>
        ) : <p>Sem PDF. Envie o arquivo para poder publicar.</p>}
        {podeEditar ? (
          <form action={trocarArquivoAction} className="lnk-form">
            <input type="hidden" name="id" value={e.id} />
            <div className="lnk-campo">
              <label htmlFor="es-novo-arquivo" className="lnk-campo__rotulo">Novo PDF (até 20 MB)</label>
              <input id="es-novo-arquivo" name="arquivo" type="file" accept=".pdf,application/pdf" required className="lnk-entrada" />
            </div>
            <button type="submit" className="lnk-btn lnk-btn--quieto">Trocar PDF</button>
          </form>
        ) : null}
      </Painel>

      <Painel titulo="Dados do estudo">
        {podeEditar ? (
          <form action={editarEstudoAction} className="lnk-form">
            <input type="hidden" name="id" value={e.id} />
            <CampoTexto id="es-titulo" rotulo="Título" name="titulo" defaultValue={e.titulo} required minLength={3} maxLength={200} />
            <CampoTexto id="es-slug" rotulo="Endereço" name="slug" defaultValue={e.slug} required maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" ajuda="Mudar o endereço de um estudo publicado quebra links já compartilhados." />
            <CampoTexto id="es-resumo" rotulo="Resumo" name="resumo" multilinha defaultValue={e.resumo} required minLength={10} maxLength={2000} />
            <div className="lnk-campos-linha">
              <Selecao id="es-acesso" rotulo="Acesso" name="acesso" defaultValue={e.acesso} opcoes={OPCOES_ACESSO} />
              <Selecao id="es-patrocinador" rotulo="Patrocinador" name="patrocinadorBrandId" defaultValue={e.patrocinador?.id ?? ''} opcoes={[{ valor: '', rotulo: 'Sem patrocinador' }, ...marcas.map((x) => ({ valor: x.id, rotulo: x.nome }))]} />
            </div>
            <button type="submit" className="lnk-btn lnk-btn--quieto">Salvar dados</button>
          </form>
        ) : (
          <dl className="lnk-pilha" style={{ margin: 0 }}>
            <div><dt className="lnk-ajuda">Resumo</dt><dd style={{ margin: 0 }}>{e.resumo}</dd></div>
            <div><dt className="lnk-ajuda">Patrocinador</dt><dd style={{ margin: 0 }}>{e.patrocinador?.nome ?? 'Sem patrocinador'}</dd></div>
          </dl>
        )}
      </Painel>
    </div>
  );
}
