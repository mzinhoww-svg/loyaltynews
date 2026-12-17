'use client';
// LN 2027, Fase 5 (flag lnPro): formulário da lista de interesse do Pro. Funciona sem a Conta LN (nome, e-mail, empresa, cargo e o que
// mais interessa); se houver sessão, o servidor liga o leitor. Nada é enviado por e-mail: a confirmação aparece só aqui na tela.
import { useState } from 'react';
import { Botao, CampoTexto, Icone } from '@ln/ui';
import { INTERESSES_PRO, ROTULO_INTERESSE_PRO, type InteressePro } from '@/lib/ln/pro';
import './pro-interesse.css';

const EMAIL_INVALIDO = 'Confira o e-mail. Ele precisa ter o formato nome@dominio.com.';
const FALHA = 'Não foi possível enviar agora. Tente de novo em instantes.';

export function ProInteresseForm({ titulo = 'Quero saber do LN Pro' }: { titulo?: string } = {}) {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [cargo, setCargo] = useState('');
  const [site, setSite] = useState('');
  const [interesses, setInteresses] = useState<InteressePro[]>([]);
  const [erros, setErros] = useState<{ nome?: string; email?: string; geral?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [pronto, setPronto] = useState(false);

  const alternar = (i: InteressePro) => setInteresses((atual) => (atual.includes(i) ? atual.filter((x) => x !== i) : [...atual, i]));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const novos: typeof erros = {};
    if (nome.trim().length < 2) novos.nome = 'Informe seu nome.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) novos.email = EMAIL_INVALIDO;
    setErros(novos);
    if (novos.nome || novos.email) return;
    setEnviando(true);
    try {
      const r = await fetch('/api/publico/pro/interesse', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ nome: nome.trim(), email: email.trim(), empresa: empresa.trim() || undefined, cargo: cargo.trim() || undefined, interesses, ...(site ? { site } : {}) }),
      });
      if (r.ok) { setPronto(true); return; }
      const corpo = (await r.json().catch(() => null)) as { error?: { message?: string; details?: { path?: string; message?: string }[] } } | null;
      const det = corpo?.error?.details?.find((d) => d.path === 'email');
      setErros(det ? { email: EMAIL_INVALIDO } : { geral: corpo?.error?.message ?? FALHA });
    } catch {
      setErros({ geral: FALHA });
    } finally {
      setEnviando(false);
    }
  }

  if (pronto) {
    return (
      <div className="lnpi-ok" role="status">
        <Icone nome="circle-check" tamanho={28} />
        <h3 className="lnk-painel__titulo">Você está na lista do LN Pro</h3>
        <p>Obrigado, {nome.trim().split(' ')[0]}. Guardamos o seu interesse. Por tempo limitado, o conteúdo Pro está grátis para quem tem a Conta LN.</p>
        <div className="lnpi-acoes">
          <a className="lnk-btn lnk-btn--acao" href="/conta/entrar?destino=/pro">Criar minha Conta LN</a>
        </div>
        <p className="lnpi-nota">Não enviamos e-mail de confirmação.</p>
      </div>
    );
  }

  return (
    <form className="lnpi-form" onSubmit={enviar} noValidate aria-labelledby="lnpi-titulo">
      <h3 id="lnpi-titulo" className="lnk-painel__titulo">{titulo}</h3>
      <p className="lnpi-nota">Não precisa de conta. Usamos estes dados só para falar do LN Pro com você.</p>
      <div className="lnpi-campos">
        <CampoTexto id="lnpi-nome" rotulo="Nome" name="nome" autoComplete="name" required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} />
        <CampoTexto id="lnpi-email" rotulo="E-mail" name="email" type="email" autoComplete="email" required maxLength={320} value={email} onChange={(e) => setEmail(e.target.value)} erro={erros.email} />
        <CampoTexto id="lnpi-empresa" rotulo="Empresa (opcional)" name="empresa" autoComplete="organization" maxLength={120} value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
        <CampoTexto id="lnpi-cargo" rotulo="Cargo (opcional)" name="cargo" autoComplete="organization-title" maxLength={120} value={cargo} onChange={(e) => setCargo(e.target.value)} />
      </div>
      <fieldset className="lnpi-interesses">
        <legend>O que mais interessa a você? (opcional)</legend>
        <div className="lnpi-opcoes">
          {INTERESSES_PRO.map((i) => (
            <label key={i} className="lnpi-opcao lnk-marca">
              <input type="checkbox" name="interesses" value={i} checked={interesses.includes(i)} onChange={() => alternar(i)} />
              <span>{ROTULO_INTERESSE_PRO[i]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="lnpi-armadilha" aria-hidden="true">
        <label htmlFor="lnpi-site">Não preencha este campo</label>
        <input id="lnpi-site" name="site" tabIndex={-1} autoComplete="off" value={site} onChange={(e) => setSite(e.target.value)} />
      </div>
      {erros.geral ? <p className="lnk-campo__erro" role="alert">{erros.geral}</p> : null}
      <div className="lnpi-acoes">
        <Botao type="submit" variante="acao" carregando={enviando}>Entrar na lista</Botao>
      </div>
    </form>
  );
}
