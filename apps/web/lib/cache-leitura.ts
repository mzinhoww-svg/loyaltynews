/**
 * Cache de leitura em memória do processo (SEO completo, R2). Só para dado público, igual para todo visitante:
 * nunca use em função que receba sessão, cookie, cabeçalho ou conta, nem para o corpo de matérias.
 *
 *  - até `ttlMs`: devolve o guardado;
 *  - até `velhoMs`: devolve o guardado e atualiza em segundo plano (é também o que segura uma falha do banco);
 *  - depois disso: espera a leitura.
 *
 * `null` quer dizer "não existe": não é guardado e apaga o que havia. Falha é EXCEÇÃO: não é guardada e mantém o último dado bom.
 * O valor devolvido é compartilhado entre visitantes: não altere. O que depende de "hoje" é calculado depois do cache.
 */
export const TTL_MS = 60_000;
export const VELHO_MS = 10 * 60_000;
export const MAX_CHAVES = 500;
/** Leitura presa há mais que isto deixa de ser compartilhada (banco que não responde não prende a página para sempre). */
const VOO_MAX_MS = 15_000;

interface Guardado { valor: unknown; lidoEm: number; velhoMs: number }
interface Voo { promessa: Promise<unknown>; desde: number }
interface Loja { dados: Map<string, Guardado>; voos: Map<string, Voo> }

// No globalThis porque o Next pode empacotar metadados, página e rota em instâncias separadas deste módulo.
const CHAVE_GLOBAL = Symbol.for('ln.cache-leitura');
const loja = (): Loja => ((globalThis as { [CHAVE_GLOBAL]?: Loja })[CHAVE_GLOBAL] ??= { dados: new Map(), voos: new Map() });

/** Lido a cada chamada. Testes e o build de e2e (que grava e relê em seguida) só usam o cache com `LN_CACHE_LEITURA=on`. */
function ligado(): boolean {
  const v = process.env.LN_CACHE_LEITURA;
  if (v === 'off') return false;
  return v === 'on' || (process.env.NODE_ENV !== 'test' && process.env.LN_E2E_BUILD !== '1');
}

function guardar(l: Loja, chave: string, g: Guardado, agora: number): void {
  for (const [k, x] of l.dados) if (agora - x.lidoEm >= x.velhoMs) l.dados.delete(k);
  l.dados.delete(chave);
  l.dados.set(chave, g);
  // o Map guarda a ordem de uso: a primeira chave é a usada há mais tempo
  while (l.dados.size > MAX_CHAVES) l.dados.delete(l.dados.keys().next().value!);
}

export async function comCache<T>(
  chave: string,
  ler: () => Promise<T | null>,
  o: { ttlMs?: number; velhoMs?: number; agora?: () => number } = {},
): Promise<T | null> {
  if (!ligado()) return ler();
  const { ttlMs = TTL_MS, velhoMs = VELHO_MS, agora = Date.now } = o;
  const l = loja();

  const buscar = (): Promise<T | null> => {
    // a idade conta do INÍCIO da leitura: o que mudou no banco durante ela não ganha prazo extra
    const desde = agora();
    const emCurso = l.voos.get(chave);
    if (emCurso && desde - emCurso.desde < VOO_MAX_MS) return emCurso.promessa as Promise<T | null>;
    const voo: Voo = { desde, promessa: Promise.resolve() };
    l.voos.set(chave, voo);
    const promessa = (async () => {
      try {
        const valor = await ler();
        // voo trocado ou esquecido no meio do caminho não grava
        if (l.voos.get(chave) === voo) {
          if (valor === null) l.dados.delete(chave);
          else guardar(l, chave, { valor, lidoEm: desde, velhoMs }, agora());
        }
        return valor;
      } finally {
        if (l.voos.get(chave) === voo) l.voos.delete(chave);
      }
    })();
    voo.promessa = promessa;
    return promessa;
  };

  const g = l.dados.get(chave);
  const idade = g ? agora() - g.lidoEm : Infinity;
  if (!g || idade >= velhoMs) return buscar();
  l.dados.delete(chave);
  l.dados.set(chave, g);
  if (idade >= ttlMs) void buscar().catch(() => undefined); // falhou: segue o último dado bom até velhoMs
  return g.valor as T;
}

/** Esquece as chaves com este prefixo ('' = todas): a escrita do Studio aparece no site sem esperar o prazo. */
export function esquecerCache(prefixo = ''): void {
  const { dados, voos } = loja();
  for (const m of [dados, voos]) for (const k of [...m.keys()]) if (k.startsWith(prefixo)) m.delete(k);
}
