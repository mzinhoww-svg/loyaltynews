// Incidente de 17/12/2026: a rodada da Fábrica travava o worker (CPU 100%, log parado, RAM até ~900 MB). A carga das matérias já
// conhecidas no dedupe comparava cada evidência com todas as anteriores (Jaccard O(n²), síncrono): com milhares de evidências no banco,
// minutos de laço de eventos bloqueado. As conhecidas agora entram sem comparação entre si, e só as recentes entram no índice de semelhança.
import { describe, expect, it } from 'vitest';
import { Deduper } from '../dedupe/dedupe';
import { KNOWN_SIMILARITY_WINDOW_DAYS, seedKnown } from '../factory/collect';
import type { ArticleRecord } from '../api/store';

const A = 'O Programa Alfa (MOCK) anunciou parceria com a Varejista Beta para acúmulo de 2 pontos por real gasto a partir de dezembro de 2026.';
const A2 = 'Programa Alfa (MOCK) anunciou uma parceria com a Varejista Beta para acúmulo de 2 pontos por real gasto, a partir de dezembro de 2026.';
const NOW = new Date('2026-12-17T04:00:00Z');
const DAY = 86_400_000;

let seedN = 1;
const rnd = () => { seedN = (seedN * 1103515245 + 12345) % 2 ** 31; return seedN; };
const texto = () => Array.from({ length: 450 }, () => `p${(rnd() % 5000).toString(36)}`).join(' ');

function art(id: string, url: string, text: string, fetchedAt: Date): ArticleRecord {
  return { articleId: id, evidences: [{ id: `ev_${id}`, sourceId: 's', url, canonicalUrl: url, fetchedAt: fetchedAt.toISOString(), contentSha256: '', title: 't', text, publishedAt: null, suspicious: false, suspiciousReasons: [] }] } as unknown as ArticleRecord;
}

describe('dedupe: carga das conhecidas', () => {
  it('seed registra sem comparar e add de item novo ainda acha o semelhante', () => {
    const d = new Deduper();
    d.seed({ id: '1', url: 'https://x.example/a', title: 't', text: A });
    d.seed({ id: '2', url: 'https://x.example/b', title: 't', text: A }); // igual à 1: antes virava duplicata e nem entrava; agora só registra
    const m = d.add({ id: '3', url: 'https://x.example/c', title: 't', text: A2 });
    expect(m?.reason).toBe('similar');
  });

  it('seed sem semelhança guarda só URL e hash', () => {
    const d = new Deduper();
    d.seed({ id: '1', url: 'https://x.example/a', title: 't', text: A }, { similarity: false });
    expect(d.add({ id: '2', url: 'https://x.example/b', title: 't', text: A2 })).toBeNull();
    expect(d.add({ id: '3', url: 'https://x.example/a', title: 'x', text: 'outro' })?.reason).toBe('same_url');
    expect(d.check({ id: '4', url: 'https://x.example/z', title: 't', text: A })?.reason).toBe('same_hash');
  });

  it('milhares de conhecidas carregam em tempo linear (antes: minutos)', async () => {
    const known = Array.from({ length: 3000 }, (_, i) => art(`a${i}`, `https://x.example/${i}`, texto(), new Date(NOW.getTime() - (i % 20) * DAY)));
    const d = new Deduper();
    const t = Date.now();
    await seedKnown(d, known, NOW);
    expect(Date.now() - t).toBeLessThan(10_000);
  });

  it('só evidências recentes entram no índice de semelhança; as antigas seguem por URL e hash', async () => {
    const velha = new Date(NOW.getTime() - (KNOWN_SIMILARITY_WINDOW_DAYS + 5) * DAY);
    const recente = new Date(NOW.getTime() - 2 * DAY);
    const d1 = new Deduper();
    await seedKnown(d1, [art('v', 'https://x.example/v', A, velha)], NOW);
    expect(d1.add({ id: 'n', url: 'https://x.example/n', title: 't', text: A2 })).toBeNull();
    expect(d1.check({ id: 'n2', url: 'https://x.example/v', title: 't', text: 'x' })?.reason).toBe('same_url');
    const d2 = new Deduper();
    await seedKnown(d2, [art('r', 'https://x.example/r', A, recente)], NOW);
    expect(d2.add({ id: 'n', url: 'https://x.example/n', title: 't', text: A2 })?.of).toBe('r');
  });

  it('a carga devolve o laço de eventos no meio (motor e vigia de memória seguem rodando)', async () => {
    const known = Array.from({ length: 500 }, (_, i) => art(`a${i}`, `https://x.example/${i}`, A + i, NOW));
    let ticks = 0;
    const timer = setInterval(() => { ticks++; }, 0);
    await seedKnown(new Deduper(), known, NOW);
    clearInterval(timer);
    expect(ticks).toBeGreaterThan(0);
  });
});
