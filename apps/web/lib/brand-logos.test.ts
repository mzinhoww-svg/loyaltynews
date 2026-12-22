import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PROGRAMS } from '@ln/intelligence';
import { CHAVES_POR_MARCA, logoDe, logoDoCadastro } from '@/app/(portal)/indicadores/_proposta/logos';
import { logoEmpresa } from '@/app/(portal)/_lib/executivos-marcas';

/**
 * Logos das marcas no site (pedido do dono, 17/12/2026: "use sempre imagem, nunca texto"). Cada marca mapeada tem o padrao.png
 * versionado (512×512); programas, emissores e empresas da base caem numa imagem, e só as listadas em SEM_IMAGEM mostrariam monograma.
 */
const web = resolve(__dirname, '..');
const brands = resolve(web, 'public', 'brands');
type Px = { data: Buffer; info: { width: number; height: number; channels: number } };
type Sharp = (b: Buffer) => { metadata(): Promise<{ width?: number; height?: number; format?: string }>; raw(): { toBuffer(o: { resolveWithObject: true }): Promise<Px> } };
const sharp = createRequire(resolve(web, '..', '..', 'package.json'))('sharp') as Sharp;

/** Programas publicados no cadastro (slug e nome, como em /programas em 17/12/2026). */
const PROGRAMAS_PUBLICADOS: Array<[string, string]> = [
  ['aadvantage', 'AAdvantage'], ['aeroplan', 'Aeroplan'], ['all-accor', 'ALL Accor'], ['azul-fidelidade', 'Azul Fidelidade'], ['c6-atomos', 'C6 Átomos'],
  ['copa-connectmiles', 'ConnectMiles'], ['brb-curtai', 'Curtaí'], ['delta-skymiles', 'Delta SkyMiles'], ['emirates-skywards', 'Emirates Skywards'],
  ['esfera', 'Esfera'], ['flying-blue', 'Flying Blue'], ['hilton-honors', 'Hilton Honors'], ['iberia-club', 'Iberia Club'], ['ihg-one-rewards', 'IHG One Rewards'],
  ['inter-loop', 'Inter Loop'], ['km-de-vantagens', 'KMV (Km de Vantagens)'], ['latam-pass', 'LATAM Pass'], ['lifemiles', 'LifeMiles'], ['livelo', 'Livelo'],
  ['marriott-bonvoy', 'Marriott Bonvoy'], ['meliuz', 'Méliuz'], ['united-mileageplus', 'MileagePlus'], ['premmia', 'Petrobras Premmia'], ['btg-pactual', 'Pontos BTG'],
  ['nubank-rewards', 'Pontos Nubank Ultravioleta e Croma'], ['xp-investimentos', 'Pontos XP'], ['pontos-itau', 'Programa de Pontos Itaú'],
  ['sicredi', 'Programa de Recompensas Sicredi'], ['qatar-privilege-club', 'Qatar Airways Privilege Club'], ['shell-box', 'Shell Box Clube'], ['smiles', 'Smiles'],
  ['tap-miles-go', 'TAP Miles&Go'], ['british-airways-club', 'The British Airways Club'], ['turkish-miles-smiles', 'Turkish Airlines Miles&Smiles'],
  ['caixa-pontos', 'Uau CAIXA'], ['world-of-hyatt', 'World of Hyatt'], ['wyndham-rewards', 'Wyndham Rewards'],
];
/** Programa publicado sem imagem: nenhum desde 22/12/2026. Programa novo entra com o logo junto. */
const SEM_IMAGEM: string[] = [];

let cwd: ReturnType<typeof vi.spyOn>;
beforeAll(() => { cwd = vi.spyOn(process, 'cwd').mockReturnValue(web); });
afterAll(() => cwd.mockRestore());

describe('logos das marcas (public/brands)', () => {
  it('toda pasta tem só o padrao.png 512×512 e toda marca mapeada tem pasta', async () => {
    const pastas = readdirSync(brands);
    for (const slug of Object.keys(CHAVES_POR_MARCA)) expect(pastas, slug).toContain(slug);
    for (const slug of pastas) {
      expect(readdirSync(resolve(brands, slug)), slug).toEqual(['padrao.png']);
      const m = await sharp(readFileSync(resolve(brands, slug, 'padrao.png'))).metadata();
      expect([m.width, m.height, m.format], slug).toEqual([512, 512, 'png']);
    }
  });

  it('cada programa do motor de campanhas (origem e destino da API pública) tem imagem', () => {
    for (const p of PROGRAMS) {
      expect(logoDe(p.id), p.id).toMatch(/^\/brands\/[a-z0-9-]+\/padrao\.png$/);
      expect(logoDe(p.name), p.name).toBe(logoDe(p.id));
    }
  });

  it('as telas de programa usam a mesma busca de logo: sem marca no Studio, a imagem versionada (37 de 37 mostravam só iniciais, 21/12/2026)', () => {
    expect(logoDoCadastro({ slug: 'livelo', nome: 'Livelo', marca: null })).toBe('/brands/livelo/padrao.png');
    expect(logoDoCadastro({ slug: 'livelo', nome: 'Livelo', marca: { logo: '/aprovado.svg' } })).toBe('/aprovado.svg');
    const portal = resolve(web, 'app', '(portal)');
    for (const tela of ['programas/page.tsx', 'programas/comparar/page.tsx', 'programas/_components/PaginaPrograma.tsx', '_components/ProgramasNaBusca.tsx', '_components/NestaMateria.tsx']) {
      const fonte = readFileSync(resolve(portal, tela), 'utf8');
      expect(fonte, tela).toContain('logoDoCadastro(p)');
      expect(fonte, tela).not.toMatch(/marca\?\.logo/);
    }
  });

  it('listas de programas na conta e nos parceiros levam o logo ao lado do nome (22/12/2026: a conta mostrava só texto)', () => {
    const portal = resolve(web, 'app', '(portal)');
    const conta = readFileSync(resolve(portal, 'conta/_components/ContaPainel.tsx'), 'utf8');
    expect(conta).toContain('<SeloLogo nome={f.nome} src={logos[f.slug]} />');
    expect(conta).toContain('src={logos[a.programa]}');
    expect(readFileSync(resolve(portal, 'programas/_components/PaginaPrograma.tsx'), 'utf8')).toContain('<SeloLogo nome={x.nome} src={logo} />');
  });

  it('programas publicados: imagem pelo slug e pelo nome; só os de SEM_IMAGEM caem no monograma', () => {
    const sem = PROGRAMAS_PUBLICADOS.filter(([slug, nome]) => !logoDe(slug) && !logoDe(nome)).map(([slug]) => slug);
    expect(sem).toEqual(SEM_IMAGEM);
  });

  it('emissores dos cartões e nomes com acento ou pontuação', () => {
    for (const n of ['Itaú', 'Bradesco', 'Banco do Brasil', 'Santander', 'Caixa', 'C6 Bank', 'BRB', 'BTG Pactual', 'Nubank', 'Inter', 'Sicredi', 'Sicoob', 'XP', 'PagBank']) {
      expect(logoDe(n), n).not.toBeNull();
    }
    expect(logoDe('Itaú (Pontos Itaú / Iupp)')).toBe('/brands/itau/padrao.png');
    expect(logoDe('UAU (Caixa)')).toBe('/brands/caixa/padrao.png');
    expect(logoDe('Clube Exemplo')).toBeNull();
  });

  it('Itaú no logo laranja (não o branco): pixel do centro laranja', async () => {
    const { data, info } = await sharp(readFileSync(resolve(brands, 'itau', 'padrao.png'))).raw().toBuffer({ resolveWithObject: true });
    const i = (Math.floor(info.height * 0.3) * info.width + Math.floor(info.width / 2)) * info.channels;
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    expect(r).toBeGreaterThan(200);
    expect(g).toBeGreaterThan(70);
    expect(g).toBeLessThan(160);
    expect(b).toBeLessThan(60);
  });

  it('/executivos: bancos, bandeiras, companhias aéreas e hotéis da base com imagem existente', () => {
    for (const e of ['XP Inc.', 'PicPay', 'Visa', 'Mastercard', 'Azul', 'PagBank', 'Getnet', 'Porto Bank', 'Stone', 'Banco BV', 'GOL Linhas Aéreas', 'Cielo', 'Mercado Pago', 'LATAM Airlines', 'Banco Pan', 'Marriott International', 'Sicoob', 'Hilton', 'TAP Air Portugal', 'Avianca', 'Copa Airlines', 'American Express', 'Bradesco Cartões', 'Raízen (Shell Box)']) {
      const src = logoEmpresa(e);
      if (e === 'Porto Bank') { expect(src, e).toBeNull(); continue; }
      expect(src, e).not.toBeNull();
      expect(existsSync(resolve(web, 'public', src!.slice(1))), e).toBe(true);
    }
  });
});
