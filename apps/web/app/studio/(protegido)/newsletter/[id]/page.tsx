import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { EstadoErro, Painel, TituloTela } from '@ln/ui';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { apiLn } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { NOMES_NEWSLETTER, type Newsletter } from '@/lib/ln/conta';
import { TITULO_BLOCO, type BlocoEmail } from '@/lib/ln/emails';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { acaoEdicaoAction, adicionarBlocoAction, cabecalhoAction, moverBlocoAction } from '../actions';

export const metadata: Metadata = { title: 'Edição da newsletter' };
export const dynamic = 'force-dynamic';

function resumoBloco(b: BlocoEmail): string {
  switch (b.tipo) {
    case 'campanhas_ativas': case 'mudancas_programas': case 'noticias': case 'agenda': case 'guia':
      return b.itens.length ? `${b.itens.length} ${b.itens.length === 1 ? 'item' : 'itens'}: ${b.itens.slice(0, 3).map((i) => i.titulo).join(' · ')}` : 'vazio (some do e-mail)';
    case 'dado_semana': return `${b.texto} (fonte: ${b.fonte.nome})`;
    case 'webinar': return b.titulo;
    case 'patrocinio': return `${b.anunciante}: ${b.texto}`;
    case 'texto_livre': return b.titulo ?? b.texto.slice(0, 120);
  }
}

export default async function EdicaoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('newsletter')!);
  const { id } = await params;
  const { tipo, aviso } = await searchParams;
  const r = await apiLn.newsletter.obter(id);
  if (ehErro(r)) return <div data-estilo="ln"><TituloTela titulo="Edição" /><EstadoErro href="/studio/newsletter">Não foi possível abrir a edição. {mensagemErro(r)}</EstadoErro></div>;
  const { edicao: e, previa } = r.body.data;
  const redacao = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const comercial = checkAccess(session, ['admin', 'comercial']).ok;
  const aberta = e.status === 'rascunho' || e.status === 'agendada';
  const podeBloco = (b: BlocoEmail) => aberta && (b.tipo === 'patrocinio' ? comercial : redacao);
  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela titulo={e.assunto} subtitulo={`${NOMES_NEWSLETTER[e.newsletter as Newsletter]} · ${{ rascunho: 'Rascunho', agendada: 'Agendada', enviada: 'Enviada', cancelada: 'Cancelada' }[e.status]}. O envio de e-mail está desligado: nada sai daqui.`} />
      <Flash tipo={tipo} aviso={aviso} />
      <div className="lnk-grade-2">
        <div className="lnk-pilha" style={{ gap: 20 }}>
          <Painel titulo="Assunto e pré-cabeçalho">
            <form action={cabecalhoAction} className="lnk-form">
              <input type="hidden" name="id" value={e.id} />
              <div className="lnk-campo"><label className="lnk-campo__rotulo" htmlFor="assunto">Assunto</label><input className="lnk-entrada" id="assunto" name="assunto" defaultValue={e.assunto} maxLength={150} required disabled={!redacao || !aberta} /></div>
              <div className="lnk-campo"><label className="lnk-campo__rotulo" htmlFor="pre">Pré-cabeçalho</label><input className="lnk-entrada" id="pre" name="preCabecalho" defaultValue={e.preCabecalho} maxLength={200} disabled={!redacao || !aberta} /><p className="lnk-campo__ajuda">Aparece ao lado do assunto na caixa de entrada.</p></div>
              {redacao && aberta ? <button className="lnk-btn lnk-btn--quieto" type="submit">Salvar</button> : null}
            </form>
          </Painel>

          <Painel titulo="Blocos" subtitulo="Campanhas, agenda, notícias e mudanças vêm da base. O patrocínio é editado só pelo comercial." acoes={redacao && aberta ? (
            <form action={acaoEdicaoAction}><input type="hidden" name="id" value={e.id} /><button className="lnk-btn lnk-btn--quieto" name="acao" value="puxar" type="submit">Puxar da base de novo</button></form>
          ) : undefined}>
            <ol className="lnk-pilha" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 10 }}>
              {e.blocos.map((b, i) => (
                <li key={i} className="lnk-item" style={{ display: 'grid', gap: 6 }}>
                  <strong>{TITULO_BLOCO[b.tipo]}{b.tipo === 'patrocinio' ? ' (Patrocinado)' : ''}</strong>
                  <span className="lnk-ajuda">{resumoBloco(b)}</span>
                  {podeBloco(b) ? (
                    <form action={moverBlocoAction} className="lnk-linha" style={{ gap: 6 }}>
                      <input type="hidden" name="id" value={e.id} /><input type="hidden" name="indice" value={i} />
                      <button className="lnk-btn lnk-btn--quieto" name="acao" value="subir" type="submit" disabled={i === 0}>Subir</button>
                      <button className="lnk-btn lnk-btn--quieto" name="acao" value="descer" type="submit" disabled={i === e.blocos.length - 1}>Descer</button>
                      <button className="lnk-btn lnk-btn--perigo" name="acao" value="remover" type="submit">Remover</button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ol>
            {aberta ? (
              <details className="lnk-detalhes" style={{ marginTop: 12 }}>
                <summary className="lnk-btn lnk-btn--quieto">Adicionar bloco</summary>
                <div className="lnk-pilha" style={{ gap: 16, marginTop: 12 }}>
                  {redacao ? (
                    <>
                      <form action={adicionarBlocoAction} className="lnk-form">
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="tipo" value="dado_semana" />
                        <strong>Dado da semana (com fonte)</strong>
                        <textarea className="lnk-entrada" name="texto" aria-label="Dado da semana" required maxLength={600} />
                        <div className="lnk-campos-linha">
                          <input className="lnk-entrada" name="fonteNome" aria-label="Nome da fonte" placeholder="Nome da fonte" required maxLength={120} />
                          <input className="lnk-entrada" name="fonteUrl" aria-label="Link da fonte" placeholder="https://" required maxLength={500} />
                        </div>
                        <button className="lnk-btn lnk-btn--quieto" type="submit">Adicionar dado</button>
                      </form>
                      <form action={adicionarBlocoAction} className="lnk-form">
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="tipo" value="texto_livre" />
                        <strong>Texto</strong>
                        <input className="lnk-entrada" name="titulo" aria-label="Título do texto (opcional)" placeholder="Título (opcional)" maxLength={150} />
                        <textarea className="lnk-entrada" name="texto" aria-label="Texto" required maxLength={3000} />
                        <button className="lnk-btn lnk-btn--quieto" type="submit">Adicionar texto</button>
                      </form>
                      {e.newsletter === 'the_loyal_pro' ? (
                        <form action={adicionarBlocoAction} className="lnk-form">
                          <input type="hidden" name="id" value={e.id} /><input type="hidden" name="tipo" value="webinar" />
                          <strong>Webinar</strong>
                          <input className="lnk-entrada" name="titulo" aria-label="Título do webinar" required maxLength={200} />
                          <input className="lnk-entrada" name="detalhe" aria-label="Data e detalhe" placeholder="Data e detalhe" maxLength={400} />
                          <input className="lnk-entrada" name="href" aria-label="Link do webinar" placeholder="https://" required maxLength={500} />
                          <button className="lnk-btn lnk-btn--quieto" type="submit">Adicionar webinar</button>
                        </form>
                      ) : null}
                    </>
                  ) : null}
                  {comercial ? (
                    <form action={adicionarBlocoAction} className="lnk-form">
                      <input type="hidden" name="id" value={e.id} /><input type="hidden" name="tipo" value="patrocinio" />
                      <strong>Espaço patrocinado</strong>
                      <input className="lnk-entrada" name="anunciante" aria-label="Anunciante" placeholder="Anunciante" required maxLength={120} />
                      <textarea className="lnk-entrada" name="texto" aria-label="Texto do anúncio" required maxLength={400} />
                      <input className="lnk-entrada" name="href" aria-label="Link do anúncio" placeholder="https://" required maxLength={500} />
                      <button className="lnk-btn lnk-btn--quieto" type="submit">Adicionar patrocínio</button>
                    </form>
                  ) : null}
                </div>
              </details>
            ) : null}
          </Painel>

          {redacao && aberta ? (
            <Painel titulo="Teste e agendamento" subtitulo="Envio de e-mail desligado: o teste e o agendamento ficam registrados, nada é enviado.">
              <div className="lnk-pilha" style={{ gap: 12 }}>
                <form action={acaoEdicaoAction} className="lnk-linha" style={{ gap: 8 }}>
                  <input type="hidden" name="id" value={e.id} />
                  <button className="lnk-btn lnk-btn--quieto" name="acao" value="teste" type="submit">Enviar teste</button>
                  <button className="lnk-btn lnk-btn--perigo" name="acao" value="cancelar" type="submit">Cancelar edição</button>
                </form>
                <form action={acaoEdicaoAction} className="lnk-linha" style={{ gap: 8, alignItems: 'end' }}>
                  <input type="hidden" name="id" value={e.id} /><input type="hidden" name="acao" value="agendar" />
                  <div className="lnk-campo"><label className="lnk-campo__rotulo" htmlFor="para">Agendar para (horário de Brasília)</label><input className="lnk-entrada" type="datetime-local" id="para" name="para" required /></div>
                  <button className="lnk-btn lnk-btn--acao" type="submit">Agendar</button>
                </form>
              </div>
            </Painel>
          ) : null}
        </div>

        <Painel titulo="Prévia do e-mail" subtitulo="Como chega no e-mail (modo claro; o modo escuro segue o aparelho).">
          <iframe title="Prévia do e-mail" srcDoc={previa.html} sandbox="" style={{ width: '100%', minHeight: 720, border: '1px solid var(--linha)', borderRadius: 12, background: '#fff' }} />
          <details className="lnk-detalhes" style={{ marginTop: 12 }}>
            <summary className="lnk-btn lnk-btn--quieto">Versão texto e cabeçalhos</summary>
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{Object.entries(previa.cabecalhos).map(([k, v]) => `${k}: ${v}`).join('\n')}{'\n\n'}{previa.texto}</pre>
          </details>
        </Painel>
      </div>
    </div>
  );
}
