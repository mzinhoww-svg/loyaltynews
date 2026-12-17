import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { PROGRAMS } from '@ln/intelligence';
import { BotaoLink, CampoTexto, EstadoErro, Painel, SegmentadoLinks, Selecao, SeloExemplo, SeloLogo, TituloTela } from '@ln/ui';
import { can } from '@ln/auth';
import { findModule } from '@/lib/studio/modules';
import { apiLn, type FonteStudio, type ProgramaDetalhe } from '@/lib/studio/rotas-ln';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { sugerirProgramas } from '@/app/api/_lib/ln-programas';
import {
  BLOCOS, CATEGORIAS_MUDANCA, MENSAGEM_SEM_FONTE, ROTULO_BLOCO, ROTULO_CATEGORIA, ROTULO_STATUS, ROTULO_TIPO, TIPOS_PROGRAMA, dataCurta, type Bloco,
} from '@/lib/ln/programas';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { SemBanco } from '../../../_components/SemBanco';
import {
  adicionarFonteAction, criarMudancaAction, definirNoticiasAction, removerFonteAction, salvarESairAction, salvarProgramaAction, transitarMudancaAction, transitarProgramaAction,
} from '../actions';
import { FormularioPrograma } from './FormularioPrograma';

export const metadata: Metadata = { title: 'Editar programa' };
export const dynamic = 'force-dynamic';

const ABAS = [{ id: 'conteudo', rotulo: 'Conteúdo' }, { id: 'historico', rotulo: 'Mudanças' }, { id: 'noticias', rotulo: 'Notícias' }, { id: 'revisoes', rotulo: 'Revisões' }] as const;

function FontesDoBloco({ d, bloco, podeEditar }: { d: ProgramaDetalhe; bloco: Bloco; podeEditar: boolean }) {
  const fs: FonteStudio[] = d.fontes[bloco] ?? [];
  const falta = d.semFonte.includes(bloco);
  return (
    <div className={`lnk-fontes${falta ? ' is-faltando' : ''}`}>
      <p className="lnk-fontes__titulo">Fontes deste bloco{falta ? ' · falta a fonte oficial' : ''}</p>
      {fs.length ? (
        <ul>
          {fs.map((f) => (
            <li key={f.id}>
              <a href={f.url} rel="noopener noreferrer" target="_blank">{f.titulo}</a>
              <span className="lnk-ajuda" style={{ margin: 0 }}>verificada em {dataCurta(f.verificadoEm)}</span>
              {podeEditar ? (
                <button form={`rm-${bloco}-${f.id}`} type="submit" className="lnk-btn lnk-btn--quieto" style={{ minHeight: 32 }} aria-label={`Remover a fonte ${f.titulo} do bloco ${ROTULO_BLOCO[bloco]}`}>Remover</button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : <p className="lnk-ajuda" style={{ margin: 0 }}>Nenhuma fonte ainda.</p>}
      {podeEditar ? <a href={`#nova-fonte-${bloco}`} className="lnk-ajuda">Adicionar fonte a {ROTULO_BLOCO[bloco]}</a> : null}
    </div>
  );
}

export default async function ProgramaEdicaoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string; aba?: string }> }) {
  const { session } = await requireModule(findModule('programas')!);
  const { id } = await params;
  const { tipo, aviso, aba: abaQ } = await searchParams;
  const aba = ABAS.some((a) => a.id === abaQ) ? abaQ! : 'conteudo';
  const r = await apiLn.programas.obter(id);
  if (naoConfigurado(r)) return <div data-estilo="ln"><TituloTela titulo="Programa" /><SemBanco modulo="A base de programas" /></div>;
  if (ehErro(r)) return <div data-estilo="ln"><TituloTela titulo="Programa" /><EstadoErro href="/studio/programas">{mensagemErro(r)}</EstadoErro></div>;
  const d = r.body.data;
  const c = d.conteudo;
  const role = session.role;
  const podeEditar = can(role, 'programas', 'update') && (d.status !== 'em_revisao' || can(role, 'programas', 'publish'));
  const podeEnviar = can(role, 'programas', 'transition');
  const podePublicar = can(role, 'programas', 'publish');
  const marca = d.marcas.find((m) => m.id === d.brandId);
  const base = `/studio/programas/${d.id}`;

  const transicao = (para: string, rotulo: string, variante: 'acao' | 'quieto' | 'perigo', comentario?: boolean) => (
    <form action={transitarProgramaAction} className="lnk-linha" style={{ gap: 8, alignItems: 'flex-end' }}>
      <input type="hidden" name="id" value={d.id} />
      <input type="hidden" name="para" value={para} />
      {comentario ? <CampoTexto id={`com-${para}`} rotulo="O que precisa mudar" name="comentario" required maxLength={1000} /> : null}
      <button type="submit" className={`lnk-btn lnk-btn--${variante}`}>{rotulo}</button>
    </form>
  );

  let materias: { slug: string; titulo: string; sugerida: boolean }[] = [];
  if (aba === 'noticias') {
    const m = await api.materias.listar({ status: 'publicado', limit: '100' });
    if (!ehErro(m)) {
      const sug = (t: string) => sugerirProgramas(t, [{ id: 'x', nome: c.name }]).length > 0;
      materias = m.body.data.map((x) => ({ slug: x.slug, titulo: x.titulo, sugerida: sug(x.titulo) })).sort((a, b) => Number(b.sugerida) - Number(a.sugerida));
    }
  }

  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela
        titulo={c.name}
        subtitulo={<span className="lnk-linha" style={{ gap: 8 }}><SeloLogo nome={c.name} src={marca?.status === 'aprovado' ? `/api/studio/marcas/${marca.id}/logo` : null} /><span>{ROTULO_TIPO[c.kind]} · <span className="lnk-status is-prevista">{ROTULO_STATUS[d.status]}</span>{d.noAr ? ' · versão publicada no ar' : ''}</span>{d.exemplo ? <SeloExemplo /> : null}</span>}
        acao={<span className="lnk-linha" style={{ gap: 8 }}><BotaoLink href={`${base}/previa`} icone="eye">Pré-visualizar</BotaoLink>{d.noAr ? <BotaoLink href={`/programas/${d.slug}`} icone="external-link">Ver no site</BotaoLink> : null}</span>}
      />
      <Flash tipo={tipo} aviso={aviso} />
      <SegmentadoLinks rotulo="Partes do programa" ativa={aba} abas={ABAS.map((a) => ({ ...a, ...(a.id === 'historico' ? { contagem: d.mudancas.length } : {}) }))} hrefs={Object.fromEntries(ABAS.map((a) => [a.id, a.id === 'conteudo' ? base : `${base}?aba=${a.id}`]))} />

      {aba === 'conteudo' ? (
        <>
          {d.semFonte.length ? <p className="lnk-aviso-inline" role="note" style={{ margin: 0, color: 'var(--alerta-texto, var(--tinta-1))' }}>{MENSAGEM_SEM_FONTE(d.semFonte)}</p> : null}
          {/* Formulários de remoção ficam fora do formulário principal (HTML não aninha formulários). */}
          {BLOCOS.flatMap((b) => (d.fontes[b] ?? []).map((f) => (
            <form key={`${b}-${f.id}`} id={`rm-${b}-${f.id}`} action={removerFonteAction} hidden>
              <input type="hidden" name="id" value={d.id} /><input type="hidden" name="fonte" value={f.id} /><input type="hidden" name="bloco" value={b} />
            </form>
          )))}
          <FormularioPrograma id={d.id} salvar={salvarProgramaAction} salvarESair={salvarESairAction} somenteLeitura={!podeEditar}>
            <Painel titulo="Geral" nivel={2}>
              <div className="lnk-pilha">
                <div className="lnk-campos-linha">
                  <CampoTexto id="f-nome" rotulo="Nome oficial" name="nome" defaultValue={c.name} required maxLength={80} />
                  <Selecao id="f-tipo" rotulo="Tipo" name="tipo" defaultValue={c.kind} opcoes={TIPOS_PROGRAMA.map((t) => ({ valor: t, rotulo: ROTULO_TIPO[t] }))} />
                  <Selecao id="f-marca" rotulo="Marca e logo" name="brandId" defaultValue={d.brandId ?? ''} ajuda="Sem logo aprovado, o site mostra o monograma." opcoes={[{ valor: '', rotulo: 'Sem marca' }, ...d.marcas.map((m) => ({ valor: m.id, rotulo: `${m.nome}${m.status === 'aprovado' ? '' : ' (logo pendente)'}` }))]} />
                </div>
                <div className="lnk-campos-linha">
                  <CampoTexto id="f-empresa" rotulo="Empresa responsável" name="empresa" defaultValue={c.company ?? ''} maxLength={120} />
                  <CampoTexto id="f-site" rotulo="Site oficial" name="site" type="url" defaultValue={c.website ?? ''} placeholder="https://" />
                  <Selecao id="f-motor" rotulo="Campanhas do motor" name="motorId" defaultValue={d.motorId ?? ''} ajuda="Liga as campanhas lidas pelo Intelligence a esta página." opcoes={[{ valor: '', rotulo: 'Sem ligação' }, ...[...PROGRAMS].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((p) => ({ valor: p.id, rotulo: p.name }))]} />
                </div>
                <CampoTexto id="f-resumo" rotulo="Resumo (até 280 caracteres)" name="resumo" multilinha defaultValue={c.summary ?? ''} maxLength={280} ajuda="Escrito pela redação. Sem adjetivo de propaganda." />
                <FontesDoBloco d={d} bloco="geral" podeEditar={podeEditar} />
              </div>
            </Painel>
            <Painel titulo="Clube" nivel={2}>
              <div className="lnk-pilha">
                <div className="lnk-campos-linha">
                  <Selecao id="f-clube" rotulo="Tem clube de assinatura?" name="temClube" defaultValue={c.hasClub === null ? '' : c.hasClub ? 'sim' : 'nao'} opcoes={[{ valor: '', rotulo: 'Não informado' }, { valor: 'sim', rotulo: 'Sim' }, { valor: 'nao', rotulo: 'Não' }]} />
                  <CampoTexto id="f-nomeclube" rotulo="Nome do clube" name="nomeClube" defaultValue={c.clubName ?? ''} maxLength={80} />
                </div>
                <CampoTexto id="f-niveis" rotulo="Níveis ou categorias" name="niveis" defaultValue={c.tiers.join(', ')} ajuda="Separe por vírgula, na ordem do programa." />
                <FontesDoBloco d={d} bloco="clube" podeEditar={podeEditar} />
              </div>
            </Painel>
            <Painel titulo="Acúmulo" nivel={2}>
              <div className="lnk-pilha"><CampoTexto id="f-acumulo" rotulo="Regras de acúmulo" name="acumulo" multilinha defaultValue={c.earnRules ?? ''} maxLength={4000} /><FontesDoBloco d={d} bloco="acumulo" podeEditar={podeEditar} /></div>
            </Painel>
            <Painel titulo="Resgate" nivel={2}>
              <div className="lnk-pilha"><CampoTexto id="f-resgate" rotulo="Regras de resgate" name="resgate" multilinha defaultValue={c.redeemRules ?? ''} maxLength={4000} /><FontesDoBloco d={d} bloco="resgate" podeEditar={podeEditar} /></div>
            </Painel>
            <Painel titulo="Parceiros" nivel={2}>
              <div className="lnk-pilha">
                <input type="hidden" name="parceirosEnviado" value="1" />
                <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="lnk-campo__rotulo">Transfere pontos para</legend>
                  {d.programas.length ? (
                    <div className="lnk-linha" style={{ gap: 8 }}>
                      {d.programas.map((p) => <label key={p.id} className="lnk-marca"><input type="checkbox" name="parceiros" value={p.id} defaultChecked={c.transferPartners.includes(p.id)} /> <span>{p.nome}</span></label>)}
                    </div>
                  ) : <p className="lnk-ajuda">Cadastre outros programas para escolher parceiros.</p>}
                </fieldset>
                <FontesDoBloco d={d} bloco="parceiros" podeEditar={podeEditar} />
              </div>
            </Painel>
            <Painel titulo="Validade" nivel={2}>
              <div className="lnk-pilha"><CampoTexto id="f-validade" rotulo="Validade dos pontos" name="validade" multilinha defaultValue={c.pointsValidity ?? ''} maxLength={1000} /><FontesDoBloco d={d} bloco="validade" podeEditar={podeEditar} /></div>
            </Painel>
            <Painel titulo="Observações" nivel={2}>
              <div className="lnk-pilha"><CampoTexto id="f-obs" rotulo="Observações" name="observacoes" multilinha defaultValue={c.notes ?? ''} maxLength={2000} /><FontesDoBloco d={d} bloco="observacoes" podeEditar={podeEditar} /></div>
            </Painel>
          </FormularioPrograma>

          {podeEditar ? (
            <Painel titulo="Adicionar fonte oficial" subtitulo="A data de verificação é gravada agora, com o seu usuário.">
              <form action={adicionarFonteAction} className="lnk-form">
                <input type="hidden" name="id" value={d.id} />
                {BLOCOS.map((b) => <span key={b} id={`nova-fonte-${b}`} />)}
                <div className="lnk-campos-linha">
                  <Selecao id="nf-bloco" rotulo="Bloco" name="bloco" defaultValue={d.semFonte[0] ?? 'geral'} opcoes={BLOCOS.map((b) => ({ valor: b, rotulo: ROTULO_BLOCO[b] }))} />
                  <CampoTexto id="nf-url" rotulo="Link oficial" name="url" type="url" required placeholder="https://" />
                  <CampoTexto id="nf-titulo" rotulo="Título da página ou documento" name="titulo" required maxLength={200} />
                </div>
                <button type="submit" className="lnk-btn lnk-btn--quieto">Adicionar fonte</button>
              </form>
            </Painel>
          ) : null}

          <Painel titulo="Fluxo editorial" subtitulo={d.status === 'em_revisao' ? 'Aguardando a chefia.' : d.noAr && d.status !== 'publicado' ? 'A versão publicada continua no ar até a nova publicação.' : undefined}>
            <div className="lnk-linha" style={{ gap: 12, alignItems: 'flex-end' }}>
              {d.status === 'rascunho' && podeEnviar ? transicao('em_revisao', 'Enviar para revisão', 'acao') : null}
              {(d.status === 'em_revisao' || d.status === 'rascunho') && podePublicar ? transicao('publicado', d.noAr ? 'Publicar nova versão' : 'Publicar', d.status === 'em_revisao' ? 'acao' : 'quieto') : null}
              {d.status === 'em_revisao' && podePublicar ? transicao('rascunho', 'Devolver ao redator', 'quieto', true) : null}
              {d.status === 'publicado' && podePublicar ? transicao('despublicado', 'Despublicar', 'perigo') : null}
              {d.status === 'despublicado' && podeEditar ? transicao('rascunho', 'Reabrir como rascunho', 'quieto') : null}
              {!podeEnviar ? <p className="lnk-ajuda">Seu papel só lê a base de programas.</p> : null}
            </div>
          </Painel>
        </>
      ) : null}

      {aba === 'historico' ? (
        <>
          <Painel titulo="Mudanças do programa" subtitulo="Aparecem na página pública, da mais recente para a mais antiga. Fonte obrigatória.">
            {d.mudancas.length ? (
              <ol className="lnk-linha-tempo">
                {d.mudancas.map((m) => (
                  <li key={m.id}>
                    <p className="lnk-ajuda" style={{ margin: 0 }}>{dataCurta(`${m.data}T12:00:00Z`)} · {ROTULO_CATEGORIA[m.categoria as keyof typeof ROTULO_CATEGORIA] ?? m.categoria} · <span className="lnk-status is-prevista">{ROTULO_STATUS[m.status as keyof typeof ROTULO_STATUS] ?? m.status}</span></p>
                    <p style={{ margin: '2px 0' }}>{m.resumo}</p>
                    {m.fonte ? <p className="lnk-ajuda" style={{ margin: 0 }}>Fonte: <a href={m.fonte.url} rel="noopener noreferrer" target="_blank">{m.fonte.titulo}</a></p> : null}
                    {podePublicar ? (
                      <form action={transitarMudancaAction} style={{ marginTop: 6 }}>
                        <input type="hidden" name="id" value={d.id} /><input type="hidden" name="mudanca" value={m.id} />
                        <input type="hidden" name="para" value={m.status === 'publicado' ? 'despublicado' : 'publicado'} />
                        <button type="submit" className="lnk-btn lnk-btn--quieto" style={{ minHeight: 32 }}>{m.status === 'publicado' ? 'Tirar do site' : 'Publicar mudança'}</button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : <p className="lnk-ajuda">Nenhuma mudança registrada.</p>}
          </Painel>
          {podeEditar ? (
            <Painel titulo="Registrar mudança">
              <form action={criarMudancaAction} className="lnk-form">
                <input type="hidden" name="id" value={d.id} />
                <div className="lnk-campos-linha">
                  <CampoTexto id="m-data" rotulo="Data em que passou a valer (ou foi anunciada)" name="data" type="date" required />
                  <Selecao id="m-cat" rotulo="Categoria" name="categoria" opcoes={CATEGORIAS_MUDANCA.map((x) => ({ valor: x, rotulo: ROTULO_CATEGORIA[x] }))} />
                </div>
                <CampoTexto id="m-resumo" rotulo="Resumo (1 a 2 frases)" name="resumo" multilinha required minLength={10} maxLength={300} />
                <div className="lnk-campos-linha">
                  <CampoTexto id="m-furl" rotulo="Fonte oficial" name="fonteUrl" type="url" required placeholder="https://" />
                  <CampoTexto id="m-ftit" rotulo="Título da fonte" name="fonteTitulo" required maxLength={200} />
                  <CampoTexto id="m-not" rotulo="Notícia da LN (endereço, opcional)" name="noticiaId" maxLength={80} />
                </div>
                <button type="submit" className="lnk-btn lnk-btn--acao">Registrar mudança</button>
              </form>
            </Painel>
          ) : null}
        </>
      ) : null}

      {aba === 'noticias' ? (
        <Painel titulo="Notícias ligadas" subtitulo="Marque as matérias publicadas sobre este programa. As sugeridas citam o nome no título; confirme antes de salvar.">
          <form action={definirNoticiasAction} className="lnk-form">
            <input type="hidden" name="id" value={d.id} />
            {materias.length ? (
              <div className="lnk-pilha" style={{ gap: 6 }}>
                {materias.map((m) => (
                  <label key={m.slug} className="lnk-marca"><input type="checkbox" name="noticias" value={m.slug} defaultChecked={d.noticias.includes(m.slug)} disabled={!podeEditar} /> <span>{m.titulo}{m.sugerida ? <span className="lnk-ajuda"> · sugerida</span> : null}</span></label>
                ))}
              </div>
            ) : <p className="lnk-ajuda">Nenhuma matéria publicada encontrada.</p>}
            {podeEditar ? <button type="submit" className="lnk-btn lnk-btn--acao">Salvar notícias</button> : null}
          </form>
        </Painel>
      ) : null}

      {aba === 'revisoes' ? (
        <Painel titulo="Revisões" subtitulo="Cada passo do fluxo, com quem, quando, comentário e o que mudou na publicação.">
          <ol className="lnk-linha-tempo">
            {d.historico.map((h) => (
              <li key={h.id}>
                <p className="lnk-ajuda" style={{ margin: 0 }}>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(h.em))} · {h.autor === session.userId ? 'você' : 'equipe'}</p>
                <p style={{ margin: '2px 0' }}>{ROTULO_STATUS[h.de as keyof typeof ROTULO_STATUS] ?? h.de} para {ROTULO_STATUS[h.para as keyof typeof ROTULO_STATUS] ?? h.para}</p>
                {h.comentario ? <p className="lnk-ajuda" style={{ margin: 0 }}>{h.comentario}</p> : null}
                {h.diff && Object.keys(h.diff).length ? <p className="lnk-ajuda" style={{ margin: 0 }}>Mudou: {Object.keys(h.diff).join(', ')}</p> : null}
              </li>
            ))}
          </ol>
        </Painel>
      ) : null}
    </div>
  );
}
