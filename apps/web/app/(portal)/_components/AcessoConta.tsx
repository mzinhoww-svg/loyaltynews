'use client';
// LN 2027 (flag lnContaCabecalho, alternativa pedida pelo dono em 17/12/2026): acesso à Conta LN do leitor no cabeçalho.
// Sem sessão: "Entrar" (ícone de pessoa + texto) para /conta/entrar. Com sessão do leitor: "Minha conta" para /conta.
// O HTML do servidor sai sempre como "Entrar": a home e as seções têm cache público de 60 s na borda, então o rótulo
// não pode depender do cookie do leitor (o cookie ln_leitor é HttpOnly). Depois de montar, o navegador pergunta à API
// da conta (mesmo padrão do "Seguir programa") e troca para "Minha conta" quando há sessão. O "Entrar" do rodapé segue indo ao Studio.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icone } from '@ln/ui';

/** Uma pergunta por carregamento de página, compartilhada pela barra e pelo painel do Menu. */
let sessaoPendente: Promise<boolean> | null = null;
function temSessao(): Promise<boolean> {
  sessaoPendente ??= fetch('/api/publico/conta', { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
    .then((r) => r.ok)
    .catch(() => false);
  return sessaoPendente;
}

/**
 * `noPainel`: item do painel do Menu (celular e tablet). Vai como <a> comum: o painel do cabeçalho fecha com a navegação completa
 * (um <Link> dentro do `panelExtra` deixaria o painel aberto por cima da página nova).
 */
export function AcessoConta({ noPainel = false }: { noPainel?: boolean }) {
  const [logado, setLogado] = useState(false);
  useEffect(() => {
    let vivo = true;
    void temSessao().then((s) => { if (vivo) setLogado(s); });
    return () => { vivo = false; };
  }, []);
  const href = logado ? '/conta' : '/conta/entrar';
  const rotulo = logado ? 'Minha conta' : 'Entrar';
  const conteudo = (
    <>
      <Icone nome="user-round" tamanho={18} />
      {/* Abaixo de 480 px a barra mostra só o ícone; o texto fica para leitores de tela (nome acessível do link). */}
      <span className="pt-conta-acesso__texto">{rotulo}</span>
    </>
  );
  return noPainel
    ? <a href={href} className="pt-conta-acesso pt-conta-acesso--painel" data-sessao={logado ? 'sim' : 'nao'}>{conteudo}</a>
    : <Link href={href} className="pt-conta-acesso" data-sessao={logado ? 'sim' : 'nao'}>{conteudo}</Link>;
}
