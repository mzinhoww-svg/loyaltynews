// LN 2027, Fase 4 (flag lnPatrocinio): leitura dos webinars pelo portal, no próprio processo (só fora de rascunho, sem link de transmissão).
import { getDeps } from '@/app/api/_lib/deps';
import { webinaresPublicos, webinarPorSlug, type WebinarPublico } from '@/app/api/_lib/ln-webinars';
import { runtimeFlags } from '@/lib/runtime-flags';
import { logoDe } from '../../indicadores/_proposta/logos';

export type { WebinarPublico };

export const webinarsLigados = (): boolean => runtimeFlags().lnPatrocinio === true;

/** null = leitura falhou (banco fora do ar): a página mostra erro com saída, nunca 404. */
export async function lerWebinars(): Promise<{ proximos: WebinarPublico[]; gravados: WebinarPublico[] } | null> {
  const deps = getDeps();
  if (!deps) return null;
  try { return await webinaresPublicos(deps.db, deps.now()); } catch { return null; }
}

/** Webinars públicos (próximos + gravados); null = leitura falhou. Decide noindex, sitemap e atalhos enquanto a lista está vazia. */
export async function totalWebinarsPublicos(): Promise<number | null> {
  const d = await lerWebinars();
  return d ? d.proximos.length + d.gravados.length : null;
}

export async function lerWebinar(slug: string): Promise<WebinarPublico | null | 'erro'> {
  const deps = getDeps();
  if (!deps) return 'erro';
  try { return await webinarPorSlug(deps.db, slug); } catch { return 'erro'; }
}

/** Logo do patrocinador: o aprovado no módulo Marcas; senão o do Market Data; senão null (monograma). */
export const logoDoPatrocinador = (p: NonNullable<WebinarPublico['patrocinador']>): string | null => p.logo ?? logoDe(p.slug) ?? logoDe(p.nome);

const DATA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "sábado, 20 de dezembro de 2026, às 14h00 (horário de Brasília)" */
export function dataHora(iso: string): string {
  const d = new Date(iso);
  const [h, m] = HORA.format(d).split(':');
  return `${DATA.format(d)}, às ${h}h${m} (horário de Brasília)`;
}

export const duracao = (min: number): string => (min < 60 ? `${min} minutos` : min % 60 === 0 ? `${min / 60} ${min === 60 ? 'hora' : 'horas'}` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`);

export const ROTULO_STATUS: Record<WebinarPublico['status'], string> = { agendado: 'Agendado', ao_vivo: 'Ao vivo agora', gravado: 'Gravado', cancelado: 'Cancelado' };
