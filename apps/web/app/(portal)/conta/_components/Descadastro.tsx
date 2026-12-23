'use client';
import { useState } from 'react';
import { Botao, BotaoLink } from '@ln/ui';
import { mensagemDeErro, type RespostaApi } from './api';

const NOMES: Record<string, string> = { the_loyal: 'da The Loyal', the_loyal_pro: 'da The Loyal Pro', alertas: 'dos alertas de campanha' };

export function Descadastro({ token }: { token: string }) {
  const [estado, setEstado] = useState<{ ok?: string; erro?: string }>({});
  const [indo, setIndo] = useState(false);
  async function confirmar() {
    setIndo(true);
    const res = await fetch(`/api/publico/conta/descadastro?t=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => null);
    const corpo = res ? await res.json().catch(() => ({})) : {};
    setIndo(false);
    if (!res?.ok) { setEstado({ erro: mensagemDeErro({ ok: false, status: res?.status ?? 0, corpo } as RespostaApi) }); return; }
    setEstado({ ok: (corpo as { alvo?: string }).alvo ?? '' });
  }
  if (estado.ok !== undefined) {
    return (
      <div className="lnk-conta-cartao" role="status">
        <p>Pronto. Você não recebe mais os e-mails {NOMES[estado.ok] ?? 'desta lista'}.</p>
        <BotaoLink href="/conta">Gerenciar inscrições na minha conta</BotaoLink>
      </div>
    );
  }
  return (
    <div className="lnk-conta-cartao">
      {estado.erro || !token ? <p className="lnk-campo__erro" role="alert">{estado.erro ?? 'Link de descadastro inválido.'}</p> : <p>Confirme para parar de receber estes e-mails. Você pode assinar de novo quando quiser.</p>}
      {token ? <Botao variante="acao" carregando={indo} onClick={confirmar}>Confirmar descadastro</Botao> : <BotaoLink href="/conta">Gerenciar inscrições na minha conta</BotaoLink>}
    </div>
  );
}
