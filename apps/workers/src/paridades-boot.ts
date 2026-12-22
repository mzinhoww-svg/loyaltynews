// Paridades padrão (quantos pontos valem 1 milha), auditoria de 21/12/2026 (PR 160): a tabela transfer_parities nasceu vazia e a coluna não aparecia
// no mapa. Aqui entram SÓ os pares cuja página oficial (do programa ou do banco) diz a proporção, com o link dela, lidos em 22/12/2026.
// Par sem página que diga a proporção fica de fora: nada é inferido. Carga única (marcador em intel_settings) e nunca por cima do que o Studio gravou:
// o que a redação editar ou remover depois não volta.
// Fora de propósito: Nubank → Smiles (a Smiles publica em cashback, R$ 0,03 = 1 milha, não em pontos), Bradesco, BRB e C6/Itaú/Caixa → Azul
// (nenhuma página oficial aberta diz a proporção).
type Query = <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
export interface ParidadesConnection { db: { query: Query }; release: () => void }

export const PARIDADES_VERSAO = 'paridades:2026-12-22';
const LIDO_EM = '2026-12-22T12:00:00.000Z';
const LATAM = 'https://latampass.latam.com/br/pt/parceiros';

export interface ParidadeInicial { origem: string; destino: string; pontos: number; milhas: number; fonte: string; nota?: string }
export const PARIDADES_INICIAIS: readonly ParidadeInicial[] = [
  { origem: 'livelo', destino: 'smiles', pontos: 1, milhas: 1, fonte: 'https://www.livelo.com.br/livelo-para-parceiros/smiles/SMLTransfer' },
  { origem: 'livelo', destino: 'latampass', pontos: 1, milhas: 1, fonte: 'https://www.livelo.com.br/livelo-para-parceiros/latam/MTPTransfer' },
  { origem: 'livelo', destino: 'azul', pontos: 1, milhas: 1, fonte: 'https://www.livelo.com.br/livelo-para-parceiros/azul/AZLTransfer' },
  { origem: 'esfera', destino: 'smiles', pontos: 1, milhas: 1, fonte: 'https://www.esfera.com.vc/p/smiles/e000100001' },
  { origem: 'esfera', destino: 'latampass', pontos: 1, milhas: 1, fonte: 'https://www.esfera.com.vc/p/latam-pass/e000100101' },
  { origem: 'esfera', destino: 'azul', pontos: 1, milhas: 1, fonte: 'https://www.esfera.com.vc/p/azul-fidelidade/e000100002' },
  { origem: 'itau', destino: 'latampass', pontos: 1, milhas: 1, fonte: `${LATAM}/itau` },
  { origem: 'itau', destino: 'smiles', pontos: 1, milhas: 1, fonte: 'https://www.smiles.com.br/banco-itau' },
  { origem: 'c6', destino: 'latampass', pontos: 1, milhas: 1, fonte: `${LATAM}/c6bank` },
  { origem: 'c6', destino: 'smiles', pontos: 1, milhas: 1, fonte: 'https://www.smiles.com.br/c6bank' },
  { origem: 'caixa', destino: 'latampass', pontos: 1, milhas: 1, fonte: `${LATAM}/uau-caixa` },
  { origem: 'caixa', destino: 'smiles', pontos: 1, milhas: 1, fonte: 'https://www.smiles.com.br/programa-uau-caixa' },
  { origem: 'nubank', destino: 'latampass', pontos: 1, milhas: 1, fonte: `${LATAM}/nuultravioleta`, nota: 'Clientes Nubank Ultravioleta.' },
  { origem: 'bb', destino: 'latampass', pontos: 1, milhas: 1, fonte: `${LATAM}/banco-do-brasil`, nota: 'Pontos do cartão BB no programa Livelo.' },
  { origem: 'inter', destino: 'latampass', pontos: 1, milhas: 1, fonte: LATAM, nota: 'Pontos Inter Loop.' },
  { origem: 'inter', destino: 'azul', pontos: 1, milhas: 1, fonte: 'https://blog.inter.co/inter-loop-programa-de-pontos', nota: 'Pontos Inter Loop.' },
];

export type ParidadesResult = { status: 'loaded'; novas: number } | { status: 'skipped' };

export async function bootParidades(o: { connect: () => Promise<ParidadesConnection>; log?: (l: string) => void }): Promise<ParidadesResult> {
  const log = o.log ?? ((l: string) => console.log(l));
  const conn = await o.connect();
  const q = conn.db.query;
  try {
    await q('BEGIN');
    try {
      const marcou = await q(`INSERT INTO intelligence.intel_settings (key, bool_value) VALUES ($1, true) ON CONFLICT (key) DO NOTHING RETURNING key`, [PARIDADES_VERSAO]);
      if (!marcou.rows.length) { await q('COMMIT'); return { status: 'skipped' }; }
      let novas = 0;
      for (const p of PARIDADES_INICIAIS) {
        const r = await q(
          `INSERT INTO transfer_parities (origin, destination, points_from, miles_to, source_url, note, verified_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (origin, destination) DO NOTHING RETURNING origin`,
          [p.origem, p.destino, p.pontos, p.milhas, p.fonte, p.nota ?? null, LIDO_EM],
        );
        novas += r.rows.length;
      }
      await q('COMMIT');
      log(`[workers] paridades: ${novas} par(es) com página oficial gravado(s)`);
      return { status: 'loaded', novas };
    } catch (e) {
      await q('ROLLBACK').catch(() => undefined);
      throw e;
    }
  } finally {
    conn.release();
  }
}
