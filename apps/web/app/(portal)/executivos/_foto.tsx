import { iniciais } from '../_lib/executivos';
import s from './executivos.module.css';

// Foto padronizada (fundo menta, rosto centrado, anel na cor primária) ou as iniciais quando não há foto.
// Com `logo`, o logo da empresa aparece num selo no canto da foto (identifica a empresa sem ler o texto).
export function Foto({ nome, foto, grande = false, pequena = false, logo, empresa }: {
  nome: string; foto: string | null; grande?: boolean; pequena?: boolean; logo?: string | null; empresa?: string | null;
}) {
  const lado = grande ? 168 : pequena ? 56 : 112;
  const cls = `${s.foto}${grande ? ` ${s.fotoGrande}` : ''}${pequena ? ` ${s.fotoPequena}` : ''}`;
  const img = foto
    ? <img className={cls} src={foto} alt="" width={lado} height={lado} loading="lazy" decoding="async" />
    : <span className={`${cls} ${s.iniciais}`} aria-hidden="true">{iniciais(nome)}</span>;
  return (
    <span className={`${s.fotoCaixa}${grande ? ` ${s.fotoCaixaGrande}` : ''}`}>
      {img}
      {logo ? (
        <span className={s.fotoSelo}>
          <img src={logo} alt={empresa ? `Logo ${empresa}` : ''} width={grande ? 44 : 22} height={grande ? 44 : 22} loading="lazy" decoding="async" />
        </span>
      ) : null}
    </span>
  );
}
