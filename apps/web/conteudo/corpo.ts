// Leitura da marcação dos guias e estudos. Pura: devolve blocos; quem desenha é app/(portal)/_components/conteudo.

export type Trecho = string | { tipo: 'link'; texto: string; href: string } | { tipo: 'forte'; texto: string };
export type Bloco =
  | { tipo: 'h2' | 'h3'; texto: string; id: string }
  | { tipo: 'p'; texto: string }
  | { tipo: 'lista'; ordenada: boolean; itens: string[] }
  | { tipo: 'tabela'; cabecalho: string[]; linhas: string[][] }
  | { tipo: 'peca'; nome: string; id: string };

export const ancora = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

const celulas = (l: string) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function lerCorpo(corpo: string): Bloco[] {
  const blocos: Bloco[] = [];
  for (const parte of corpo.trim().split(/\n\s*\n/)) {
    const linhas = parte.split('\n').map((l) => l.trim()).filter(Boolean);
    const primeira = linhas[0];
    if (!primeira) continue;
    const peca = /^\[\[([a-z-]+)(?::([a-z0-9-]+))?\]\]$/.exec(primeira);
    if (peca) { blocos.push({ tipo: 'peca', nome: peca[1]!, id: peca[2] ?? '' }); continue; }
    const titulo = /^(##|###) (.+)$/.exec(primeira);
    if (titulo) {
      blocos.push({ tipo: titulo[1] === '##' ? 'h2' : 'h3', texto: titulo[2]!, id: ancora(titulo[2]!) });
      if (linhas.length > 1) blocos.push({ tipo: 'p', texto: linhas.slice(1).join(' ') });
      continue;
    }
    if (linhas.length > 1 && linhas.every((l) => l.startsWith('|'))) {
      const [cab, , ...resto] = linhas;
      blocos.push({ tipo: 'tabela', cabecalho: celulas(cab!), linhas: resto.map(celulas) });
      continue;
    }
    if (linhas.every((l) => l.startsWith('- '))) { blocos.push({ tipo: 'lista', ordenada: false, itens: linhas.map((l) => l.slice(2)) }); continue; }
    if (linhas.every((l) => /^\d+\. /.test(l))) { blocos.push({ tipo: 'lista', ordenada: true, itens: linhas.map((l) => l.replace(/^\d+\. /, '')) }); continue; }
    blocos.push({ tipo: 'p', texto: linhas.join(' ') });
  }
  return blocos;
}

export function lerTrechos(texto: string): Trecho[] {
  const saida: Trecho[] = [];
  let fim = 0;
  for (const m of texto.matchAll(/\[([^\]]+)\]\((\/[^)\s]*|https:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*/g)) {
    if (m.index > fim) saida.push(texto.slice(fim, m.index));
    saida.push(m[2] ? { tipo: 'link', texto: m[1]!, href: m[2] } : { tipo: 'forte', texto: m[3]! });
    fim = m.index + m[0].length;
  }
  if (fim < texto.length) saida.push(texto.slice(fim));
  return saida;
}

/** Texto corrido, sem marcação: o que entra na conta de tempo de leitura (tabelas e gráficos ficam fora). */
export const textoCorrido = (corpo: string): string =>
  lerCorpo(corpo).flatMap((b) => (b.tipo === 'lista' ? b.itens : b.tipo === 'tabela' || b.tipo === 'peca' ? [] : [b.texto]))
    .map((t) => lerTrechos(t).map((x) => (typeof x === 'string' ? x : x.texto)).join('')).join('\n');
