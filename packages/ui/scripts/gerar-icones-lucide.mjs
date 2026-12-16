import fs from 'node:fs';
const dir = process.argv[2], out = process.argv[3];
const nomes = process.argv.slice(4);
const linhas = [];
for (const n of nomes) {
  const svg = fs.readFileSync(`${dir}/${n}.svg`, 'utf8');
  const corpo = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
  const els = [...corpo.matchAll(/<(\w+)\s+([^>]*?)\/?>/g)].map(([, tag, attrs]) => {
    const o = {};
    for (const [, k, v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) o[k] = v;
    return [tag, o];
  });
  linhas.push(`  ${JSON.stringify(n)}: ${JSON.stringify(els)},`);
}
fs.writeFileSync(out, `// Desenhos do Lucide (lucide-static 1.93.0, licença ISC, https://lucide.dev), copiados como dados para não somar dependência.
// Gerado a partir dos SVG oficiais, sem alteração de forma. Para acrescentar um ícone, copie o SVG de lucide.dev nesta mesma forma.
export type ElementoIcone = readonly [string, Readonly<Record<string, string>>];
export const DESENHOS_LUCIDE = {
${linhas.join('\n')}
} as const satisfies Record<string, readonly ElementoIcone[]>;
export type NomeIconeLn = keyof typeof DESENHOS_LUCIDE;
`);
