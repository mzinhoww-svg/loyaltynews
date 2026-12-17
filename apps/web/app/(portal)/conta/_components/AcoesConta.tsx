'use client';
// LN-3.05: "Seguir programa" (página do programa) e "Criar alerta" (/campanhas e página da campanha). Sem conta, abre o cadastro e,
// ao concluir, volta para esta página com ?acao=... e aplica a ação pedida. Só aparece com a flag lnConta (quem usa decide no servidor).
import { useEffect, useRef, useState } from 'react';
import { Botao, useAviso } from '@ln/ui';
import { enviarEvento } from '@/lib/ln/eventos';
import type { TipoCampanha } from '@/lib/ln/campanhas';
import { chamarConta } from './api';

type Estado = 'carregando' | 'visitante' | 'nao' | 'sim';

function irParaCadastro(acao: string) {
  const u = new URL(window.location.href);
  u.searchParams.set('acao', acao);
  window.location.assign(`/conta/entrar?destino=${encodeURIComponent(u.pathname + u.search)}`);
}
function limparAcao() {
  const u = new URL(window.location.href);
  if (!u.searchParams.has('acao')) return false;
  u.searchParams.delete('acao');
  window.history.replaceState(null, '', u.pathname + u.search + u.hash);
  return true;
}

export function SeguirPrograma({ programa, nome }: { programa: string; nome: string }) {
  const [estado, setEstado] = useState<Estado>('carregando');
  const aviso = useAviso();
  const feito = useRef(false);
  async function seguir(sim: boolean) {
    const r = await chamarConta(`/favoritos/${programa}`, sim ? 'PUT' : 'DELETE');
    if (r.status === 401) { irParaCadastro('seguir'); return; }
    if (!r.ok) { aviso('Não foi possível salvar agora. Tente de novo em instantes.'); return; }
    setEstado(sim ? 'sim' : 'nao');
    enviarEvento(sim ? 'programa_seguido' : 'programa_desseguido', { program_slug: programa });
    aviso(sim ? 'Programa adicionado aos favoritos.' : `Você deixou de seguir ${nome}.`, sim ? () => void seguir(false) : undefined);
  }
  useEffect(() => {
    void chamarConta<{ favoritos: { slug: string }[] }>('', 'GET').then((r) => {
      if (!r.ok) { setEstado('visitante'); return; }
      const sim = r.corpo.favoritos.some((f) => f.slug === programa);
      setEstado(sim ? 'sim' : 'nao');
      if (!feito.current && new URL(window.location.href).searchParams.get('acao') === 'seguir') {
        feito.current = true;
        limparAcao();
        if (!sim) void seguir(true);
      }
    });
  }, [programa]); // eslint-disable-line
  if (estado === 'carregando') return <Botao icone="star" disabled>Seguir programa</Botao>;
  return estado === 'sim'
    ? <Botao icone="check" aria-pressed onClick={() => seguir(false)}>Seguindo</Botao>
    : <Botao icone="star" aria-pressed={false} onClick={() => seguir(true)}>Seguir programa</Botao>;
}

export function CriarAlerta({ programa, nomePrograma, tipo, variante = 'quieto' }: { programa?: string | null; nomePrograma?: string | null; tipo?: TipoCampanha | null; variante?: 'acao' | 'quieto' }) {
  const aviso = useAviso();
  const [feito, setFeito] = useState(false);
  const chave = `alerta${programa ? `:${programa}` : ''}${tipo ? `:${tipo}` : ''}`;
  async function criar() {
    const r = await chamarConta('/alertas', 'POST', { programa: programa ?? null, tipo: tipo ?? null });
    if (r.status === 401) { irParaCadastro(chave); return; }
    if (r.status === 404 && programa) { // programa do motor ainda sem página publicada: alerta só pelo tipo
      if (!tipo) { aviso('Este programa ainda não tem página na LN para seguir.'); return; }
      const s = await chamarConta('/alertas', 'POST', { tipo });
      if (!s.ok) { aviso('Não foi possível criar o alerta agora.'); return; }
    } else if (!r.ok) { aviso('Não foi possível criar o alerta agora.'); return; }
    setFeito(true);
    enviarEvento('alerta_criado', { program_slug: programa ?? undefined, tipo: tipo ?? undefined });
    aviso(`Alerta criado. Você recebe um e-mail quando houver campanha${nomePrograma ? ` de ${nomePrograma}` : ''}.`);
  }
  useEffect(() => {
    if (new URL(window.location.href).searchParams.get('acao') === chave && limparAcao()) void criar();
  }, [chave]); // eslint-disable-line
  return <Botao variante={variante} icone={feito ? 'check' : 'bell-ring'} onClick={criar} disabled={feito}>{feito ? 'Alerta criado' : 'Criar alerta'}</Botao>;
}
