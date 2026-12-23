'use client';
// Área da conta (LN-3.04): perfil, programas seguidos, alertas, newsletters, consentimentos (histórico e revogar) e meus dados.
import { useState } from 'react';
import { Botao, BotaoLink, CampoTexto, Painel, Radio, Selecao, SeloLogo, useAviso } from '@ln/ui';
import {
  AREAS, NEWSLETTERS, NOMES_AREA, NOMES_FINALIDADE, NOMES_NEWSLETTER, RITMO_NEWSLETTER, FINALIDADE_DA_NEWSLETTER, type Finalidade, type Perfil,
} from '@/lib/ln/conta';
import { ROTULO_TIPO, type TipoCampanha } from '@/lib/ln/tipos-campanha';
import { enviarEvento } from '@/lib/ln/eventos';
import type { ResumoConta } from '../../_lib/conta-ln';
import { EMAIL_INVALIDO, chamarConta, emailValido, mensagemDeErro } from './api';

const dataHora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
const ORIGEM: Record<string, string> = { cadastro: 'Cadastro', conta: 'Minha conta', webinar: 'Webinar', bloco_newsletter: 'Bloco da newsletter', descadastro: 'Link de descadastro', exclusao: 'Exclusão da conta', migracao: 'Migração da lista' };

export function ContaPainel({ inicial, logos, comPro, bemVindo }: { inicial: ResumoConta; logos: Record<string, string | null>; comPro: boolean; bemVindo: boolean }) {
  const aviso = useAviso();
  const [conta, setConta] = useState(inicial);
  const [p, setP] = useState({ email: inicial.perfil.email ?? '', nome: inicial.perfil.nome ?? '', perfil: (inicial.perfil.perfil ?? 'consumidor') as Perfil, cargo: inicial.perfil.cargo ?? '', empresa: inicial.perfil.empresa ?? '', area: inicial.perfil.area ?? '' });
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [confirmacao, setConfirmacao] = useState('');

  async function recarregar() {
    const r = await chamarConta<ResumoConta>('', 'GET');
    if (r.ok) setConta(r.corpo);
  }
  async function fazer(chave: string, f: () => Promise<{ ok: boolean } & Parameters<typeof mensagemDeErro>[0]>, ok?: string) {
    setOcupado(chave);
    setErro(null);
    const r = await f();
    setOcupado(null);
    if (!r.ok) { setErro(mensagemDeErro(r)); return false; }
    if (ok) aviso(ok);
    await recarregar();
    return true;
  }

  const salvarPerfil = () => {
    const email = p.email.trim();
    if (email && !emailValido(email)) { setErro(EMAIL_INVALIDO); return; }
    return fazer('perfil', () => chamarConta('', 'PATCH', {
      nome: p.nome || null, perfil: p.perfil, ...(email !== (conta.perfil.email ?? '') ? { email: email || null } : {}),
      ...(p.perfil === 'profissional' ? { cargo: p.cargo || null, empresa: p.empresa || null, area: p.area || null } : {}),
    }), 'Dados salvos.');
  };

  const newsletters = NEWSLETTERS.filter((n) => n !== 'the_loyal_pro' || comPro || conta.newsletters.the_loyal_pro);

  return (
    <div className="lnk-pilha" style={{ gap: 24 }}>
      {bemVindo ? <p className="lnk-conta-nota" role="status">Cadastro concluído. Tudo o que você escolheu está abaixo e pode ser mudado quando quiser.</p> : null}
      {erro ? <p className="lnk-campo__erro" role="alert">{erro}</p> : null}

      <div className="lnk-conta-colunas">
      <div>
      <Painel titulo="Programas que você segue" id="programas">
        {conta.favoritos.length ? (
          <ul className="lnk-conta-lista">
            {conta.favoritos.map((f) => (
              <li key={f.slug}>
                <a className="lnk-conta-marca" href={`/programas/${f.slug}`}><SeloLogo nome={f.nome} src={logos[f.slug]} />{f.nome}</a>
                <Botao carregando={ocupado === `fav-${f.slug}`} onClick={() => fazer(`fav-${f.slug}`, () => chamarConta(`/favoritos/${f.slug}`, 'DELETE'), `Você deixou de seguir ${f.nome}.`).then((ok) => ok && enviarEvento('programa_desseguido', { program_slug: f.slug }))}>Deixar de seguir</Botao>
              </li>
            ))}
          </ul>
        ) : <p>Você ainda não segue nenhum programa. <a href="/programas">Ver programas</a></p>}
      </Painel>

      <Painel titulo="Alertas de campanha" id="alertas" subtitulo={conta.alertas_consentidos ? 'Você recebe um e-mail por dia, só quando houver campanha nova.' : 'Os alertas só chegam se você autorizar abaixo, em Newsletters e alertas.'}>
        {conta.alertas.length ? (
          <ul className="lnk-conta-lista">
            {conta.alertas.map((a) => (
              <li key={a.id} className={a.ativo ? undefined : 'lnk-conta-pausado'}>
                <span className="lnk-conta-marca">
                  {a.programa ? <SeloLogo nome={a.programaNome ?? a.programa} src={logos[a.programa]} /> : null}
                  <span>
                    {[a.programaNome, a.tipo ? ROTULO_TIPO[a.tipo as TipoCampanha] ?? a.tipo : null].filter(Boolean).join(' · ')}
                    <small>{a.ativo ? 'Ativo' : 'Pausado'}</small>
                  </span>
                </span>
                <span className="lnk-conta-acoes">
                  <Botao carregando={ocupado === `pa-${a.id}`} onClick={() => fazer(`pa-${a.id}`, () => chamarConta(`/alertas/${a.id}`, 'PATCH', { ativo: !a.ativo }), a.ativo ? 'Alerta pausado.' : 'Alerta retomado.')}>{a.ativo ? 'Pausar' : 'Retomar'}</Botao>
                  <Botao variante="perigo" icone="trash-2" carregando={ocupado === `ex-${a.id}`} onClick={() => fazer(`ex-${a.id}`, () => chamarConta(`/alertas/${a.id}`, 'DELETE'), 'Alerta excluído.').then((ok) => ok && enviarEvento('alerta_removido', { program_slug: a.programa ?? undefined, tipo: a.tipo ?? undefined }))}>Excluir</Botao>
                </span>
              </li>
            ))}
          </ul>
        ) : <p>Nenhum alerta. Crie um na página de um programa ou em <a href="/campanhas">Campanhas</a>.</p>}
      </Painel>

      <Painel titulo="Newsletters e alertas" id="newsletters">
        <ul className="lnk-conta-lista">
          {newsletters.map((n) => {
            const on = conta.newsletters[n];
            return (
              <li key={n}>
                <span>{NOMES_NEWSLETTER[n]}<small>{RITMO_NEWSLETTER[n]}</small></span>
                <Botao variante={on ? 'quieto' : 'acao'} carregando={ocupado === n}
                  onClick={() => fazer(n, () => chamarConta('/consentimentos', 'POST', { finalidade: FINALIDADE_DA_NEWSLETTER[n], aceito: !on }), on ? `Inscrição na ${NOMES_NEWSLETTER[n]} cancelada.` : 'Inscrição confirmada.')
                    .then((ok) => ok && enviarEvento(on ? 'newsletter_cancelada' : 'newsletter_assinada', { newsletter: n, origem: 'conta' }))}>
                  {on ? 'Cancelar inscrição' : 'Assinar'}
                </Botao>
              </li>
            );
          })}
          <li>
            <span>Alertas de campanhas<small>Um e-mail por dia quando houver campanha dos programas e tipos que você escolheu.</small></span>
            <Botao variante={conta.alertas_consentidos ? 'quieto' : 'acao'} carregando={ocupado === 'alertas'}
              onClick={() => fazer('alertas', () => chamarConta('/consentimentos', 'POST', { finalidade: 'alertas_campanhas', aceito: !conta.alertas_consentidos }), conta.alertas_consentidos ? 'Alertas desligados.' : 'Alertas autorizados.')}>
              {conta.alertas_consentidos ? 'Parar de receber' : 'Autorizar alertas'}
            </Botao>
          </li>
        </ul>
      </Painel>
      </div>
      <div>
      <Painel titulo="Seus dados" id="perfil">
        <div className="lnk-pilha">
          {conta.perfil.telefone ? <p className="lnk-conta-nota">WhatsApp para entrar: <strong>{conta.perfil.telefone}</strong></p> : null}
          <CampoTexto id="c-email" rotulo="E-mail para newsletters (opcional)" type="email" autoComplete="email" inputMode="email" maxLength={254} value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })}
            ajuda={conta.perfil.telefone ? 'Usado só para enviar as newsletters que você marcar.' : 'É por ele que você entra hoje.'} />
          <CampoTexto id="c-nome" rotulo="Nome" autoComplete="name" maxLength={120} value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} />
          <fieldset className="lnk-conta-opcoes">
            <legend>Como você acompanha fidelidade?</legend>
            <Radio name="c-perfil" checked={p.perfil === 'consumidor'} onChange={() => setP({ ...p, perfil: 'consumidor' })} rotulo="Como consumidor" />
            <Radio name="c-perfil" checked={p.perfil === 'profissional'} onChange={() => setP({ ...p, perfil: 'profissional' })} rotulo="Como profissional" />
          </fieldset>
          {p.perfil === 'profissional' ? (
            <div className="lnk-campos-linha">
              <CampoTexto id="c-cargo" rotulo="Cargo (opcional)" maxLength={120} value={p.cargo} onChange={(e) => setP({ ...p, cargo: e.target.value })} />
              <CampoTexto id="c-empresa" rotulo="Empresa (opcional)" maxLength={120} value={p.empresa} onChange={(e) => setP({ ...p, empresa: e.target.value })} />
              <Selecao id="c-area" rotulo="Área (opcional)" value={p.area} onChange={(e) => setP({ ...p, area: e.target.value })} opcoes={[{ valor: '', rotulo: 'Não informar' }, ...AREAS.map((a) => ({ valor: a, rotulo: NOMES_AREA[a] }))]} />
            </div>
          ) : null}
          <div className="lnk-conta-acoes"><Botao variante="acao" carregando={ocupado === 'perfil'} onClick={salvarPerfil}>Salvar</Botao></div>
        </div>
      </Painel>

      <Painel titulo="Meus dados" id="meus-dados">
        <div className="lnk-pilha">
          <div className="lnk-conta-acoes">
            <BotaoLink href="/api/publico/conta/dados" icone="download">Baixar meus dados (JSON)</BotaoLink>
            <Botao icone="log-out" onClick={async () => { await chamarConta('/sair', 'POST', {}); window.location.assign('/'); }}>Sair</Botao>
          </div>
          <div className="lnk-conta-cartao lnk-conta-perigo">
            <h3 className="lnk-painel__titulo">Excluir conta</h3>
            <p>Seus dados de cadastro são apagados na hora e você sai de todas as listas de envio. Fica só o registro anônimo das autorizações que você deu, como exige a lei.</p>
            <CampoTexto id="c-excluir" rotulo="Para confirmar, digite EXCLUIR" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoComplete="off" />
            <div className="lnk-conta-acoes">
              <Botao variante="perigo" icone="trash-2" disabled={confirmacao !== 'EXCLUIR'} carregando={ocupado === 'excluir'}
                onClick={async () => {
                  setOcupado('excluir');
                  const r = await chamarConta('', 'DELETE', { confirmacao });
                  setOcupado(null);
                  if (!r.ok) { setErro(mensagemDeErro(r)); return; }
                  window.location.assign('/?conta_excluida=1');
                }}>Excluir minha conta</Botao>
            </div>
          </div>
        </div>
      </Painel>
      </div>
      </div>

      <Painel titulo="Histórico de consentimentos" id="consentimentos" subtitulo="Cada escolha fica registrada com o texto que você viu. Desfazer cria um registro novo; nada é apagado.">
        {conta.consentimentos.length ? (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Tabela de consentimentos">
            <table className="lnk-tabela lnk-conta-historico">
              <thead><tr><th scope="col">Quando</th><th scope="col">Finalidade</th><th scope="col">Escolha</th><th scope="col">Onde</th><th scope="col">Texto exibido</th></tr></thead>
              <tbody>
                {conta.consentimentos.map((c, i) => (
                  <tr key={i}>
                    <td>{dataHora(c.em)}</td>
                    <td>{NOMES_FINALIDADE[c.finalidade as Finalidade] ?? c.finalidade}</td>
                    <td>{c.aceito ? 'Autorizou' : 'Revogou'}</td>
                    <td>{ORIGEM[c.origem] ?? c.origem}</td>
                    <td>{c.texto} <small>({c.versao})</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p>Nenhum consentimento registrado.</p>}
      </Painel>
    </div>
  );
}
