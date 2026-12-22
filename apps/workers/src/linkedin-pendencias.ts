// Nenhuma matéria normal fica sem post E sem motivo (auditoria de 21/12/2026: 32 de 48 não foram ao LinkedIn e ninguém sabia por quê).
// O post nasce do gancho `onPublished`; quando a publicação respondia fora do prazo, ou o worker reiniciava no meio, o gancho não rodava e a
// matéria se perdia. Aqui: (1) o resultado de cada tentativa fica no registro durável (`limotivo:<matéria>` = `posted` ou o código do motivo);
// (2) a cada 30 min as matérias publicadas nos últimos 3 dias sem registro, ou com motivo que pode ter passado, tentam de novo.
// Nunca duplica: a reserva por matéria (`lipost:*`) continua sendo a única porta do post. Acervo com data antiga não vai ao LinkedIn (17/12/2026).
import { articlesWhere, type ArticleRecord, type EditorialStore } from '@ln/editorial';
import { linkedinClaimKey, type LinkedInAutoPostResult, type UploadLedger } from '@ln/growth';

export const JANELA_MS = 3 * 86_400_000;
export const INTERVALO_MS = 30 * 60_000;
/** Matéria recém-publicada: o gancho normal ainda pode estar rodando. */
export const FOLGA_MS = 20 * 60_000;
export const ESPERA_NOVA_TENTATIVA_MS = 3 * 3_600_000;
/** Posts recuperados por passagem: o atrasado sai aos poucos, nunca em rajada. */
export const MAX_POR_VEZ = 3;
/** Motivos que podem mudar sozinhos (foto fora do ar, pausa, configuração). Os demais são decisão sobre a matéria e ficam. */
export const MOTIVOS_PASSAGEIROS: readonly string[] = ['sem_imagem', 'pausado', 'flags_invalidas', 'flag_linkedin_desligada', 'mlabs_nao_configurado', 'limite_diario', 'materia_nao_publicada'];

export const motivoKey = (articleId: string): string => `limotivo:${articleId}`;

/** Guarda o resultado da tentativa. `duplicado` não apaga o que já se sabia. Erro no registro nunca atrapalha o post. */
export async function guardarMotivo(ledger: UploadLedger, articleId: string, motivo: string, at: Date = new Date()): Promise<void> {
  try {
    if (!articleId || motivo === 'duplicado') return;
    await ledger.delete(motivoKey(articleId));
    await ledger.putIfAbsent(motivoKey(articleId), { imageId: motivo.slice(0, 200), at: at.toISOString() });
  } catch { /* só registro */ }
}
export const motivoDe = (r: LinkedInAutoPostResult): string => (r.status === 'posted' ? 'posted' : r.status === 'failed' ? `falhou:${r.reason}` : r.reason);

/** Matéria que deveria ter post ou motivo: publicada de verdade, na janela, e fora do acervo com data original. */
export function normalNaJanela(a: Pick<ArticleRecord, 'status' | 'publication' | 'retroativa'>, agora: Date): boolean {
  const t = Date.parse(a.publication?.publishedAt ?? '');
  if (a.status !== 'publicado' || a.retroativa || a.publication?.isMock || !Number.isFinite(t)) return false;
  const idade = agora.getTime() - t;
  return idade >= FOLGA_MS && idade <= JANELA_MS;
}

export interface PendenciasDeps {
  store: EditorialStore;
  ledger: UploadLedger;
  postar: (article: ArticleRecord) => Promise<void>;
  log?: (l: string) => void;
  now?: () => Date;
}

/** Uma passagem. Devolve quantas foram tentadas de novo e quantas seguem sem registro. */
export async function reconciliarLinkedIn(d: PendenciasDeps): Promise<{ olhadas: number; tentadas: number; restantes: number }> {
  const agora = (d.now ?? (() => new Date()))();
  const log = d.log ?? ((l: string) => console.log(l));
  const recentes = (await articlesWhere(d.store, { statuses: ['publicado'], updatedSinceIso: new Date(agora.getTime() - JANELA_MS).toISOString() }))
    .filter((a) => normalNaJanela(a, agora))
    .sort((a, b) => Date.parse(b.publication!.publishedAt) - Date.parse(a.publication!.publishedAt));
  let tentadas = 0;
  let restantes = 0;
  for (const a of recentes) {
    const motivo = await d.ledger.get(motivoKey(a.articleId));
    if (motivo) {
      if (!MOTIVOS_PASSAGEIROS.includes(motivo.imageId) || agora.getTime() - Date.parse(motivo.at) < ESPERA_NOVA_TENTATIVA_MS) continue;
    } else if (await d.ledger.get(linkedinClaimKey(a.articleId))) {
      // reserva sem motivo: post feito antes deste registro existir, ou tentativa cortada no meio. Não se repete (nunca post em dobro)
      const ok = await d.ledger.get(`${linkedinClaimKey(a.articleId)}:ok`);
      await guardarMotivo(d.ledger, a.articleId, ok ? 'posted' : 'falhou:tentativa_interrompida', agora);
      continue;
    }
    if (tentadas >= MAX_POR_VEZ) { restantes += 1; continue; }
    tentadas += 1;
    await d.postar(a);
  }
  if (tentadas || restantes) log(`[workers] social linkedin: pendências: ${recentes.length} matéria(s) em 3 dias, ${tentadas} tentada(s) de novo, ${restantes} para a próxima passagem`);
  return { olhadas: recentes.length, tentadas, restantes };
}

export function startLinkedInPendencias(d: PendenciasDeps, o: { primeiraMs?: number; intervaloMs?: number } = {}): { stop: () => void } {
  const log = d.log ?? ((l: string) => console.log(l));
  let rodando = false;
  const passar = async () => {
    if (rodando) return;
    rodando = true;
    try { await reconciliarLinkedIn(d); } catch (e) { log(`[workers] social linkedin: pendências falhou: ${e instanceof Error ? e.name : 'erro'}`); } finally { rodando = false; }
  };
  const primeira = setTimeout(() => void passar(), o.primeiraMs ?? 5 * 60_000);
  const timer = setInterval(() => void passar(), o.intervaloMs ?? INTERVALO_MS);
  return { stop: () => { clearTimeout(primeira); clearInterval(timer); } };
}
