'use client';
// Formulário de download do estudo: nome e e-mail obrigatórios; empresa e cargo opcionais. Funciona sem a Conta LN.
// O consentimento ao patrocinador é separado e começa desmarcado (só aparece quando há patrocinador). Nada é enviado por e-mail:
// o PDF baixa na hora (fetch, arquivo e link) e a confirmação aparece na tela.
import { useState } from 'react';
import { Botao, Caixa, CampoTexto } from '@ln/ui';
import { enviarEvento } from '@/lib/ln/eventos';

type Campos = { nome: string; email: string; empresa: string; cargo: string };
const ERRO_GERAL = 'Não foi possível baixar agora. Tente de novo em instantes.';
const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export function Baixar({ slug, titulo, consentimento, inicial, chamada = 'Baixe o estudo', ajuda = 'Preencha para baixar o PDF. Não precisa de conta.', botao = 'Baixar PDF', id = 'form-estudo' }: {
  slug: string; titulo: string; consentimento: string | null; inicial: Campos | null;
  /** Textos do formulário; a página do Anuário troca os três. */
  chamada?: string; ajuda?: string; botao?: string; id?: string;
}) {
  const [campos, setCampos] = useState<Campos>(inicial ?? { nome: '', email: '', empresa: '', cargo: '' });
  const [consentiu, setConsentiu] = useState(false);
  const [site, setSite] = useState('');
  const [erros, setErros] = useState<Partial<Record<keyof Campos | 'geral', string>>>({});
  const [enviando, setEnviando] = useState(false);
  const [pronto, setPronto] = useState(false);
  const muda = (k: keyof Campos) => (ev: { target: { value: string } }) => setCampos((c) => ({ ...c, [k]: ev.target.value }));

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    const novos: typeof erros = {};
    if (campos.nome.trim().length < 2) novos.nome = 'Informe seu nome.';
    if (!emailValido(campos.email)) novos.email = 'Confira o e-mail. Ele precisa ter o formato nome@dominio.com.';
    setErros(novos);
    if (Object.keys(novos).length) return;
    setEnviando(true);
    try {
      const r = await fetch(`/api/publico/estudos/${slug}/baixar`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          nome: campos.nome, email: campos.email, empresa: campos.empresa || undefined, cargo: campos.cargo || undefined,
          consentimento_patrocinador: consentimento ? consentiu : false, ...(site ? { site } : {}),
        }),
      });
      if (r.ok && r.headers.get('content-type') === 'application/pdf') {
        const url = URL.createObjectURL(await r.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
        setPronto(true);
        enviarEvento('estudo_download', { estudo_slug: slug, perfil: inicial ? 'conta' : 'visitante' });
        return;
      }
      if (r.ok) { setPronto(true); enviarEvento('estudo_download', { estudo_slug: slug, perfil: inicial ? 'conta' : 'visitante' }); return; }
      const corpo = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
      setErros({ geral: corpo?.error?.message ?? ERRO_GERAL });
    } catch {
      setErros({ geral: ERRO_GERAL });
    } finally {
      setEnviando(false);
    }
  }

  if (pronto) {
    return (
      <section className="lne-form" aria-live="polite" data-testid="estudo-pronto">
        <h2>Download iniciado</h2>
        <p className="lne-ok">Pronto. O PDF de <strong>{titulo}</strong> está sendo baixado no seu aparelho.</p>
        <p className="lnk-campo__ajuda">Se o download não começou, baixe de novo pelo botão abaixo.</p>
        <Botao onClick={() => setPronto(false)}>Baixar de novo</Botao>
      </section>
    );
  }

  return (
    <form className="lne-form" onSubmit={enviar} noValidate aria-labelledby={id} data-testid="estudo-formulario">
      <h2 id={id}>{chamada}</h2>
      <p className="lnk-campo__ajuda">{ajuda}</p>
      <CampoTexto id="estudo-nome" rotulo="Nome" autoComplete="name" required maxLength={120} value={campos.nome} onChange={muda('nome')} erro={erros.nome} />
      <CampoTexto id="estudo-email" rotulo="E-mail" type="email" autoComplete="email" inputMode="email" required maxLength={320} value={campos.email} onChange={muda('email')} erro={erros.email} />
      <CampoTexto id="estudo-empresa" rotulo="Empresa (opcional)" autoComplete="organization" maxLength={120} value={campos.empresa} onChange={muda('empresa')} />
      <CampoTexto id="estudo-cargo" rotulo="Cargo (opcional)" autoComplete="organization-title" maxLength={120} value={campos.cargo} onChange={muda('cargo')} />
      <div className="lne-armadilha" aria-hidden="true">
        <label htmlFor="estudo-site">Não preencha este campo</label>
        <input id="estudo-site" name="site" tabIndex={-1} autoComplete="off" value={site} onChange={(ev) => setSite(ev.target.value)} />
      </div>
      {consentimento ? (
        <Caixa rotulo={consentimento} ajuda="Opcional. Você baixa o estudo mesmo sem marcar." checked={consentiu} onChange={(ev) => setConsentiu(ev.target.checked)} data-testid="estudo-consentimento" />
      ) : null}
      {erros.geral ? <p className="lnk-campo__erro" role="alert">{erros.geral}</p> : null}
      <div className="lnk-linha" style={{ gap: 12 }}>
        <Botao type="submit" variante="acao" carregando={enviando}>{botao}</Botao>
      </div>
    </form>
  );
}
