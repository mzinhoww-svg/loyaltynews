// Flag lnContaCabecalho (alternativa de 17/12/2026): acesso à Conta LN no cabeçalho do portal. Desligada, o cabeçalho não muda;
// ligada, aparece o link para /conta/entrar na barra e no painel do Menu. O "Entrar" do rodapé (Studio) não é afetado.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SiteHeader, type NavFlags } from '../../app/(portal)/_components/SiteHeader';
import { EDITORIAS } from '../../app/(portal)/_lib/editorias';
import { resetRuntimeFlagsForTest } from '../runtime-flags';
import { contaNoCabecalho } from './conta-cabecalho';

vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ push: () => undefined }) }));

const BASE: NavFlags = { theLoyal: true, marketData: true, podcast: false, intelligence: false, programas: true, campanhas: true, executivos: true, pro: true };
const cabecalho = (flags: NavFlags) => renderToStaticMarkup(createElement(SiteHeader, { flags, editorias: EDITORIAS, mainMenu: null }));

describe('cabeçalho do portal: Conta LN (flag lnContaCabecalho)', () => {
  it('desligada: o cabeçalho é idêntico ao de antes e não leva à Conta LN', () => {
    const antes = cabecalho(BASE);
    expect(cabecalho({ ...BASE, contaCabecalho: false })).toBe(antes);
    expect(antes).not.toContain('/conta/entrar');
    expect(antes).not.toContain('pt-conta-acesso');
    expect(antes).not.toContain('/studio/entrar'); // o Entrar do Studio segue só no rodapé
  });

  it('ligada: "Entrar" com ícone de pessoa para /conta/entrar na barra e no painel do Menu (sem sessão no HTML do servidor)', () => {
    const html = cabecalho({ ...BASE, contaCabecalho: true });
    const links = html.match(/<a [^>]*class="pt-conta-acesso[^"]*"[^>]*>.*?<\/a>/g) ?? [];
    expect(links).toHaveLength(2); // barra (ações) + painel do Menu
    for (const l of links) {
      expect(l).toContain('href="/conta/entrar"');
      expect(l).toContain('>Entrar</span>');
      expect(l).toContain('data-sessao="nao"');
      expect(l).toMatch(/<svg[^>]*aria-hidden="true"/); // ícone decorativo; o nome do link é o texto
    }
    expect(links.some((l) => l.includes('pt-conta-acesso--painel'))).toBe(true);
    expect(html).not.toContain('/studio/entrar');
    // o resto do cabeçalho continua: busca, tema, Anuncie e o botão The Loyal
    expect(html).toContain('href="/midia-kit"');
    expect(html).toContain('href="/the-loyal"');
    expect(html).toContain('lnk-tema-escolha');
  });
});

describe('contaNoCabecalho (o que o layout do portal passa ao cabeçalho)', () => {
  afterEach(() => { vi.unstubAllEnvs(); resetRuntimeFlagsForTest(); });
  const com = (appEnv: string, flagsOn?: string) => {
    vi.stubEnv('APP_ENV', appEnv);
    if (flagsOn !== undefined) vi.stubEnv('LN_FLAGS_ON', flagsOn);
    resetRuntimeFlagsForTest();
    return contaNoCabecalho();
  };

  it('produção (commit atual): desligada, mesmo com a Conta LN no ar', () => expect(com('production')).toBe(false));
  it('local/CI: desligada', () => expect(com('')).toBe(false));
  it('staging com lnConta e lnContaCabecalho: ligada', () => expect(com('staging', 'lnConta,lnContaCabecalho')).toBe(true));
  it('staging só com lnContaCabecalho (sem a Conta LN): desligada, para não levar a um 404', () => expect(com('staging', 'lnContaCabecalho')).toBe(false));
});
