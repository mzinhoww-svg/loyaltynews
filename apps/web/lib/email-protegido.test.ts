import { createElement, Fragment, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Email, LinkEmail, comEmails } from '../app/(portal)/_components/Email';
import { INFO_DOCS } from '../app/(portal)/_lib/institutional';

const html = (no: ReactNode) => renderToStaticMarkup(createElement(Fragment, null, no));
/** E-mails que sobram fora dos trechos protegidos: são os que o Cloudflare reescreveria. */
const expostos = (h: string) => h.replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g, '').match(/[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z.]{2,}/gi) ?? [];

describe('e-mails do portal ficam fora da reescrita do Cloudflare (erro #418)', () => {
  it('endereço e link saem inteiros entre os marcadores', () => {
    expect(html(createElement(Email, { endereco: 'contato@loyaltynews.com.br' }))).toContain('<!--email_off-->contato@loyaltynews.com.br<!--/email_off-->');
    const l = html(createElement(LinkEmail, { endereco: 'contato@loyaltynews.com.br', rotulo: 'Escrever', className: 'ln-btn', testId: 'x', sublinhado: true }));
    expect(l).toContain('<!--email_off--><a href="mailto:contato@loyaltynews.com.br" class="ln-btn" style="text-decoration:underline" data-testid="x">Escrever</a><!--/email_off-->');
  });

  it('nada vira HTML: conteúdo é escapado', () => {
    const h = html([createElement(Email, { key: 1, endereco: '"><script>x()</script>' }), createElement(LinkEmail, { key: 2, endereco: 'a"b@x.com', rotulo: '<img src=x>' })]);
    expect(h).not.toMatch(/<script|<img/);
    expect(h).toContain('mailto:a&quot;b@x.com');
  });

  it('texto corrido: todo e-mail das páginas institucionais fica protegido e o texto não muda', () => {
    const textos = Object.values(INFO_DOCS).flatMap((d) => d.sections.flatMap((s) => [...(s.paragraphs ?? []), ...(s.items ?? [])]));
    const comEndereco = textos.filter((t) => /@[a-z0-9-]+\./i.test(t));
    expect(comEndereco.length).toBeGreaterThan(3);
    for (const t of comEndereco) {
      const h = html(comEmails(t));
      expect(expostos(h), t.slice(0, 60)).toEqual([]);
      const texto = h.replace(/<!--[\s\S]*?-->|<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
      expect(texto).toBe(t);
    }
  });

  it('controle negativo: o texto sem proteção é apontado; texto sem e-mail passa direto', () => {
    expect(expostos(html('Escreva para contato@loyaltynews.com.br.'))).toHaveLength(1);
    expect(comEmails('Sem endereço aqui.')).toBe('Sem endereço aqui.');
  });
});
