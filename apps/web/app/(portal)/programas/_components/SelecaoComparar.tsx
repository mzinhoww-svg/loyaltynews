'use client';

// Seleção para comparar (até 4): as caixas "Comparar" dos cards ficam num formulário GET para /programas/comparar (funciona sem JS).
// Com JS: a seleção persiste na sessão do navegador, o limite de 4 desabilita as demais e aparece a barra flutuante com os selos.
import { enviarEvento } from '@/lib/ln/eventos';
import { useEffect, useRef, useState, type ReactNode } from 'react';

const CHAVE = 'ln-comparar';
const MAX = 4;

export function SelecaoComparar({ children, nomes }: { children: ReactNode; nomes: Record<string, string> }) {
  const form = useRef<HTMLFormElement>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [aviso, setAviso] = useState('');

  const caixas = () => Array.from(form.current?.querySelectorAll<HTMLInputElement>('input[name="comparar"]') ?? []);
  const aplicar = (lista: string[]) => {
    for (const c of caixas()) {
      c.checked = lista.includes(c.value);
      c.disabled = !c.checked && lista.length >= MAX;
      c.closest('.lnk-prog')?.classList.toggle('is-comparando', c.checked);
    }
  };

  useEffect(() => {
    let salvo: string[] = [];
    try { salvo = JSON.parse(sessionStorage.getItem(CHAVE) ?? '[]').filter((s: unknown) => typeof s === 'string').slice(0, MAX); } catch { /* sem sessão */ }
    setSel(salvo);
    aplicar(salvo);
  }, []);

  const mudar = (e: React.ChangeEvent<HTMLFormElement>) => {
    const alvo = e.target as unknown as HTMLInputElement;
    if (alvo.name !== 'comparar') return;
    let lista = sel.filter((s) => s !== alvo.value);
    if (alvo.checked) {
      if (lista.length >= MAX) { alvo.checked = false; setAviso('Você pode comparar até 4 programas. Tire um para incluir outro.'); return; }
      lista = [...lista, alvo.value];
      enviarEvento('comparar_adicionado', { program_slug: alvo.value, n_selecionados: lista.length });
    }
    setAviso(lista.length >= MAX ? 'Limite de 4 programas atingido.' : '');
    setSel(lista);
    aplicar(lista);
    try { sessionStorage.setItem(CHAVE, JSON.stringify(lista)); } catch { /* sem sessão */ }
  };

  const limpar = () => { setSel([]); setAviso(''); aplicar([]); try { sessionStorage.removeItem(CHAVE); } catch { /* sem sessão */ } };
  const href = `/programas/comparar?p=${sel.join(',')}`;

  return (
    <form ref={form} action="/programas/comparar" method="get" onChange={mudar}>
      {children}
      <p className="lnk-sr" role="status" aria-live="polite">{aviso || (sel.length ? `${sel.length} de 4 programas selecionados para comparar.` : '')}</p>
      <noscript><button className="lnk-btn lnk-btn--acao" type="submit">Comparar selecionados</button></noscript>
      {sel.length ? (
        <div className="lnk-cmp-barra" role="region" aria-label="Programas para comparar">
          <span style={{ fontWeight: 600 }}>{sel.length} de 4</span>
          <span className="lnk-linha" style={{ gap: 6 }}>{sel.map((s) => <span key={s} className="lnk-chip" style={{ minHeight: 32 }}>{nomes[s] ?? s}</span>)}</span>
          <button type="button" className="lnk-btn lnk-btn--quieto" onClick={limpar}>Limpar</button>
          {sel.length >= 2 ? <a className="lnk-btn lnk-btn--acao" href={href}>Comparar agora</a> : <span className="lnk-ajuda">Escolha mais um</span>}
        </div>
      ) : null}
    </form>
  );
}
