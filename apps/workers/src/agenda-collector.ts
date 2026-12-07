// Agenda de eventos (DP-126): uma rodada por dia, sem modelo e sem nada tarifado. Grava em `agenda_events` direto no banco (o worker já
// tem o banco), com origem 'interno' e aprovado pelo serviço (moderadoPor = servico:agenda), sempre com a fonte em `fonteUrl` (o portal
// não mostra evento sem fonte). A chave do item na fonte vai em `chave_dedupe` com o prefixo "coleta:", para a rodada seguinte não duplicar.
// Liga com a flag `agendaColetor`. Parar: desligar a flag (lida na subida) ou rejeitar o evento no Studio (o coletor não mexe em rejeitado
// nem em evento moderado por gente).
import { randomUUID } from 'node:crypto';
import { and, eq, gte, like, sql } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import type { FlagName } from '@ln/contracts';
import { schema } from '@ln/db';
import {
  AGENDA_SERVICE_ACTOR, Collector, PANROTAS_AGENDA_SOURCE, createNodeFetcher, registeredCollectorGuards, linhaAgenda, rodadaAgenda,
  type AgendaStore, type EventoColetado, type EventoGravado, type LerPagina, type ResumoAgenda,
} from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';

export const AGENDA_INTERVAL_MS = 24 * 3_600_000;
/** Depois da subida, para não somar com a primeira rodada do coletor de notícias (mesmo host da Panrotas). */
export const AGENDA_FIRST_DELAY_MS = 20 * 60_000;
const PREFIXO = 'coleta:';

const t = schema.agendaEvents;
const gravado = (r: typeof t.$inferSelect): EventoGravado => ({
  id: r.id, chave: (r.chaveDedupe ?? '').slice(PREFIXO.length), moderacao: r.moderacao, moderadoPor: r.moderadoPor, inicio: r.inicio, fim: r.fim, local: r.local, url: r.url,
});

export class PgAgendaStore implements AgendaStore {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  async porChaves(chaves: string[]): Promise<EventoGravado[]> {
    if (!chaves.length) return [];
    const rows = await this.db.select().from(t).where(sql`${t.chaveDedupe} IN (${sql.join(chaves.map((c) => sql`${PREFIXO + c}`), sql`, `)})`);
    return rows.map(gravado);
  }

  async panrotasFuturos(hoje: string): Promise<EventoGravado[]> {
    const rows = await this.db.select().from(t).where(and(like(t.chaveDedupe, `${PREFIXO}panrotas:%`), gte(t.fim, hoje)));
    return rows.map(gravado);
  }

  async maiorIdPanrotas(): Promise<number | null> {
    const [r] = await this.db
      .select({ m: sql<number | null>`max(split_part(${t.chaveDedupe}, ':', 3)::int)` })
      .from(t)
      .where(sql`${t.chaveDedupe} ~ '^coleta:panrotas:[0-9]+$'`);
    return r?.m == null ? null : Number(r.m);
  }

  async inserir(e: EventoColetado): Promise<void> {
    const now = this.now();
    await this.db.insert(t).values({
      id: randomUUID(), titulo: e.titulo, inicio: e.inicio, fim: e.fim, local: e.local, url: e.url, editorias: e.editorias, patrocinado: false,
      fonteUrl: e.fonteUrl, moderacao: 'aprovado', origem: 'interno', moderadoPor: AGENDA_SERVICE_ACTOR, moderadoEm: now,
      chaveDedupe: PREFIXO + e.chave, criadoEm: now,
    });
  }

  async atualizar(id: string, campos: Partial<Pick<EventoColetado, 'inicio' | 'fim' | 'local' | 'url'>>): Promise<void> {
    // a condição repete a posse no próprio UPDATE: moderação humana entre a leitura e a gravação vence
    await this.db.update(t).set(campos).where(and(eq(t.id, id), eq(t.moderadoPor, AGENDA_SERVICE_ACTOR), sql`${t.moderacao} <> 'rejeitado'`));
  }
}

export interface AgendaCollectorOptions {
  db: Db;
  flags: (f: FlagName) => boolean;
  intervalMs?: number;
  firstDelayMs?: number;
  now?: () => Date;
  /** Só para teste: o padrão é o coletor real (robots.txt, SSRF, teto e pausa por host persistentes). */
  ler?: LerPagina;
  onResult?: (r: ResumoAgenda, linha: string) => void;
  onError?: (e: unknown) => void;
}

export function startAgendaCollector(o: AgendaCollectorOptions): { stop(): void; tick(): Promise<ResumoAgenda | null> } | null {
  if (!o.flags('agendaColetor')) return null;
  const now = o.now ?? (() => new Date());
  const store = new PgAgendaStore(o.db, now);
  let ler = o.ler;
  if (!ler) {
    // contador por host no banco, o mesmo do coletor de notícias: a Panrotas vê um teto só, somadas as duas coletas
    const store = new PgEditorialStore(o.db);
    const collector = new Collector(createNodeFetcher(), { flags: { editorialCollector: true }, ...registeredCollectorGuards(store, 'agenda') });
    ler = (url) => collector.fetchPage(PANROTAS_AGENDA_SOURCE, url).then((r) => (r.skip ? { skip: r.skip } : { body: r.body! }));
  }
  let running = false;
  let interval: ReturnType<typeof setInterval> | null = null;
  const tick = async (): Promise<ResumoAgenda | null> => {
    if (running) return null;
    running = true;
    try {
      const r = await rodadaAgenda({ store, ler: ler!, hoje: now().toISOString().slice(0, 10) });
      o.onResult?.(r, linhaAgenda(r));
      return r;
    } catch (e) {
      o.onError?.(e);
      return null;
    } finally {
      running = false;
    }
  };
  const first = setTimeout(() => {
    void tick();
    interval = setInterval(() => void tick(), o.intervalMs ?? AGENDA_INTERVAL_MS);
  }, o.firstDelayMs ?? AGENDA_FIRST_DELAY_MS);
  return {
    tick,
    stop() {
      clearTimeout(first);
      if (interval) clearInterval(interval);
    },
  };
}
