import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores, Painel, TituloTela } from '@ln/ui';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { apiLn } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { dataCurta } from '@/lib/ln/programas';
import { NOMES_NEWSLETTER, type Newsletter } from '@/lib/ln/conta';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';
import { novaEdicaoAction } from './actions';

export const metadata: Metadata = { title: 'Newsletter' };
export const dynamic = 'force-dynamic';

const STATUS = { rascunho: ['Rascunho', 'is-prevista'], agendada: ['Agendada', 'is-ativa'], enviada: ['Enviada', 'is-ativa'], cancelada: ['Cancelada', 'is-encerrada'] } as const;
const ETAPAS = ['E-mail confirmado', 'Perfil', 'Trabalho (profissional)', 'Programas e newsletters', 'Concluíram'];

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('newsletter')!);
  const { tipo, aviso } = await searchParams;
  const r = await apiLn.newsletter.painel();
  const cabeca = (
    <TituloTela titulo="Newsletter" subtitulo="Edições da The Loyal e da The Loyal Pro, montadas com a base da LN. O envio de e-mail está desligado: teste e agendamento ficam registrados e nada sai." />
  );
  if (naoConfigurado(r)) return <div data-estilo="ln">{cabeca}<SemBanco modulo="A newsletter" /></div>;
  if (ehErro(r)) return <div data-estilo="ln">{cabeca}<EstadoErro href="/studio/newsletter">Não foi possível carregar a newsletter. {mensagemErro(r)}</EstadoErro></div>;
  const d = r.body.data;
  const podeCriar = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const inicio = d.funil[0]?.chegaram ?? 0;
  return (
    <div data-estilo="ln" className="lnk-tela">
      {cabeca}
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Inscritos e alertas">
        <Indicador rotulo="The Loyal" valor={String(d.inscritos.the_loyal)} contexto="inscritos pela Conta LN" />
        <Indicador rotulo="The Loyal Pro" valor={String(d.inscritos.the_loyal_pro)} contexto={d.proLigada ? 'inscritos' : 'desligada no site'} />
        <Indicador rotulo="Alertas autorizados" valor={String(d.inscritos.alertas_campanhas)} />
        <Indicador rotulo="Alertas na fila hoje" valor={String(d.alertasHoje.pessoas)} contexto={`${d.alertasHoje.campanhas} campanhas, envio desligado`} />
      </LinhaDeIndicadores>

      <Painel titulo="Edições" acoes={podeCriar ? (
        <form action={novaEdicaoAction} className="lnk-linha" style={{ gap: 8 }}>
          <button className="lnk-btn lnk-btn--acao" name="newsletter" value="the_loyal" type="submit">Nova The Loyal</button>
          {d.proLigada ? <button className="lnk-btn lnk-btn--quieto" name="newsletter" value="the_loyal_pro" type="submit">Nova The Loyal Pro</button> : null}
        </form>
      ) : undefined}>
        {d.edicoes.length === 0 ? (
          <EstadoVazio titulo="Nenhuma edição ainda">Crie uma edição: os blocos de campanhas, agenda e notícias já vêm da base.</EstadoVazio>
        ) : (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Edições">
            <table className="lnk-tabela">
              <thead><tr><th scope="col" className="is-fixa">Assunto</th><th scope="col">Newsletter</th><th scope="col">Status</th><th scope="col">Quando</th><th scope="col">Ações</th></tr></thead>
              <tbody>
                {d.edicoes.map((e) => (
                  <tr key={e.id}>
                    <th scope="row" className="is-fixa">{e.assunto}</th>
                    <td>{NOMES_NEWSLETTER[e.newsletter as Newsletter]}</td>
                    <td><span className={`lnk-status ${STATUS[e.status as keyof typeof STATUS][1]}`}>{STATUS[e.status as keyof typeof STATUS][0]}</span></td>
                    <td>{e.agendadaPara ? `para ${dataCurta(e.agendadaPara)}` : `criada em ${dataCurta(e.criadaEm)}`}</td>
                    <td><BotaoLink href={`/studio/newsletter/${encodeURIComponent(e.id)}`}>Abrir</BotaoLink></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>

      <Painel titulo="Funil do cadastro" subtitulo="Quantas contas chegaram a cada etapa (Conta LN). Contagens, sem dado pessoal.">
        <table className="lnk-tabela">
          <thead><tr><th scope="col">Etapa</th><th scope="col">Chegaram</th><th scope="col">Do total</th></tr></thead>
          <tbody>
            {d.funil.map((f) => (
              <tr key={f.etapa}><th scope="row">{f.etapa <= 4 ? `${f.etapa}. ` : ''}{ETAPAS[f.etapa - 1]}</th><td className="lnk-num">{f.chegaram}</td><td className="lnk-num">{inicio ? `${Math.round((f.chegaram / inicio) * 100)}%` : '—'}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="lnk-ajuda">Consumidor pula a etapa 3. E-mails retidos (envio desligado): {Object.entries(d.retidos).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(' · ') || 'nenhum'}.</p>
      </Painel>
    </div>
  );
}
