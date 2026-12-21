'use client';
// Inscrição no webinar sem a Conta LN: nome, e-mail, empresa e cargo. O consentimento ao patrocinador é separado, desmarcado e só
// aparece quando há patrocinador, com o mesmo texto que fica guardado. Nada é enviado por e-mail: a confirmação é nesta tela.
import { useState } from 'react';
import { Botao, Caixa, CampoTexto, Icone } from '@ln/ui';
import { enviarEvento } from '@/lib/ln/eventos';

type Resposta = { status?: 'inscrito'; url_transmissao?: string; url_gravacao?: string; error?: { message?: string } };
const ERRO_GERAL = 'Não foi possível concluir a inscrição agora. Tente de novo em instantes.';
const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export function Inscricao({ slug, gravado, patrocinador, textoConsentimento }: { slug: string; gravado: boolean; patrocinador: string | null; textoConsentimento: string | null }) {
  const [campos, setCampos] = useState({ nome: '', email: '', empresa: '', cargo: '', site: '' });
  const [consentiu, setConsentiu] = useState(false);
  const [erros, setErros] = useState<{ nome?: string; email?: string; geral?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState<Resposta | null>(null);
  const muda = (k: keyof typeof campos) => (e: { target: { value: string } }) => setCampos((c) => ({ ...c, [k]: e.target.value }));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const novos: typeof erros = {};
    if (campos.nome.trim().length < 2) novos.nome = 'Informe seu nome.';
    if (!emailValido(campos.email)) novos.email = 'Confira o e-mail. Ele precisa ter o formato nome@dominio.com.';
    setErros(novos);
    if (novos.nome || novos.email) return;
    setEnviando(true);
    try {
      const r = await fetch(`/api/publico/webinars/${encodeURIComponent(slug)}/inscricao`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          nome: campos.nome, email: campos.email, empresa: campos.empresa || undefined, cargo: campos.cargo || undefined,
          consentimento_patrocinador: patrocinador ? consentiu : false, ...(campos.site ? { site: campos.site } : {}),
        }),
      });
      const corpo = (await r.json().catch(() => ({}))) as Resposta;
      if (!r.ok) { setErros({ geral: corpo.error?.message ?? ERRO_GERAL }); return; }
      setFeito(corpo);
      enviarEvento('webinar_inscricao', { webinar_slug: slug, consentiu_patrocinador: patrocinador ? consentiu : false });
    } catch {
      setErros({ geral: ERRO_GERAL });
    } finally {
      setEnviando(false);
    }
  }

  if (feito) {
    const link = feito.url_transmissao ?? feito.url_gravacao ?? null;
    return (
      <div className="lnw-form lnw-confirmacao" role="status" data-testid="webinar-inscrito">
        <Icone nome="circle-check" tamanho={28} />
        <h2 className="lnk-painel__titulo">Inscrição confirmada</h2>
        {gravado ? (
          <p>{link ? 'A gravação está liberada. Guarde este link.' : 'A gravação ainda está sendo preparada. Volte a esta página em breve.'}</p>
        ) : (
          <p>{link ? 'Guarde o link abaixo: é por ele que você entra na transmissão no dia e na hora marcados.' : 'O link da transmissão ainda não foi definido. Perto do horário, volte a esta página e confirme de novo com o mesmo e-mail para receber o link.'}</p>
        )}
        {link ? <a className="lnk-btn lnk-btn--acao" href={link} target="_blank" rel="noopener noreferrer">{gravado ? 'Assistir à gravação' : 'Abrir a transmissão'}</a> : null}
        <p className="lnk-campo__ajuda">Não enviamos e-mail de confirmação por enquanto.</p>
      </div>
    );
  }

  return (
    <form className="lnw-form" onSubmit={enviar} noValidate aria-labelledby="lnw-form-titulo">
      <h2 className="lnk-painel__titulo" id="lnw-form-titulo">{gravado ? 'Assista à gravação' : 'Inscreva-se'}</h2>
      <p className="lnk-campo__ajuda">Não precisa de conta. Leva menos de um minuto.</p>
      <CampoTexto id="lnw-nome" rotulo="Nome" name="nome" autoComplete="name" required maxLength={120} value={campos.nome} onChange={muda('nome')} erro={erros.nome} />
      <CampoTexto id="lnw-email" rotulo="E-mail" name="email" type="email" autoComplete="email" inputMode="email" required maxLength={320} value={campos.email} onChange={muda('email')} erro={erros.email} />
      <div className="lnw-linha">
        <CampoTexto id="lnw-empresa" rotulo="Empresa (opcional)" name="empresa" autoComplete="organization" maxLength={120} value={campos.empresa} onChange={muda('empresa')} />
        <CampoTexto id="lnw-cargo" rotulo="Cargo (opcional)" name="cargo" autoComplete="organization-title" maxLength={120} value={campos.cargo} onChange={muda('cargo')} />
      </div>
      {/* armadilha de robô: escondida de pessoas e leitores de tela */}
      <div className="lnw-armadilha" aria-hidden="true">
        <label htmlFor="lnw-site">Site</label>
        <input id="lnw-site" name="site" tabIndex={-1} autoComplete="off" value={campos.site} onChange={muda('site')} />
      </div>
      {patrocinador && textoConsentimento ? (
        <Caixa
          rotulo={textoConsentimento}
          ajuda="Opcional. Sem marcar, sua inscrição vale do mesmo jeito e seus dados ficam só com a LoyaltyNews."
          name="consentimento_patrocinador"
          checked={consentiu}
          onChange={(e) => setConsentiu(e.target.checked)}
        />
      ) : null}
      {erros.geral ? <p className="lnk-campo__erro" role="alert">{erros.geral}</p> : null}
      <div>
        <Botao type="submit" variante="acao" carregando={enviando}>{gravado ? 'Liberar a gravação' : 'Confirmar inscrição'}</Botao>
      </div>
    </form>
  );
}
