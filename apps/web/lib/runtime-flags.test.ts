import { afterEach, describe, expect, it } from 'vitest';
import { initRuntimeFlags, resetRuntimeFlagsForTest, runtimeFlagNames, runtimeFlags } from './runtime-flags';

afterEach(() => resetRuntimeFlagsForTest());

describe('runtime-flags (memo da subida)', () => {
  it('deps e health leem o mesmo resultado memoizado', () => {
    initRuntimeFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'intelligencePessoas' });
    expect(runtimeFlags().intelligencePessoas).toBe(true);
    expect(runtimeFlagNames()).toEqual(['intelligencePessoas']);
  });
  it('produção limpa: só as flags por commit (DP-57, DP-76, DP-115, DP-118); adServerVendas e intelligencePessoas ligadas por commit, openbotDispatch e leitorViaProvedor desligadas', () => {
    initRuntimeFlags({ APP_ENV: 'production' });
    expect(runtimeFlagNames()).toEqual(['portalFormularios', 'publicacaoPortal', 'editorialCollector', 'editorialPipeline', 'modelosHabilitados', 'publicacaoAutonoma', 'instagram', 'linkedin', 'intelligencePessoas', 'adServerVendas', 'agendaColetor', 'portalMarketData', 'intelligenceAssinantes', 'analytics', 'lnMarketData', 'lnProgramas', 'lnCampanhas', 'lnPro', 'lnPatrocinio', 'lnConta', 'lnContaCabecalho']);
    expect(runtimeFlags().portalFormularios).toBe(true);
    expect(runtimeFlags().publicacaoPortal).toBe(true);
    expect(runtimeFlags().publicacaoAutonoma).toBe(true); // DP-115
    expect(runtimeFlags().adServerVendas).toBe(true); // DP-118
    expect(runtimeFlags().intelligencePessoas).toBe(true); // DP-118
    expect(runtimeFlags().openbotDispatch).toBe(false);
    expect(runtimeFlags().leitorViaProvedor).toBe(false);
  });
  it('configuração inválida lança na inicialização', () => {
    expect(() => initRuntimeFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'openbotDispatch' })).toThrow(/openbotDispatch sem decisão para production/);
    // flag com decisão de produção (DP-118) também lança: em produção a variável não liga nada, só o commit
    expect(() => initRuntimeFlags({ APP_ENV: 'production', LN_FLAGS_ON: 'intelligencePessoas' })).toThrow(/por LN_FLAGS_ON em production; em produção a flag liga só por commit/);
  });
  it('cópia: mutar o retorno não altera o memo', () => {
    initRuntimeFlags({ APP_ENV: 'staging', LN_FLAGS_ON: 'intelligencePessoas' });
    runtimeFlags().intelligencePessoas = false;
    expect(runtimeFlags().intelligencePessoas).toBe(true);
  });
});
