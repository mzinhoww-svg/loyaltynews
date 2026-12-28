'use client';
// Peças comuns das contas novas: campos, tabela "ver a conta", ações e medição.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { enviarEvento } from '@/lib/ln/eventos';

export const reais = (v: number, casas = 0): string => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: casas, maximumFractionDigits: casas }).replace('-', '−');
export const porcento = (v: number, casas = 1): string => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: casas })}%`.replace('-', '−');
export const dataTxt = (d: string): string => d.split('-').reverse().join('/');
export const somarDias = (d: string, n: number): string => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Campos de uma conta. `campo(nome)` liga valor e mudança; `mexeu` diz se o leitor já trocou o exemplo. */
export function useCampos<T extends Record<string, string>>(inicial: T) {
  const [v, setV] = useState(inicial);
  const [mexeu, setMexeu] = useState(false);
  const campo = (k: keyof T & string) => ({ valor: v[k]!, mudar: (x: string) => { setMexeu(true); setV((a) => ({ ...a, [k]: x })); } });
  return { v, campo, mexeu };
}

/** Uma vez por conta e visita, depois que o leitor muda um campo e a conta fecha. Só o nome do desfecho sai daqui. */
export function useMedir(calculo: string, resultado: string | null, mexeu: boolean): void {
  const enviado = useRef(false);
  useEffect(() => {
    if (!mexeu || !resultado || enviado.current) return;
    const t = setTimeout(() => { enviado.current = true; enviarEvento('calculo_concluido', { calculo, resultado }); }, 1_500);
    return () => clearTimeout(t);
  }, [calculo, resultado, mexeu]);
}

export function Escolha({ rotulo, valor, mudar, opcoes }: { rotulo: string; valor: string; mudar: (v: string) => void; opcoes: readonly (readonly [string, string])[] }) {
  return <div className="ct-campo"><label>{rotulo}<select value={valor} onChange={(e) => mudar(e.target.value)}>{opcoes.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></label></div>;
}

export const Grupo = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <fieldset className="ct-grupo"><legend>{titulo}</legend><div className="ct-calc__campos">{children}</div></fieldset>
);

export function Tabela({ rotulo, colunas, linhas }: { rotulo: string; colunas: readonly string[]; linhas: readonly (readonly string[])[] }) {
  return (
    <div className="ct-rola" tabIndex={0} role="region" aria-label={rotulo}>
      <table>
        <thead><tr>{colunas.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{linhas.map((l, i) => <tr key={i}>{l.map((c, k) => (k === 0 ? <th key={k} scope="row">{c}</th> : <td key={k}>{c}</td>))}</tr>)}</tbody>
      </table>
    </div>
  );
}

export const VerConta = ({ children }: { children: ReactNode }) => <details className="ct-ver"><summary>Ver a conta</summary>{children}</details>;

export function Acoes({ calculo, copiar, outras = [] }: { calculo: string; copiar: () => string; outras?: readonly { rotulo: string; fazer: () => void }[] }) {
  const [aviso, setAviso] = useState('');
  const exportou = (resultado: string) => enviarEvento('calculo_exportado', { calculo, resultado });
  const copia = async () => {
    try { await navigator.clipboard.writeText(copiar()); setAviso('Conta copiada.'); exportou('copia'); } catch { setAviso('O navegador não deixou copiar.'); }
  };
  return (
    <div className="ct-acoes">
      <button type="button" onClick={copia}>Copiar a conta</button>
      {outras.map((o) => <button key={o.rotulo} type="button" onClick={() => { o.fazer(); exportou('arquivo'); }}>{o.rotulo}</button>)}
      <span role="status">{aviso}</span>
    </div>
  );
}
