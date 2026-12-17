'use client';
// Etapa 1 do cadastro e entrada: celular + código de 6 números enviado pelo WhatsApp da LN.
// O e-mail não serve para entrar: é pedido depois, só para quem quer newsletter.
// Fora da produção a tela mostra o código para teste.
import { useState } from 'react';
import { Botao, CampoTexto, Icone } from '@ln/ui';
import { chamarConta, mensagemDeErro } from './api';

type Pedido = { status: 'enviado' | 'recebido' | 'confirmar_whatsapp'; telefone: string; wa_link?: string; codigo_de_teste?: string };

export function Entrar({ destino }: { destino: string | null }) {
  const [telefone, setTelefone] = useState('');
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [pedido, setPedido] = useState<Pedido | null>(null);

  async function pedirCodigo() {
    setErro(null);
    setEnviando(true);
    const r = await chamarConta<Pedido>('/entrar/whatsapp', 'POST', { telefone, ...(destino ? { destino } : {}) });
    setEnviando(false);
    if (!r.ok) { setErro(mensagemDeErro(r)); return; }
    // "Já mandei" e o WhatsApp ainda não confirmou: avisa em vez de redesenhar a mesma tela sem resposta
    if (pedido?.status === 'confirmar_whatsapp' && r.corpo.status === 'confirmar_whatsapp') {
      setPedido(r.corpo);
      setErro('Ainda não recebemos sua mensagem no WhatsApp da LN. Toque em "Abrir o WhatsApp", envie a mensagem que já vem escrita e tente de novo em alguns segundos.');
      return;
    }
    setPedido(r.corpo);
    setCodigo('');
  }

  async function usarCodigo(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!/^\d{6}$/.test(codigo.trim())) { setErro('O código tem 6 números.'); return; }
    setEnviando(true);
    const r = await chamarConta<{ destino: string }>('/entrar/codigo', 'POST', { telefone, codigo: codigo.trim() });
    setEnviando(false);
    if (!r.ok) { setErro(mensagemDeErro(r)); return; }
    window.location.assign(r.corpo.destino);
  }

  function trocarNumero() { setPedido(null); setCodigo(''); setErro(null); }

  if (pedido?.status === 'confirmar_whatsapp') {
    return (
      <div className="lnk-conta-cartao" role="status">
        <Icone nome="lock" tamanho={28} />
        <h2 className="lnk-painel__titulo">Confirme pelo WhatsApp</h2>
        <p>
          É a primeira vez deste número com a LN. Toque no botão, envie a mensagem que já vem escrita e volte aqui.
          Assim o WhatsApp libera o envio do seu código para <strong>{pedido.telefone}</strong>.
        </p>
        <div className="lnk-conta-acoes">
          <a className="lnk-btn lnk-btn--acao" data-testid="abrir-whatsapp" href={pedido.wa_link} target="_blank" rel="noopener noreferrer">Abrir o WhatsApp</a>
          <Botao onClick={pedirCodigo} carregando={enviando}>Já mandei, receber código</Botao>
        </div>
        {erro ? <p className="lnk-campo__erro" role="alert">{erro}</p> : null}
        <Botao onClick={trocarNumero}>Usar outro número</Botao>
      </div>
    );
  }

  if (pedido) {
    return (
      <form className="lnk-conta-cartao" onSubmit={usarCodigo} noValidate>
        <Icone nome="lock" tamanho={28} />
        <h2 className="lnk-painel__titulo">Digite o código</h2>
        <p>
          {pedido.status === 'enviado'
            ? <>Mandamos um código de 6 números pelo WhatsApp para <strong>{pedido.telefone}</strong>. Ele vale por 10 minutos.</>
            : <>Seu código para <strong>{pedido.telefone}</strong> vale por 10 minutos.</>}
        </p>
        {pedido.codigo_de_teste ? (
          <p className="lnk-conta-nota" data-testid="codigo-de-teste">
            <strong>Ambiente de teste.</strong> O envio pelo WhatsApp está desligado. Código: <code>{pedido.codigo_de_teste}</code>
          </p>
        ) : null}
        <CampoTexto
          id="conta-codigo"
          rotulo="Código"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
          erro={erro ?? undefined}
        />
        <div className="lnk-conta-acoes">
          <Botao type="submit" variante="acao" carregando={enviando}>Entrar</Botao>
          <Botao onClick={pedirCodigo} disabled={enviando}>Mandar outro código</Botao>
        </div>
        <Botao onClick={trocarNumero}>Usar outro número</Botao>
      </form>
    );
  }

  return (
    <form className="lnk-conta-cartao" onSubmit={(e) => { e.preventDefault(); void pedirCodigo(); }} noValidate>
      <CampoTexto
        id="conta-telefone"
        rotulo="Celular com WhatsApp"
        type="tel"
        autoComplete="tel-national"
        inputMode="tel"
        placeholder="(11) 9 9999-8888"
        required
        value={telefone}
        onChange={(e) => setTelefone(e.target.value)}
        erro={erro ?? undefined}
      />
      <div className="lnk-conta-acoes">
        <Botao type="submit" variante="acao" carregando={enviando}>Receber código no WhatsApp</Botao>
      </div>
      <p className="lnk-campo__ajuda">Você recebe um código de 6 números no WhatsApp e digita aqui. Sem senha.</p>
    </form>
  );
}
