// Campanhas Pro: monta o arquivo do histórico (packages/intelligence/data/campanhas-historico.v1.json) a partir das campanhas revisadas.
// Contra-ataque e nota saem do MESMO motor do radar (fitModel + detectCounterMoves + offerScore), sobre o histórico inteiro.
// Uso: npx tsx packages/intelligence/scripts/campanhas-pro-montar.ts <revisadas.json> <programas.json> <saida.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { detectCounterMoves, fitModel, offerScore, type Campaign, type CampaignKind } from '../src/campaigns';

interface Post { blog: 'pp' | 'ppv' | 'mm'; url: string; pub: string }
interface Revisada {
  cid: string; tipo: CampaignKind | 'card'; origem: string | null; destino: string | null; pct: number | null; pctTipo: 'bonus' | 'desconto' | null;
  inicio: string; inicioFonte: 'texto' | 'pub'; fim: string | null; todos: boolean; relampago: boolean; posts: Post[];
}
interface Programa { nome: string; papel: string; grupo: 'latam' | 'gol' | 'azul' | null; slug?: string | null }

const [, , entrada, progsArq, saida] = process.argv;
const revisadas = JSON.parse(readFileSync(entrada!, 'utf8')) as Revisada[];
const programas = JSON.parse(readFileSync(progsArq!, 'utf8')) as Record<string, Programa>;
const brt = (s: string) => new Date(`${s.length === 10 ? `${s}T00:00` : s}:00-03:00`).toISOString();
const fimDia = (d: string) => new Date(`${d}T23:59:00-03:00`).toISOString();

const campanhas: Campaign[] = revisadas.map((r) => {
  const posts = [...r.posts].sort((a, b) => a.pub.localeCompare(b.pub));
  const dest = r.destino ?? r.origem;
  const grupo = dest ? programas[dest]?.grupo ?? null : null;
  const kind: CampaignKind = r.tipo === 'card' ? 'accrual' : r.tipo;
  return {
    id: r.cid, key: `${r.tipo}|${r.origem ?? '*'}|${dest ?? '?'}`, kind, origin: r.origem, destination: dest, beneficiary: grupo,
    bonusPct: r.pctTipo === 'bonus' || (r.pctTipo === null && kind === 'transfer_bonus') ? r.pct : null,
    allPartners: r.todos, flash: r.relampago,
    firstSeenAt: brt(posts[0]!.pub), firstSeenPrecision: 'exact', lastSeenAt: brt(posts.at(-1)!.pub),
    validFrom: r.inicioFonte === 'texto' ? brt(r.inicio) : null, validTo: r.fim ? fimDia(r.fim) : null,
    officialConfirmed: false, signals: [], label: '',
  } satisfies Campaign;
});

const agora = new Date().toISOString();
const modelo = fitModel(campanhas, [], agora);
// Contra-ataque tático é guerra por pontos: só transferência bonificada, compra de pontos e clube entram como gatilho e resposta.
// Acúmulo em loja e resgate saem todo dia e virariam "resposta" de tudo.
const TATICOS = new Set<CampaignKind>(['transfer_bonus', 'points_purchase', 'club']);
const LIMIAR = Number(process.env.LIMIAR_CONTRA ?? '0.6');
const contra = detectCounterMoves(campanhas.filter((c) => TATICOS.has(c.kind)), modelo, [], LIMIAR);
const porResposta = new Map(contra.map((c) => [c.response.id, c]));

const saidaJson = {
  versao: 'campanhas-pro-v1',
  geradoEm: agora,
  metodo: 'Arquivo público de Passageiro de Primeira, Pontos pra Voar e Mestre das Milhas desde jan/2022, revisado campanha a campanha. Contra-ataque e nota pelo motor do radar LN.',
  fontes: {
    pp: { nome: 'Passageiro de Primeira', url: 'https://passageirodeprimeira.com' },
    ppv: { nome: 'Pontos pra Voar', url: 'https://pontospravoar.com' },
    mm: { nome: 'Mestre das Milhas', url: 'https://mestredasmilhas.com' },
  },
  programas,
  campanhas: revisadas.map((r, i) => {
    const c = campanhas[i]!;
    const ca = porResposta.get(c.id);
    const nota = offerScore(c, campanhas);
    return {
      id: r.cid, t: r.tipo, o: r.origem, d: r.destino, p: r.pct, pk: r.pctTipo,
      i: r.inicio, if: r.inicioFonte, f: r.fim, tod: r.todos || undefined, rel: r.relampago || undefined,
      n: nota?.score ?? undefined,
      ca: ca ? { g: ca.trigger.id, pr: Math.round(ca.probability * 100), h: Math.round(ca.lagH) } : undefined,
      s: [...r.posts].sort((a, b) => a.pub.localeCompare(b.pub)).map((p) => [p.blog, p.url, p.pub] as const),
    };
  }).sort((a, b) => a.i.localeCompare(b.i) || a.id.localeCompare(b.id)),
};
writeFileSync(saida!, JSON.stringify(saidaJson));
console.log(`campanhas ${saidaJson.campanhas.length}, contra-ataques ${contra.length}, pesos ${JSON.stringify(modelo.weights)}`);
