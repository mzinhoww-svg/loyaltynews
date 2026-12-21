'use client';
// Cadastro em etapas (W6, LN-3.03). O progresso fica salvo no servidor a cada "Continuar"; "Voltar" não perde nada.
// Entrada pelo celular (WhatsApp); o e-mail só é pedido para quem marca uma newsletter (etapa 4).
// Consumidor pula a etapa 3. Consentimentos: cada um separado e NENHUM pré-marcado (o estado inicial é sempre desmarcado).
import { useEffect, useRef, useState } from 'react';
import { Botao, Caixa, CampoTexto, FormularioEtapas, Icone, Radio, Selecao, SeloLogo } from '@ln/ui';
import { AREAS, NOMES_AREA, RITMO_NEWSLETTER, TEXTOS_CONSENTIMENTO, etapaAnterior, proximaEtapa, type Perfil } from '@/lib/ln/conta';
import { enviarEvento } from '@/lib/ln/eventos';
import type { ProgramaParaSeguir, ResumoConta } from '../../_lib/conta-ln';
import { EMAIL_INVALIDO, chamarConta, emailValido, mensagemDeErro } from './api';

const TOTAL = 4;

export function Cadastro({ inicial, programas, destino, comPro }: { inicial: ResumoConta; programas: ProgramaParaSeguir[]; destino: string | null; comPro: boolean }) {
  const [etapa, setEtapa] = useState(Math.min(4, Math.max(1, inicial.perfil.etapa)));
  const [nome, setNome] = useState(inicial.perfil.nome ?? '');
  const [email, setEmail] = useState(inicial.perfil.email ?? '');
  const [perfil, setPerfil] = useState<Perfil | null>((inicial.perfil.perfil as Perfil | null) ?? null);
  const [cargo, setCargo] = useState(inicial.perfil.cargo ?? '');
  const [empresa, setEmpresa] = useState(inicial.perfil.empresa ?? '');
  const [area, setArea] = useState(inicial.perfil.area ?? '');
  const [seguidos, setSeguidos] = useState<string[]>(inicial.favoritos.map((f) => f.slug));
  const [theLoyal, setTheLoyal] = useState(false);
  const [pro, setPro] = useState(false);
  const [alertas, setAlertas] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => { enviarEvento('cadastro_etapa_vista', { etapa, perfil: perfil ?? undefined }); }, [etapa]);

  // Heurística de abandono: a pessoa sai da página (fecha ou navega) antes de concluir. Uma vez por carregamento. Trocar de aba não
  // conta: quem vai ao WhatsApp ou ao e-mail e volta não abandonou.
  const etapaAtual = useRef(etapa);
  etapaAtual.current = etapa;
  const encerrado = useRef(false);
  useEffect(() => {
    const saiu = () => {
      if (encerrado.current) return;
      encerrado.current = true;
      enviarEvento('cadastro_abandonado', { ultima_etapa: etapaAtual.current });
    };
    window.addEventListener('pagehide', saiu);
    return () => window.removeEventListener('pagehide', saiu);
  }, []);

  const alternar = (slug: string) => setSeguidos((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));

  async function salvar(corpo: Record<string, unknown>): Promise<number | null> {
    setSalvando(true);
    setErro(null);
    const r = await chamarConta<{ etapa: number }>('', 'PATCH', corpo);
    setSalvando(false);
    if (!r.ok) { setErro(mensagemDeErro(r)); return null; }
    return r.corpo.etapa;
  }

  async function continuar() {
    if (etapa === 1) {
      if ((await salvar({ nome: nome || null, concluiu_etapa: 1 })) !== null) setEtapa(2);
      return;
    }
    if (etapa === 2) {
      if (!perfil) { setErro('Escolha uma opção para continuar.'); return; }
      if ((await salvar({ perfil, concluiu_etapa: 2 })) !== null) setEtapa(proximaEtapa(2, perfil));
      return;
    }
    if (etapa === 3) {
      if ((await salvar({ cargo: cargo || null, empresa: empresa || null, area: area || null, concluiu_etapa: 3 })) !== null) setEtapa(4);
      return;
    }
    const querNewsletter = theLoyal || (pro && comPro);
    if (querNewsletter) {
      if (!emailValido(email)) { setErro(EMAIL_INVALIDO); return; }
      if (email.trim() !== (inicial.perfil.email ?? '') && (await salvar({ email: email.trim() })) === null) return;
    }
    setSalvando(true);
    setErro(null);
    const passos = [
      chamarConta('/favoritos', 'PUT', { programas: seguidos }),
      ...(theLoyal ? [chamarConta('/consentimentos', 'POST', { finalidade: 'newsletter_the_loyal', aceito: true, origem: 'cadastro' })] : []),
      ...(pro && comPro ? [chamarConta('/consentimentos', 'POST', { finalidade: 'newsletter_the_loyal_pro', aceito: true, origem: 'cadastro' })] : []),
      ...(alertas ? [chamarConta('/consentimentos', 'POST', { finalidade: 'alertas_campanhas', aceito: true, origem: 'cadastro' })] : []),
    ];
    const rs = await Promise.all(passos);
    const falha = rs.find((r) => !r.ok);
    if (falha) { setSalvando(false); setErro(mensagemDeErro(falha)); return; }
    if (alertas) await Promise.all(seguidos.map((p) => chamarConta('/alertas', 'POST', { programa: p })));
    if ((await salvar({ concluiu_etapa: 4 })) === null) return;
    encerrado.current = true;
    enviarEvento('cadastro_concluido', { perfil: perfil ?? undefined, n_favoritos: seguidos.length, newsletters: [theLoyal && 'the_loyal', pro && 'the_loyal_pro'].filter(Boolean).join(',') || 'nenhuma' });
    window.location.assign(destino ?? '/conta?bem_vindo=1');
  }

  const voltar = etapa > 1 ? <Botao onClick={() => { setErro(null); setEtapa(etapaAnterior(etapa, perfil)); }}>Voltar</Botao> : null;
  const pular = etapa === 3 ? <Botao onClick={() => { setErro(null); void salvar({ concluiu_etapa: 3 }).then((e) => { if (e !== null) setEtapa(4); }); }}>Pular</Botao> : null;
  const acoes = (
    <>
      {voltar}
      {pular}
      <Botao variante="acao" carregando={salvando} onClick={continuar}>{etapa === 4 ? 'Concluir' : 'Continuar'}</Botao>
    </>
  );
  const erroTela = erro ? <p className="lnk-campo__erro" role="alert">{erro}</p> : null;

  if (etapa === 1) {
    return (
      <FormularioEtapas etapa={1} total={TOTAL} titulo="Crie sua conta na LN" beneficio="Receba alertas das campanhas dos seus programas e as newsletters que escolher." acoes={acoes}>
        <p className="lnk-conta-nota">{inicial.perfil.telefone ? <>WhatsApp confirmado: <strong>{inicial.perfil.telefone}</strong></> : <>E-mail confirmado: <strong>{inicial.perfil.email}</strong></>}</p>
        <CampoTexto id="cad-nome" rotulo="Nome (opcional)" autoComplete="name" maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)}
          ajuda="Você entra sempre com o código que chega no seu WhatsApp. Sem senha." />
        {erroTela}
      </FormularioEtapas>
    );
  }
  if (etapa === 2) {
    return (
      <FormularioEtapas etapa={2} total={TOTAL} titulo="Como você acompanha fidelidade?" beneficio="Isso ajuda a mandar conteúdo que faz sentido para você." acoes={acoes}>
        <fieldset className="lnk-conta-opcoes">
          <legend className="lnk-sr">Perfil</legend>
          <div className="lnk-conta-opcao"><Radio name="perfil" value="consumidor" checked={perfil === 'consumidor'} onChange={() => setPerfil('consumidor')} rotulo="Como consumidor" ajuda="Acumulo e uso pontos e milhas." /></div>
          <div className="lnk-conta-opcao"><Radio name="perfil" value="profissional" checked={perfil === 'profissional'} onChange={() => setPerfil('profissional')} rotulo="Como profissional" ajuda="Trabalho com programas, marcas ou fornecedores." /></div>
        </fieldset>
        {erroTela}
      </FormularioEtapas>
    );
  }
  if (etapa === 3) {
    return (
      <FormularioEtapas etapa={3} total={TOTAL} titulo="Conte um pouco sobre seu trabalho" beneficio="Isso ajuda a mandar conteúdo que faz sentido para você. Tudo aqui é opcional." acoes={acoes}>
        <div className="lnk-campos-linha">
          <CampoTexto id="cad-cargo" rotulo="Cargo" autoComplete="organization-title" maxLength={120} value={cargo} onChange={(e) => setCargo(e.target.value)} />
          <CampoTexto id="cad-empresa" rotulo="Empresa" autoComplete="organization" maxLength={120} value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
        </div>
        <Selecao id="cad-area" rotulo="Área" value={area} onChange={(e) => setArea(e.target.value)} opcoes={[{ valor: '', rotulo: 'Escolha (opcional)' }, ...AREAS.map((a) => ({ valor: a, rotulo: NOMES_AREA[a] }))]} />
        {erroTela}
      </FormularioEtapas>
    );
  }
  return (
    <FormularioEtapas etapa={4} total={TOTAL} titulo="Quais programas você quer acompanhar?" beneficio="Toque nos programas que você usa. Você muda isso quando quiser na sua conta." acoes={acoes}>
      {programas.length ? (
        <fieldset className="lnk-conta-opcoes">
          <legend>Programas <span className="lnk-conta-contagem">{seguidos.length ? `${seguidos.length} escolhido${seguidos.length > 1 ? 's' : ''}` : 'nenhum escolhido'}</span></legend>
          <ul className="lnk-programa-cards">
            {programas.map((p) => {
              const ativo = seguidos.includes(p.slug);
              return (
                <li key={p.slug}>
                  <button type="button" className={`lnk-programa-card${ativo ? ' is-ativo' : ''}`} aria-pressed={ativo} onClick={() => alternar(p.slug)}>
                    <SeloLogo nome={p.nome} src={p.logo} tamanho="grande" />
                    <span className="lnk-programa-card__nome">{p.nome}</span>
                    <span className="lnk-programa-card__marca" aria-hidden="true">{ativo ? <Icone nome="check" tamanho={16} /> : null}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ) : <p className="lnk-campo__ajuda">Nenhum programa publicado ainda.</p>}
      <fieldset className="lnk-conta-opcoes">
        <legend>Newsletters e alertas</legend>
        <Caixa checked={theLoyal} onChange={(e) => setTheLoyal(e.target.checked)} rotulo={TEXTOS_CONSENTIMENTO.newsletter_the_loyal.texto} ajuda={RITMO_NEWSLETTER.the_loyal} />
        {comPro ? <Caixa checked={pro} onChange={(e) => setPro(e.target.checked)} rotulo={TEXTOS_CONSENTIMENTO.newsletter_the_loyal_pro.texto} ajuda={RITMO_NEWSLETTER.the_loyal_pro} /> : null}
        <Caixa checked={alertas} onChange={(e) => setAlertas(e.target.checked)} rotulo={TEXTOS_CONSENTIMENTO.alertas_campanhas.texto} />
      </fieldset>
      {theLoyal || (pro && comPro) ? (
        <CampoTexto id="cad-email" rotulo="E-mail para a newsletter" type="email" autoComplete="email" inputMode="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)}
          ajuda="Usado só para enviar as newsletters que você marcou. Para entrar, continua valendo o WhatsApp." />
      ) : null}
      <p className="lnk-campo__ajuda">Nada é marcado por você. Cada escolha fica registrada separada e pode ser desfeita na sua conta. <a href="/privacidade">Política de privacidade</a></p>
      {erroTela}
    </FormularioEtapas>
  );
}
