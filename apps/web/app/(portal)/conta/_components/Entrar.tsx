'use client';
// Etapa 1 do cadastro e entrada (W6): e-mail + link mágico, ou senha. A resposta é a mesma exista ou não a conta.
// Nada é enviado por e-mail ainda: fora da produção a tela mostra o link para teste.
import { useState } from 'react';
import { Botao, CampoTexto, Icone } from '@ln/ui';
import { EMAIL_INVALIDO, chamarConta, emailValido, mensagemDeErro } from './api';

export function Entrar({ destino }: { destino: string | null }) {
  const [modo, setModo] = useState<'link' | 'senha'>('link');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<{ teste?: string } | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!emailValido(email)) { setErro(EMAIL_INVALIDO); return; }
    setEnviando(true);
    if (modo === 'link') {
      const r = await chamarConta<{ link_de_teste?: string }>('/entrar', 'POST', { email, ...(destino ? { destino } : {}) });
      setEnviando(false);
      if (!r.ok) { setErro(mensagemDeErro(r)); return; }
      setEnviado({ teste: r.corpo.link_de_teste });
      return;
    }
    const r = await chamarConta<{ destino: string }>('/entrar/senha', 'POST', { email, senha, ...(destino ? { destino } : {}) });
    setEnviando(false);
    if (!r.ok) { setErro(mensagemDeErro(r)); return; }
    window.location.assign(r.corpo.destino);
  }

  if (enviado) {
    return (
      <div className="lnk-conta-cartao" role="status">
        <Icone nome="mail" tamanho={28} />
        <h2 className="lnk-painel__titulo">Confira seu e-mail</h2>
        <p>Se o endereço estiver certo, você recebe um link para entrar. Ele vale por 15 minutos e só pode ser usado uma vez.</p>
        {enviado.teste ? (
          <p className="lnk-conta-nota" data-testid="link-de-teste">
            <strong>Ambiente de teste.</strong> O envio de e-mail está desligado. <a href={enviado.teste}>Abrir o link de entrada</a>
          </p>
        ) : null}
        <Botao onClick={() => setEnviado(null)}>Usar outro e-mail</Botao>
      </div>
    );
  }

  return (
    <form className="lnk-conta-cartao" onSubmit={enviar} noValidate>
      <CampoTexto id="conta-email" rotulo="E-mail" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} erro={erro && modo === 'link' ? erro : undefined} />
      {modo === 'senha' ? (
        <CampoTexto id="conta-senha" rotulo="Senha" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} erro={erro ?? undefined} />
      ) : null}
      <div className="lnk-conta-acoes">
        <Botao type="submit" variante="acao" carregando={enviando}>{modo === 'link' ? 'Continuar com link mágico' : 'Entrar'}</Botao>
        <Botao onClick={() => { setModo(modo === 'link' ? 'senha' : 'link'); setErro(null); }}>{modo === 'link' ? 'Usar senha' : 'Usar link mágico'}</Botao>
      </div>
      <p className="lnk-campo__ajuda">A senha é opcional: você cria uma na sua conta depois do primeiro acesso.</p>
    </form>
  );
}
