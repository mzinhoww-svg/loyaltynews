import { iniciais } from '../_lib/executivos';
import s from './executivos.module.css';

// Foto padronizada (fundo menta, rosto centrado, anel na cor primária) ou as iniciais quando não há foto.
export function Foto({ nome, foto, grande = false }: { nome: string; foto: string | null; grande?: boolean }) {
  const cls = `${s.foto}${grande ? ` ${s.fotoGrande}` : ''}`;
  const lado = grande ? 168 : 112;
  if (foto) return <img className={cls} src={foto} alt={`Foto de ${nome}`} width={lado} height={lado} loading="lazy" />;
  return <span className={`${cls} ${s.iniciais}`} aria-hidden="true">{iniciais(nome)}</span>;
}
