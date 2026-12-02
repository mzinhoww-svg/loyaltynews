import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createIntelligenceSlice } from '../app/(portal)/_lib/intelligence-source';
import type { PortalSource } from '../app/(portal)/_lib/types';
import PessoasPage from '../app/(portal)/intelligence/pessoas/page';
import MovesPage from '../app/(portal)/moves/page';

/** Campo `motivo` das listas de pessoas e Moves com `disponivel: false` (Backend, 243ef631). */
const fonte = vi.hoisted(() => ({ atual: undefined as unknown }));
vi.mock('../app/(portal)/_lib/source', () => ({ getSource: () => fonte.atual as PortalSource }));

const slice = (corpo: object) =>
  createIntelligenceSlice('http://api.invalid', async () => new Response(JSON.stringify(corpo), { status: 200, headers: { 'content-type': 'application/json' } }));
const vazio = (extra: object = {}) => slice({ data: [], total: 0, disponivel: false, ...extra });

const paginas = {
  pessoas: async () => PessoasPage({ searchParams: Promise.resolve({}) }),
  moves: async () => MovesPage({ searchParams: Promise.resolve({}) }),
};

describe('motivo de disponivel:false', () => {
  let erro: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    erro = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => erro.mockRestore());

  it.each(['recurso_desligado', 'sem_item_publicavel'])('o adaptador entrega %s em pessoas e Moves', async (motivo) => {
    for (const d of [await vazio({ motivo }).getPeopleDirectory(), await vazio({ motivo }).getMovesFeed()]) {
      expect(d).toMatchObject({ status: 'ok', available: false, reason: motivo });
    }
  });

  it('valor desconhecido, ausente ou junto de disponivel:true não vira motivo', async () => {
    for (const s of [vazio(), vazio({ motivo: 'porque_sim' }), slice({ data: [], total: 0, disponivel: true, motivo: 'recurso_desligado' })]) {
      expect(await s.getPeopleDirectory()).not.toHaveProperty('reason');
      expect(await s.getMovesFeed()).not.toHaveProperty('reason');
    }
  });

  it.each([
    ['pessoas', 'recurso_desligado', 'Este recurso está desligado nesta versão do portal.'],
    ['pessoas', 'sem_item_publicavel', 'O recurso está ligado, mas ainda não há item que possa ser publicado.'],
    ['moves', 'recurso_desligado', 'Este recurso está desligado nesta versão do portal.'],
    ['moves', 'sem_item_publicavel', 'O recurso está ligado, mas ainda não há item que possa ser publicado.'],
  ] as const)('a tela de %s diz o motivo %s', async (pagina, motivo, frase) => {
    fonte.atual = vazio({ motivo });
    const html = renderToStaticMarkup(await paginas[pagina]());
    expect(html).toMatch(new RegExp(`data-testid="motivo-indisponivel" data-motivo="${motivo}"[^>]*>${frase}`));
  });

  it.each(['pessoas', 'moves'] as const)('sem motivo (API anterior), a tela de %s não afirma causa', async (pagina) => {
    fonte.atual = vazio();
    const html = renderToStaticMarkup(await paginas[pagina]());
    expect(html).not.toContain('motivo-indisponivel');
    expect(html).toContain(pagina === 'pessoas' ? 'Ainda não há perfis publicados' : 'Ainda não há Moves publicados');
  });
});
