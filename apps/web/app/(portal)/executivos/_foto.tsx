import { iniciais } from '../_lib/executivos';

// Foto redonda por cima das iniciais: sem foto, ou enquanto ela não carrega (ou se falhar), as iniciais aparecem. Nunca um círculo vazio.
export function Foto({ nome, foto, grande = false }: { nome: string; foto: string | null; grande?: boolean }) {
  const lado = grande ? 88 : 40;
  return (
    <span className={grande ? 'ex-foto is-grande' : 'ex-foto'}>
      <span aria-hidden="true">{iniciais(nome)}</span>
      {foto ? <img src={foto} alt="" width={lado} height={lado} loading={grande ? 'eager' : 'lazy'} decoding="async" /> : null}
    </span>
  );
}
