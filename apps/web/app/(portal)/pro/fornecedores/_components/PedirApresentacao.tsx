'use client';
// Pedido de apresentação a um fornecedor (sem Conta LN). Consentimento ao fornecedor separado e SEMPRE desmarcado no início.
// Nada é enviado por e-mail: a confirmação aparece só na tela.
import { useState, type FormEvent } from 'react';
import { Botao, Caixa, CampoTexto } from '@ln/ui';

const EMAIL_INVALIDO = 'Confira o e-mail. Ele precisa ter o formato nome@dominio.com.';
const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export function PedirApresentacao({ slug, nome, textoConsentimento }: { slug: string; nome: string; textoConsentimento: string }) {
  const [campos, setCampos] = useState({ nome: '', email: '', empresa: '', cargo: '', mensagem: '', site: '' });
  const [consentiu, setConsentiu] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const muda = (k: keyof typeof campos) => (e: { target: { value: string } }) => setCampos((c) => ({ ...c, [k]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (campos.nome.trim().length < 2) { setErro('Informe seu nome.'); return; }
    if (!emailValido(campos.email)) { setErro(EMAIL_INVALIDO); return; }
    setErro(null);
    setEnviando(true);
    try {
      const r = await fetch(`/api/publico/fornecedores/${slug}/apresentacao`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ ...campos, consentimento_patrocinador: consentiu }),
      });
      if (r.ok) { setEnviado(true); return; }
      const corpo = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
      setErro(r.status === 429 ? 'Muitas tentativas. Tente novamente mais tarde.' : corpo?.error?.message ?? 'Não foi possível enviar agora. Tente de novo em instantes.');
    } catch {
      setErro('Não foi possível enviar agora. Tente de novo em instantes.');
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    return <p className="lnf-ok" role="status">Pedido recebido. A equipe da LN vai encaminhar sua apresentação para {nome}. Nenhum e-mail de confirmação é enviado por enquanto.</p>;
  }
  return (
    <form className="lnf-form" onSubmit={enviar} noValidate>
      <CampoTexto id="pa-nome" rotulo="Nome" autoComplete="name" required maxLength={120} value={campos.nome} onChange={muda('nome')} />
      <CampoTexto id="pa-email" rotulo="E-mail profissional" type="email" inputMode="email" autoComplete="email" required maxLength={320} value={campos.email} onChange={muda('email')} />
      <CampoTexto id="pa-empresa" rotulo="Empresa (opcional)" autoComplete="organization" maxLength={120} value={campos.empresa} onChange={muda('empresa')} />
      <CampoTexto id="pa-cargo" rotulo="Cargo (opcional)" autoComplete="organization-title" maxLength={120} value={campos.cargo} onChange={muda('cargo')} />
      <CampoTexto id="pa-mensagem" rotulo="Mensagem (opcional)" multilinha rows={4} maxLength={2000} value={campos.mensagem} onChange={muda('mensagem')} ajuda="Conte o que você procura. Até 2000 caracteres." />
      <div className="lnf-armadilha" aria-hidden="true">
        <label htmlFor="pa-site">Não preencha este campo</label>
        <input id="pa-site" name="site" tabIndex={-1} autoComplete="off" value={campos.site} onChange={muda('site')} />
      </div>
      <Caixa checked={consentiu} onChange={(e) => setConsentiu(e.target.checked)} rotulo={textoConsentimento} ajuda="Opcional. Sem essa autorização, a LN recebe o pedido mas não repassa seus dados." />
      {erro ? <p className="lnk-campo__erro" role="alert">{erro}</p> : null}
      <Botao type="submit" variante="acao" carregando={enviando}>Pedir apresentação</Botao>
      <p className="lnk-campo__ajuda">Não precisa ter conta na LN. <a href="/privacidade">Política de privacidade</a></p>
    </form>
  );
}
