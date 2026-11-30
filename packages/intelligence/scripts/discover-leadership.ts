/**
 * Descoberta (só links) das páginas de diretoria/administração de cada fonte, pelo Exa restrito ao domínio (≈ US$ 0,004 por busca,
 * cota gratuita mensal). Imprime URL e título; NUNCA texto de página nem segredo. A chave vem por entrada (LN_EXA_API_KEY).
 * Uso: node node_modules/.cache/ln-intelligence/discover-leadership.mjs host1 host2 …
 */
import { ExaDiscoverer } from '../src/index';
import { NOMES_DE_CHAVE, avisoDeChave, chaveDeEntrada } from './chave-de-entrada.mjs';

const entrada = chaveDeEntrada(NOMES_DE_CHAVE.exa);
if (!entrada) { console.error(avisoDeChave([NOMES_DE_CHAVE.exa])); process.exit(2); }
const key: string = entrada;
const scrub = (s: string) => s.split(key).join('***');

const d = new ExaDiscoverer({ keys: [{ label: 'conta-1', secretRef: 'K', monthlyCreditCap: 10_000 }], resolveSecret: () => key });
for (const arg of process.argv.slice(2)) {
  // `host` ou `host|consulta` (consulta própria, ex.: "Genial Investimentos organograma")
  const [host, customQuery] = arg.split('|') as [string, string | undefined];
  try {
    const links = await d.discover({ host, limit: 8, query: customQuery ?? 'diretoria executiva, conselho de administração e administração da companhia' });
    console.log(scrub(JSON.stringify({ host, links: links.map((l) => ({ url: l.url, titulo: l.title?.slice(0, 90) })) })));
  } catch (e) {
    console.log(scrub(JSON.stringify({ host, erro: String((e as Error).message) })));
  }
}
console.log(JSON.stringify({ usoLocalEmCreditos: d.pool.report()[0]?.usedInMonth }));
