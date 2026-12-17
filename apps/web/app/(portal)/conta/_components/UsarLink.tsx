'use client';
import { useState } from 'react';
import { Botao, BotaoLink } from '@ln/ui';
import { chamarConta, mensagemDeErro } from './api';

export function UsarLink({ token }: { token: string }) {
  const [erro, setErro] = useState<string | null>(token ? null : 'Este link não vale mais. Peça um novo.');
  const [indo, setIndo] = useState(false);
  async function entrar() {
    setIndo(true);
    const r = await chamarConta<{ destino: string }>('/link', 'POST', { token });
    if (!r.ok) { setIndo(false); setErro(mensagemDeErro(r)); return; }
    window.location.replace(r.corpo.destino);
  }
  return (
    <div className="lnk-conta-cartao">
      {erro ? (
        <>
          <p className="lnk-campo__erro" role="alert">{erro}</p>
          <BotaoLink href="/conta/entrar" variante="acao">Pedir um novo link</BotaoLink>
        </>
      ) : (
        <>
          <p>O link vale por 15 minutos e só pode ser usado uma vez.</p>
          <Botao variante="acao" carregando={indo} onClick={entrar}>Entrar na minha conta</Botao>
        </>
      )}
    </div>
  );
}
