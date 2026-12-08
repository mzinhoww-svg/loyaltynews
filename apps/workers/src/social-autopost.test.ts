// Fiação das redes sociais no onPublished da Fábrica: LinkedIn ativo; Instagram só com MLABS_INSTAGRAM_PROFILE_ID; falha nunca chega à Fábrica.
// Sem rede: nenhum token real, fetch falso que conta chamadas.
import { describe, expect, it } from 'vitest';
import type { ArticleRecord } from '@ln/editorial';
import { InMemoryUploadLedger } from '@ln/growth';
import { composeOnPublished, isPrincipal, portaisDa, registrarReplicas, socialOnPublishedFromEnv } from './social-autopost';

const article = { articleId: 'ART-1', status: 'publicado', editoria: 'programas', evidences: [{ sourceId: 'livelo-programa' }] } as unknown as ArticleRecord;

describe('redes sociais depois da publicação', () => {
  it('LinkedIn é o canal ativo; Instagram fica desligado sem MLABS_INSTAGRAM_PROFILE_ID (o atalho MLABS_PROFILE_ID não liga)', () => {
    const ledger = new InMemoryUploadLedger();
    expect(socialOnPublishedFromEnv({}, { ledger }).channels).toEqual(['linkedin']);
    expect(socialOnPublishedFromEnv({ MLABS_MCP_TOKEN: 't', MLABS_PROFILE_ID: 'ext_X' }, { ledger }).channels).toEqual(['linkedin']);
    expect(socialOnPublishedFromEnv({ MLABS_INSTAGRAM_PROFILE_ID: 'ext_IG' }, { ledger }).channels).toEqual(['linkedin', 'instagram']);
  });

  it('gancho que falha só é registrado: não lança para a Fábrica e o próximo canal ainda roda', async () => {
    const lines: string[] = [];
    const ran: string[] = [];
    const on = composeOnPublished([
      { channel: 'linkedin', run: async () => { throw new Error('mLabs fora'); } },
      { channel: 'instagram', run: async () => { ran.push('instagram'); } },
    ], (l) => lines.push(l));
    await expect(on(article)).resolves.toBeUndefined();
    expect(ran).toEqual(['instagram']);
    expect(lines).toEqual(['[workers] social linkedin: falhou para ART-1: Error']);
  });

  it('em produção sem token: nada sai, o resultado é registrado e a promessa resolve', async () => {
    const lines: string[] = [];
    let fetches = 0;
    const fetchImpl = (async () => { fetches++; throw new Error('sem rede'); }) as unknown as typeof fetch;
    const s = socialOnPublishedFromEnv({ APP_ENV: 'production' }, { ledger: new InMemoryUploadLedger(), log: (l) => lines.push(l), fetchImpl });
    await expect(s.onPublished(article)).resolves.toBeUndefined();
    expect(fetches).toBe(0);
    expect(lines).toEqual(['[workers] social linkedin: ART-1 skipped motivo=materia_nao_publicada']);
  });

  it('DP-126: LinkedIn só com as principais do dia (mais replicadas entre portais, fonte oficial ou editorial próprio); o resto fica só no site', async () => {
    const reg = { get: (id: string) => ({ 'prog': { kind: 'loyalty_program' }, 'reg': { kind: 'regulator' }, 'blog': { kind: 'blog' }, 'gov': { kind: 'government' } } as Record<string, unknown>)[id] } as never;
    const a = (sourceId?: string, autoral = false) => ({ evidences: sourceId ? [{ sourceId }] : [], ...(autoral ? { draft: { autoral: { formato: 'analise' } } } : {}) }) as unknown as ArticleRecord;
    expect(isPrincipal(a('prog'), reg)).toBe(true);
    expect(isPrincipal(a('reg'), reg)).toBe(true);
    expect(isPrincipal(a('blog'), reg)).toBe(false);
    expect(isPrincipal(a('blog'), reg, 2)).toBe(true);
    expect(isPrincipal(a('gov'), reg)).toBe(false);
    expect(isPrincipal(a(undefined, true), reg)).toBe(true);
    const lines: string[] = [];
    const s = socialOnPublishedFromEnv({ APP_ENV: 'production' }, { ledger: new InMemoryUploadLedger(), log: (l) => lines.push(l) });
    await s.onPublished({ articleId: 'ART-2', status: 'publicado', editoria: 'travel', evidences: [{ sourceId: 'passageiro-de-primeira' }] } as unknown as ArticleRecord);
    expect(lines).toEqual(['[workers] social linkedin: ART-2 skipped motivo=nao_principal portais=1']);
  });

  it('DP-126: réplicas de outras fontes contam portais; a matéria que cruza o mínimo volta para o LinkedIn', async () => {
    const ledger = new InMemoryUploadLedger();
    const origem = async () => 'passageiro-de-primeira';
    expect(await registrarReplicas(ledger, [{ of: 'A', sourceId: 'passageiro-de-primeira', reason: 'already_in_store' }], origem)).toEqual([]);
    expect(await portaisDa(ledger, { articleId: 'A', evidences: [{ sourceId: 'passageiro-de-primeira' }] } as unknown as ArticleRecord)).toBe(1);
    expect(await registrarReplicas(ledger, [{ of: 'A', sourceId: 'melhores-destinos', reason: 'similar' }], origem)).toEqual(['A']);
    expect(await registrarReplicas(ledger, [{ of: 'A', sourceId: 'melhores-destinos', reason: 'similar' }, { of: 'A', sourceId: 'pontos-pra-voar', reason: 'similar' }], origem)).toEqual([]);
    expect(await portaisDa(ledger, { articleId: 'A', evidences: [{ sourceId: 'passageiro-de-primeira' }] } as unknown as ArticleRecord)).toBe(3);
    const s = socialOnPublishedFromEnv({ APP_ENV: 'production' }, { ledger, log: () => undefined });
    expect(await s.onDuplicates([{ of: 'B', sourceId: 'x', reason: 'same_hash' }], async () => 'y')).toEqual(['B']);
  });
});
