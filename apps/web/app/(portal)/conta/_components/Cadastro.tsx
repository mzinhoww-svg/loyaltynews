'use client';
// Cadastro em etapas (W6, LN-3.03). O progresso fica salvo no servidor a cada "Continuar"; "Voltar" não perde nada.
// Entrada pelo celular (WhatsApp); o e-mail só é pedido para quem marca uma newsletter (etapa 4).
// Consumidor pula a etapa 3. Consentimentos: cada um separado e NENHUM pré-marcado (o estado inicial é sempre desmarcado).
import { useEffect, useMemo, useState } from 'react';
import { Botao, Caixa, CampoTexto, FormularioEtapas, GrupoDeChips, Radio, Selecao } from '@ln/ui';
import { AREAS, NOMES_AREA, RITMO_NEWSLETTER, TEXTOS_CONSENTIMENTO, etapaAnterior, proximaEtapa, type Perfil } from '@/lib/ln/conta';
import { enviarEvento } from '@/lib/ln/eventos';
import type { ResumoConta } from '../../_lib/conta-ln';
import { EMAIL_INVALIDO, chamarConta, emailValido, mensagemDeErro } from './api';

const TOTAL = 4;

export function Cadastro({ inicial, programas, destino, comPro }: { inicial: ResumoConta; programas: { slug: string; nome: string }[]; destino: string | null; comPro: boolean }) {
  const [etapa, setEtapa] = useState(Math.min(4, Math.max(1, inicial.perfil.etapa)));
  const [nome, setNome] = useState(inicial.perfil.nome ?? '');
  const [email, setEmail] = useState(inicial.perfil.email ?? '');
  const [perfil, setPerfil] = useState<Perfil | null>((inicial.perfil.perfil as Perfil | null) ?? null);
  const [cargo, setCargo] = useState(inicial.perfil.cargo ?? '');
  const [empresa, setEmpresa] = useState(inicial.perfil.empresa ?? '');
  const [area, setArea] = useState(inicial.perfil.area ?? '');
  const [busca, setBusca] = useState('');
  const [seguidos, setSeguidos] = useState<string[]>(inicial.favoritos.map((f) => f.slug));
  const [theLoyal, setTheLoyal] = useState(false);
  const [pro, setPro] = useState(false);
  const [alertas, setAlertas] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => { enviarEvento('cadastro_etapa_vista', { etapa, perfil: perfil ?? undefined }); }, [etapa]);

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return programas.filter((p) => !q || p.nome.toLowerCase().includes(q) || seguidos.includes(p.slug));
  }, [busca, programas, seguidos]);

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
    <FormularioEtapas etapa={4} total={TOTAL} titulo="Quais programas você quer acompanhar?" beneficio="Escolha quantos quiser. Você muda isso quando quiser na sua conta." acoes={acoes}>
      <CampoTexto id="cad-busca" rotulo="Buscar programa" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="lnk-conta-programas">
        {programas.length ? (
          <GrupoDeChips legenda="Programas" opcoes={visiveis.map((p) => ({ valor: p.slug, rotulo: p.nome }))} ativos={seguidos}
            aoAlternar={(v) => setSeguidos((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]))} aoLimpar={() => setSeguidos([])} />
        ) : <p className="lnk-campo__ajuda">Nenhum programa publicado ainda.</p>}
      </div>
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
