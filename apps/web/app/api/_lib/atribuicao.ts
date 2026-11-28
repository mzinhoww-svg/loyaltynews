// Crédito da lista pública "Fontes e referências" (parecer 88 da Security, item c): o nome que a fonte exige e a autoria, quando houver.
// Só nomes e endereços; nenhum texto da fonte sai por aqui.

/**
 * Assinatura que os termos do publicador exigem, pelo endereço da evidência (vale para qualquer cadastro daquele site).
 * Fonte sem exigência registrada (ex.: Planalto, parecer 53) usa o nome do cadastro. Primeira regra que casar vale.
 */
const EXIGIDAS: readonly { dominio: string; caminho?: string; assinatura: string }[] = [
  // Câmara: item 29 dos termos ("Câmara dos Deputados" e a autoria); as notícias pedem a assinatura da agência (pareceres 59 e 65).
  { dominio: 'camara.leg.br', caminho: '/noticias', assinatura: 'Agência Câmara (Câmara dos Deputados)' },
  { dominio: 'camara.leg.br', assinatura: 'Câmara dos Deputados' },
  // Senado: política de uso das notícias ("citação da Agência Senado e do autor").
  { dominio: 'senado.leg.br', caminho: '/noticias', assinatura: 'Agência Senado' },
  // Banco Central: termos ("citada a fonte") e parecer 69, condição 1.
  { dominio: 'bcb.gov.br', assinatura: 'Banco Central do Brasil' },
];

const parse = (url: string): URL | undefined => {
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
};

export function assinaturaExigida(url: string): string | undefined {
  const u = parse(url);
  if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:')) return undefined;
  return EXIGIDAS.find(
    (r) =>
      (u.hostname === r.dominio || u.hostname.endsWith(`.${r.dominio}`)) &&
      (!r.caminho || u.pathname === r.caminho || u.pathname.startsWith(`${r.caminho}/`)),
  )?.assinatura;
}

/** Nome a mostrar: o do cadastro no servidor; se ele não traz a assinatura exigida pela fonte, vale a assinatura. */
export function atribuicaoDe(url: string, nomeCadastro: string | null | undefined): string | null {
  const exigida = assinaturaExigida(url);
  const nome = nomeCadastro?.trim() || null;
  if (!exigida) return nome;
  return nome?.includes(exigida) ? nome : exigida;
}

const LINHA = /^- (.{1,300}): (https?:\/\/\S+) \(acessado em \d{4}-\d{2}-\d{2}\)$/;
const AUTORIA = /, (?:reportagem|texto|autoria) de ([^:]{2,120})$/i;

/**
 * Autoria só quando o bloco "Fontes:" aprovado da matéria a traz, na linha daquele endereço:
 * "- <nome>, reportagem de <autor>: <endereço> (acessado em AAAA-MM-DD)". Não há campo de autor no cadastro nem na evidência.
 */
export function autorDe(corpo: string, url: string): string | null {
  const bloco = corpo.replace(/\r\n/g, '\n').split('\n\nFontes:\n')[1];
  const alvo = parse(url)?.href;
  if (!bloco || !alvo) return null;
  for (const linha of bloco.split('\n')) {
    const m = LINHA.exec(linha.trim());
    if (m && parse(m[2]!)?.href === alvo) {
      const autor = AUTORIA.exec(m[1]!)?.[1]?.trim();
      if (autor) return autor;
    }
  }
  return null;
}
