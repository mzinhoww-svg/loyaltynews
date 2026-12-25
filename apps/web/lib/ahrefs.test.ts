import { describe, expect, it } from 'vitest';
import { podeMedirAhrefs, type ContextoAhrefs } from '../app/(portal)/_medicao/ahrefs';

const base: ContextoAhrefs = { producao: true, host: 'www.loyaltynews.com.br', caminho: '/noticias', referrer: '', sinalNaoRastrear: false };

describe('Ahrefs Web Analytics', () => {
  it('mede as páginas públicas do domínio do portal, com ou sem referrer', () => {
    expect(podeMedirAhrefs(base)).toBe(true);
    expect(podeMedirAhrefs({ ...base, caminho: '/', referrer: 'https://www.google.com/' })).toBe(true);
    // prefixo parecido não é página do leitor
    expect(podeMedirAhrefs({ ...base, caminho: '/contato' })).toBe(true);
  });

  it('não mede fora da produção, em outro domínio ou com GPC/DNT', () => {
    expect(podeMedirAhrefs({ ...base, producao: false })).toBe(false);
    for (const host of ['localhost', 'ln-prod-web.vertraweb.app', 'www.loyaltynews.com.br.exemplo.com']) expect(podeMedirAhrefs({ ...base, host })).toBe(false);
    expect(podeMedirAhrefs({ ...base, sinalNaoRastrear: true })).toBe(false);
  });

  it('não mede as páginas do leitor nem a página aberta a partir delas (o endereço pode levar chave de acesso)', () => {
    for (const caminho of ['/conta', '/conta/descadastro', '/assinante/abc123']) expect(podeMedirAhrefs({ ...base, caminho })).toBe(false);
    expect(podeMedirAhrefs({ ...base, referrer: 'https://www.loyaltynews.com.br/assinante/abc123' })).toBe(false);
  });
});
