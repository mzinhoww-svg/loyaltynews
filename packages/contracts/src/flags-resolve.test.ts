import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DECISION_ID, FLAG_DEFAULTS, FLAG_RELEASES, PRODUCTION_FLAGS_ON, PRODUCTION_HOSTS, flagEnvFrom, productionFlagsByCommit, resolveFlags } from './flags';

describe('ADR-022 resolveFlags', () => {
  it('sem nada configurado: tudo desligado', () => {
    const r = resolveFlags({});
    expect(r.state).toEqual(FLAG_DEFAULTS);
    expect(r.on).toEqual([]);
    expect(Object.values(FLAG_DEFAULTS).every((v) => v === false)).toBe(true);
  });

  it('staging liga intelligencePessoas com DP-38 e loga a decisão', () => {
    const r = resolveFlags({ APP_ENV: ' Staging ', LN_FLAGS_ON: ' intelligencePessoas , ,' });
    expect(r.ambiente).toBe('staging');
    expect(r.state.intelligencePessoas).toBe(true);
    expect(r.on).toEqual(['intelligencePessoas']);
    expect(r.logLine).toBe('flags ligadas: intelligencePessoas (DP-38, staging)');
    expect(Object.entries(r.state).filter(([, v]) => v).length).toBe(1);
  });

  it('produção (production e producao) recusa flag sem decisão de produção, mensagem exata', () => {
    for (const APP_ENV of ['production', 'PRODUCAO', ' producao ']) {
      expect(() => resolveFlags({ APP_ENV, LN_FLAGS_ON: 'openbotDispatch' })).toThrow(
        new Error('Subida recusada: flag openbotDispatch sem decisão para production (ADR-022)'),
      );
    }
  });

  it('flag conhecida sem entrada no registro: recusada', () => {
    expect(() => resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'planosPagos' })).toThrow(
      'Subida recusada: flag planosPagos sem decisão para staging (ADR-022)',
    );
  });

  it('adendo 2: leitorViaProvedor nasce desligada, liga só no staging (DP-32) e produção não sobe', () => {
    expect(FLAG_DEFAULTS.leitorViaProvedor).toBe(false);
    expect(resolveFlags({}).state.leitorViaProvedor).toBe(false);
    expect(resolveFlags({ APP_ENV: 'staging' }).state.leitorViaProvedor).toBe(false);
    const r = resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'leitorViaProvedor' });
    expect(r.state.leitorViaProvedor).toBe(true);
    expect(r.logLine).toBe('flags ligadas: leitorViaProvedor (DP-32, staging)');
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'leitorViaProvedor' })).toThrow(
      new Error('Subida recusada: flag leitorViaProvedor sem decisão para production (ADR-022)'),
    );
  });

  it('DP-41: openbotDispatch liga só no staging', () => {
    const r = resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'intelligencePessoas,openbotDispatch' });
    expect(r.on).toEqual(['intelligencePessoas', 'openbotDispatch']);
    expect(r.logLine).toBe('flags ligadas: intelligencePessoas (DP-38, staging), openbotDispatch (DP-41, staging)');
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'openbotDispatch' })).toThrow(
      'Subida recusada: flag openbotDispatch sem decisão para production (ADR-022)',
    );
  });

  it('nome desconhecido: recusado em staging e produção, mensagem exata', () => {
    for (const APP_ENV of ['staging', 'production']) {
      expect(() => resolveFlags({ APP_ENV, LN_FLAGS_ON: 'flagInexistente' })).toThrow(
        new Error('Subida recusada: flag desconhecida flagInexistente em LN_FLAGS_ON (ADR-022)'),
      );
    }
  });

  it('diferencia maiúsculas', () => {
    expect(() => resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'IntelligencePessoas' })).toThrow(/flag desconhecida IntelligencePessoas/);
  });

  it('nunca ecoa o valor bruto: nome fora do formato vira "nome inválido"', () => {
    const segredo = 'sk-abc123/<script>';
    let msg = '';
    try {
      resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: `intelligencePessoas,${segredo}` });
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toBe('Subida recusada: flag desconhecida nome inválido em LN_FLAGS_ON (ADR-022)');
    expect(msg).not.toContain('sk-');
  });

  it('entrada acima de 512 caracteres: recusada sem ecoar', () => {
    const big = 'intelligencePessoas,'.repeat(30);
    expect(() => resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: big })).toThrow(/acima de 512 caracteres/);
  });

  it('ambiente desconhecido não liga nada e avisa se LN_FLAGS_ON vier preenchida', () => {
    for (const APP_ENV of [undefined, 'development', 'ci', 'homologacao', 'local']) {
      const r = resolveFlags({ APP_ENV, LN_FLAGS_ON: 'intelligencePessoas' });
      expect(r.on).toEqual([]);
      expect(r.state.intelligencePessoas).toBe(false);
      expect(r.warnings.length).toBe(1);
    }
    expect(resolveFlags({ APP_ENV: 'ci' }).warnings).toEqual([]);
  });

  it('flagEnvFrom normaliza como o indexing', () => {
    expect(flagEnvFrom(' STAGING')).toBe('staging');
    expect(flagEnvFrom('production')).toBe('production');
    expect(flagEnvFrom('producao')).toBe('production');
    expect(flagEnvFrom('prod')).toBeNull();
  });

  it('N7: staging recusa PORTAL_INDEXAVEL definida', () => {
    expect(() => resolveFlags({ APP_ENV: 'staging', PORTAL_INDEXAVEL: '' })).toThrow(/PORTAL_INDEXAVEL/);
    expect(() => resolveFlags({ APP_ENV: 'production', PORTAL_INDEXAVEL: '1' })).not.toThrow();
  });

  it('N5: todo id do registro é DP-NN(N) ou null', () => {
    for (const [, rel] of Object.entries(FLAG_RELEASES)) {
      for (const id of [rel.staging, rel.production]) if (id !== null) expect(id).toMatch(DECISION_ID);
    }
    expect(DECISION_ID.test('DP-?? (piloto)')).toBe(false);
    expect(DECISION_ID.test('DP-38')).toBe(true);
    expect(FLAG_RELEASES.intelligencePessoas).toEqual({ staging: 'DP-38', production: 'DP-118' }); // DP-118: ligada em produção por commit
    expect(FLAG_RELEASES.openbotDispatch).toEqual({ staging: 'DP-41', production: null });
    expect(FLAG_RELEASES.leitorViaProvedor).toEqual({ staging: 'DP-32', production: null });
    expect(FLAG_RELEASES.adServerVendas).toEqual({ staging: 'DP-43', production: 'DP-118' }); // DP-118: ligada em produção por commit
  });

  it('DP-43 e DP-118: adServerVendas liga por variável só no staging; produção recusa a variável (liga só por commit), local e sem APP_ENV ignoram', () => {
    const on = resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'adServerVendas' });
    expect(on.state.adServerVendas).toBe(true);
    expect(on.logLine).toContain('adServerVendas (DP-43, staging)');
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'adServerVendas' })).toThrow(
      new Error('Subida recusada: flag adServerVendas por LN_FLAGS_ON em production; em produção a flag liga só por commit (PRODUCTION_FLAGS_ON) (ADR-022)'),
    );
    expect(resolveFlags({ LN_FLAGS_ON: 'adServerVendas' }).state.adServerVendas).toBe(false); // sem APP_ENV: ignorada
    expect(resolveFlags({ APP_ENV: 'staging' }).state.adServerVendas).toBe(false); // sem LN_FLAGS_ON: desligada
    expect(FLAG_DEFAULTS.adServerVendas).toBe(false); // padrão do código continua desligado
  });

  it('DP-57, DP-76, DP-115 e DP-118: produção liga EXATAMENTE as flags por commit, sem variável; log e on corretos', () => {
    for (const APP_ENV of ['production', 'PRODUCAO', ' producao ']) {
      const r = resolveFlags({ APP_ENV });
      expect(r.ambiente).toBe('production');
      expect(r.on).toEqual(['portalFormularios', 'publicacaoPortal', 'editorialCollector', 'editorialPipeline', 'modelosHabilitados', 'publicacaoAutonoma', 'instagram', 'linkedin', 'intelligencePessoas', 'adServerVendas', 'agendaColetor', 'portalMarketData', 'intelligenceAssinantes', 'analytics', 'lnMarketData', 'lnProgramas', 'lnCampanhas', 'lnPro', 'lnPatrocinio', 'lnConta', 'lnContaCabecalho']);
      expect(r.state).toEqual({ ...FLAG_DEFAULTS, portalFormularios: true, publicacaoPortal: true, editorialCollector: true, editorialPipeline: true, modelosHabilitados: true, publicacaoAutonoma: true, instagram: true, linkedin: true, intelligencePessoas: true, adServerVendas: true, agendaColetor: true, portalMarketData: true, intelligenceAssinantes: true, analytics: true, lnMarketData: true, lnProgramas: true, lnCampanhas: true, lnPro: true, lnPatrocinio: true, lnConta: true, lnContaCabecalho: true });
      expect(r.logLine).toBe('flags ligadas: portalFormularios (DP-57, production, por commit), publicacaoPortal (DP-76, production, por commit), editorialCollector (DP-115, production, por commit), editorialPipeline (DP-115, production, por commit), modelosHabilitados (DP-115, production, por commit), publicacaoAutonoma (DP-115, production, por commit), instagram (DP-115, production, por commit), linkedin (DP-115, production, por commit), intelligencePessoas (DP-118, production, por commit), adServerVendas (DP-118, production, por commit), agendaColetor (DP-126, production, por commit), portalMarketData (DP-132, production, por commit), intelligenceAssinantes (DP-136, production, por commit), analytics (DP-137, production, por commit), lnMarketData (DP-140, production, por commit), lnProgramas (DP-141, production, por commit), lnCampanhas (DP-141, production, por commit), lnPro (DP-142, production, por commit), lnPatrocinio (DP-143, production, por commit), lnConta (DP-144, production, por commit), lnContaCabecalho (DP-145, production, por commit)');
      expect(r.warnings).toEqual([]);
    }
    expect(FLAG_RELEASES.portalFormularios).toEqual({ staging: 'DP-57', production: 'DP-57' });
    expect([...PRODUCTION_FLAGS_ON]).toEqual(['portalFormularios', 'publicacaoPortal', 'editorialCollector', 'editorialPipeline', 'modelosHabilitados', 'publicacaoAutonoma', 'instagram', 'linkedin', 'intelligencePessoas', 'adServerVendas', 'agendaColetor', 'portalMarketData', 'intelligenceAssinantes', 'analytics', 'lnMarketData', 'lnProgramas', 'lnCampanhas', 'lnPro', 'lnPatrocinio', 'lnConta', 'lnContaCabecalho']);
    expect(FLAG_DEFAULTS.portalFormularios).toBe(false); // o padrão do código continua desligado
  });

  it('DP-76, DP-115 e DP-118: publicacaoPortal, publicacaoAutonoma e intelligencePessoas têm decisão nos dois ambientes; em produção ligam só por commit', () => {
    expect(FLAG_RELEASES.publicacaoPortal).toEqual({ staging: 'DP-76', production: 'DP-76' });
    expect(FLAG_DEFAULTS.publicacaoPortal).toBe(false);
    const prod = resolveFlags({ APP_ENV: 'production' });
    expect(prod.state.publicacaoAutonoma).toBe(true); // DP-115
    expect(prod.state.intelligencePessoas).toBe(true); // DP-118
    expect(FLAG_RELEASES.intelligencePessoas.production).toBe('DP-118');
    expect(FLAG_RELEASES.publicacaoAutonoma).toEqual({ staging: 'DP-115', production: 'DP-115' });
    // mesmo com decisão de produção, LN_FLAGS_ON continua recusada em produção: só liga por commit
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'publicacaoAutonoma' })).toThrow(/por LN_FLAGS_ON em production; em produção a flag liga só por commit/);
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'intelligencePessoas' })).toThrow(/flag intelligencePessoas por LN_FLAGS_ON em production; em produção a flag liga só por commit/);
    // flag sem decisão de produção continua recusada com a mensagem de falta de decisão
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'leitorViaProvedor' })).toThrow(/leitorViaProvedor sem decisão para production/);
  });

  it('DP-76: LN_FLAGS_ON continua recusada em produção para publicacaoPortal; no staging liga por variável, para ensaiar', () => {
    for (const APP_ENV of ['production', 'PRODUCAO', ' producao ']) {
      for (const LN_FLAGS_ON of ['publicacaoPortal', 'portalFormularios,publicacaoPortal']) {
        expect(() => resolveFlags({ APP_ENV, LN_FLAGS_ON })).toThrow(/por LN_FLAGS_ON em production; em produção a flag liga só por commit/);
      }
    }
    expect(resolveFlags({ APP_ENV: 'staging' }).state.publicacaoPortal).toBe(false);
    const stg = resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'publicacaoPortal' });
    expect(stg.on).toEqual(['publicacaoPortal']);
    expect(stg.logLine).toBe('flags ligadas: publicacaoPortal (DP-76, staging)');
  });

  it('DP-118: adServerVendas e intelligencePessoas LIGADAS em produção por commit (PRODUCTION_FLAGS_ON); openbotDispatch e leitorViaProvedor seguem desligadas', () => {
    const prod = resolveFlags({ APP_ENV: 'production' });
    for (const nome of ['adServerVendas', 'intelligencePessoas'] as const) {
      expect(prod.state[nome]).toBe(true);
      expect(prod.on).toContain(nome);
      expect((PRODUCTION_FLAGS_ON as readonly string[]).includes(nome)).toBe(true);
      expect(FLAG_RELEASES[nome].production).toBe('DP-118');
      expect(FLAG_DEFAULTS[nome]).toBe(false); // o padrão do código continua desligado
    }
    for (const nome of ['openbotDispatch', 'leitorViaProvedor'] as const) {
      expect(prod.state[nome]).toBe(false);
      expect((PRODUCTION_FLAGS_ON as readonly string[]).includes(nome)).toBe(false);
      expect(FLAG_RELEASES[nome].production).toBeNull();
    }
  });

  it('DP-57: LN_FLAGS_ON continua proibida em produção, mesmo para flag com decisão de produção', () => {
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'portalFormularios' })).toThrow(
      new Error('Subida recusada: flag portalFormularios por LN_FLAGS_ON em production; em produção a flag liga só por commit (PRODUCTION_FLAGS_ON) (ADR-022)'),
    );
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'adServerVendas' })).toThrow(
      new Error('Subida recusada: flag adServerVendas por LN_FLAGS_ON em production; em produção a flag liga só por commit (PRODUCTION_FLAGS_ON) (ADR-022)'),
    );
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'openbotDispatch' })).toThrow(/openbotDispatch sem decisão para production/);
    expect(() => resolveFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'flagInexistente' })).toThrow(/flag desconhecida flagInexistente/);
  });

  it('DP-57: a ligação por commit vale SÓ em production (staging, local, CI e sem APP_ENV não ligam nada sozinhos)', () => {
    for (const APP_ENV of [undefined, 'staging', 'development', 'ci', 'local', 'prod']) {
      const r = resolveFlags({ APP_ENV });
      expect(r.on).toEqual([]);
      expect(r.state.portalFormularios).toBe(false);
    }
    const stg = resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'portalFormularios' }); // staging: por variável, com a DP-57, para ensaiar
    expect(stg.on).toEqual(['portalFormularios']);
    expect(stg.logLine).toBe('flags ligadas: portalFormularios (DP-57, staging)');
  });

  it('DP-57: productionFlagsByCommit falha fechada (flag sem decisão de produção, desconhecida ou fora do formato)', () => {
    expect(productionFlagsByCommit(['portalFormularios', 'portalFormularios'])).toEqual([{ nome: 'portalFormularios', decisao: 'DP-57' }]);
    expect(productionFlagsByCommit(PRODUCTION_FLAGS_ON)).toEqual([
      { nome: 'portalFormularios', decisao: 'DP-57' },
      { nome: 'publicacaoPortal', decisao: 'DP-76' },
      ...(['editorialCollector', 'editorialPipeline', 'modelosHabilitados', 'publicacaoAutonoma', 'instagram', 'linkedin'] as const).map((nome) => ({ nome, decisao: 'DP-115' })),
      { nome: 'intelligencePessoas', decisao: 'DP-118' },
      { nome: 'adServerVendas', decisao: 'DP-118' },
      { nome: 'agendaColetor', decisao: 'DP-126' },
      { nome: 'portalMarketData', decisao: 'DP-132' },
      { nome: 'intelligenceAssinantes', decisao: 'DP-136' },
      { nome: 'analytics', decisao: 'DP-137' },
      { nome: 'lnMarketData', decisao: 'DP-140' },
      { nome: 'lnProgramas', decisao: 'DP-141' },
      { nome: 'lnCampanhas', decisao: 'DP-141' },
      { nome: 'lnPro', decisao: 'DP-142' },
      { nome: 'lnPatrocinio', decisao: 'DP-143' },
      { nome: 'lnConta', decisao: 'DP-144' },
      { nome: 'lnContaCabecalho', decisao: 'DP-145' },
    ]);
    expect(productionFlagsByCommit([])).toEqual([]);
    expect(() => productionFlagsByCommit(['openbotDispatch'])).toThrow(
      new Error('Subida recusada: flag openbotDispatch em PRODUCTION_FLAGS_ON sem decisão para production (ADR-022)'),
    );
    expect(() => productionFlagsByCommit(['leitorViaProvedor'])).toThrow(
      new Error('Subida recusada: flag leitorViaProvedor em PRODUCTION_FLAGS_ON sem decisão para production (ADR-022)'),
    );
    expect(() => productionFlagsByCommit(['planosPagos'])).toThrow(/planosPagos em PRODUCTION_FLAGS_ON sem decisão/);
    expect(() => productionFlagsByCommit(['flagInexistente'])).toThrow(/PRODUCTION_FLAGS_ON com flag desconhecida flagInexistente/);
    expect(() => productionFlagsByCommit(['sk-abc/<x>'])).toThrow(new Error('Subida recusada: PRODUCTION_FLAGS_ON com flag desconhecida nome inválido (ADR-022)'));
    // o conjunto real do contrato é válido
    expect(() => productionFlagsByCommit(PRODUCTION_FLAGS_ON)).not.toThrow();
  });

  it('lnContaCabecalho (DP-145, 18/12/2026): "Entrar" da Conta LN no cabeçalho liga em produção por commit', () => {
    expect(FLAG_DEFAULTS.lnContaCabecalho).toBe(false);
    expect(FLAG_RELEASES.lnContaCabecalho).toEqual({ staging: 'DP-139', production: 'DP-145' });
    expect((PRODUCTION_FLAGS_ON as readonly string[]).includes('lnContaCabecalho')).toBe(true);
    const stg = resolveFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'lnConta,lnContaCabecalho' });
    expect(stg.state.lnContaCabecalho).toBe(true);
    expect(stg.logLine).toContain('lnContaCabecalho (DP-139, staging)');
    expect(resolveFlags({ APP_ENV: 'production' }).state.lnContaCabecalho).toBe(true);
    expect(resolveFlags({ APP_ENV: '', LN_FLAGS_ON: 'lnContaCabecalho' }).state.lnContaCabecalho).toBe(false);
  });

  it('N6: todo id de produção existe em governance/decisions.yaml', () => {
    const yaml = readFileSync(new URL('../../../governance/decisions.yaml', import.meta.url), 'utf8');
    for (const [, rel] of Object.entries(FLAG_RELEASES)) {
      const id = rel.production as string | null;
      if (id !== null) expect(yaml).toContain(`"id": "${id}"`);
    }
  });

  it('N7 (DP-54): o staging recusa NEXT_PUBLIC_SITE_URL de qualquer host de produção (www, apex e o host da Vertra), em qualquer caixa; o host do staging passa', () => {
    expect([...PRODUCTION_HOSTS].sort()).toEqual(['loyaltynews.com.br', 'loyaltynews.vertraweb.app', 'www.loyaltynews.com.br']);
    for (const url of ['https://www.loyaltynews.com.br', 'https://loyaltynews.com.br/', 'https://loyaltynews.vertraweb.app', 'https://WWW.LoyaltyNews.com.br/qualquer']) {
      expect(() => resolveFlags({ APP_ENV: 'staging', NEXT_PUBLIC_SITE_URL: url })).toThrow(/NEXT_PUBLIC_SITE_URL de produção/);
    }
    expect(() => resolveFlags({ APP_ENV: 'staging', NEXT_PUBLIC_SITE_URL: 'https://loyaltynews-stg.vertraweb.app' })).not.toThrow();
    // a produção em si não é barrada por esta regra (ela só vale para o modo staging)
    expect(() => resolveFlags({ APP_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://www.loyaltynews.com.br' })).not.toThrow();
  });
});
