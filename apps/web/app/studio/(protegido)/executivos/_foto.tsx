// Foto padronizada (fundo menta, rosto centrado, anel na cor primária) ou as iniciais, quando o perfil não tem foto.
export function FotoExecutivo({ nome, foto, grande = false }: { nome: string; foto: string | null; grande?: boolean }) {
  const cls = `lx-foto${grande ? ' lx-foto--grande' : ''}`;
  if (foto) return <img className={cls} src={foto} alt={`Foto de ${nome}`} width={grande ? 168 : 112} height={grande ? 168 : 112} loading="lazy" />;
  const ini = nome.split(/\s+/).filter(Boolean);
  const letras = ((ini[0]?.[0] ?? '') + (ini.length > 1 ? (ini[ini.length - 1]?.[0] ?? '') : '')).toUpperCase();
  return <span className={`${cls} lx-iniciais`} aria-hidden="true">{letras}</span>;
}

export const rotuloSegmento = (s: string | null) => s ?? 'Outros';
