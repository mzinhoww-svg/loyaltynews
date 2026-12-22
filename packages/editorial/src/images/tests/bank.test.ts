import { describe, expect, it } from 'vitest';
import { checkImage } from '../../rules/rules';
import { DP126_BASIS } from '../../rules/rules';
import { bankable, bankEntryFromDecision, bankEntryFromPortal, bankImageDecision, imageTagsFor, looksLikeNonPhoto, normalizeImageUrl, parseImageVerdict, pickBankImage, rankBankImages, type BankImage } from '../index';

const idOf = (u: string) => `id:${u}`;
const img = (id: string, tags: string[], extra: Partial<BankImage> = {}): BankImage => ({
  id, url: `https://cdn.example/${id}.jpg`, credit: 'Reprodução/Fonte', creditLink: 'https://fonte.example/materia', basis: { ...DP126_BASIS },
  alt: null, tags, editoria: null, sourceId: 'fonte-x', useCount: 0, lastUsedAt: null, ...extra,
});

describe('banco de imagens: etiquetas', () => {
  it('tira editoria, marcas e temas da manchete e do resumo', () => {
    const t = imageTagsFor({ editoria: 'pontos', headline: 'Livelo e Smiles abrem transferência bonificada com 100% de bônus', resumo: 'Cartão Itaú participa.', sourceId: 'passageirodeprimeira' });
    expect(t).toEqual(expect.arrayContaining(['editoria:pontos', 'marca:livelo', 'marca:smiles', 'marca:itau', 'tema:milhas', 'tema:cartao', 'fonte:passageirodeprimeira']));
  });

  it('palavra comum não vira marca: azul (cor), gol, esfera pública, visa (verbo)', () => {
    const t = imageTagsFor({ headline: 'Medida visa ampliar a esfera pública; cartão azul e o gol do jogo', editoria: 'regulacao' });
    expect(t.filter((x) => x.startsWith('marca:'))).toEqual([]);
    expect(imageTagsFor({ headline: 'Azul e GOL anunciam codeshare; Visa entra como parceira', editoria: 'travel' }))
      .toEqual(expect.arrayContaining(['marca:azul', 'marca:gol', 'marca:visa']));
  });
});

describe('banco de imagens: o que entra', () => {
  it('só https com crédito e link; logotipo, padrão do site e imagem do próprio portal ficam de fora', () => {
    expect(bankable({ url: 'https://cdn.example/foto.jpg', credit: 'Reprodução/X', creditLink: 'https://x.example' })).toBe(true);
    expect(bankable({ url: 'http://cdn.example/foto.jpg', credit: 'X', creditLink: 'https://x.example' })).toBe(false);
    expect(bankable({ url: 'https://cdn.example/assets/logo-site.png', credit: 'X', creditLink: 'https://x.example' })).toBe(false);
    expect(bankable({ url: 'https://cdn.example/og-default.png', credit: 'X', creditLink: 'https://x.example' })).toBe(false);
    expect(bankable({ url: 'https://cdn.example/foto.jpg', credit: '', creditLink: 'https://x.example' })).toBe(false);
    expect(bankable({ url: 'https://www.loyaltynews.com.br/og/editoria-pontos.png', credit: 'X', creditLink: 'https://x.example' }, ['loyaltynews.com.br'])).toBe(false);
    expect(normalizeImageUrl('https://CDN.example/a.jpg#x')).toBe('https://cdn.example/a.jpg');
  });

  it('da matéria da Fábrica: só foto de fonte com base de direito; ilustração e "sem imagem" não entram', () => {
    const base = { articleId: 'a1', editoria: 'programas', headline: 'Livelo muda regra de expiração', resumo: 'Pontos vencem em 24 meses.' };
    const e = bankEntryFromDecision({ ...base, image: { mode: 'source_image', sourceId: 'livelo-ri', url: 'https://img.livelo.com.br/foto.jpg', credit: 'Divulgação/Livelo', creditLink: 'https://livelo.com.br/n', basis: { ...DP126_BASIS } } }, idOf);
    expect(e).toMatchObject({ id: 'id:https://img.livelo.com.br/foto.jpg', origin: 'materia', firstArticleId: 'a1', editoria: 'programas', sourceId: 'livelo-ri' });
    expect(e!.tags).toEqual(expect.arrayContaining(['editoria:programas', 'marca:livelo', 'tema:milhas', 'fonte:livelo-ri']));
    expect(bankEntryFromDecision({ ...base, image: { mode: 'none', reason: 'x' } }, idOf)).toBeNull();
    expect(bankEntryFromDecision({ ...base, image: { mode: 'source_image', sourceId: 's', url: 'https://x.example/f.jpg', credit: 'X', creditLink: 'https://x.example', basis: null } }, idOf)).toBeNull();
  });

  it('da matéria do portal: base registrada entra; ilustração gerada e base pendente não', () => {
    const a = { id: 'p1', slug: 'smiles-promo', editoria: 'pontos', titulo: 'Smiles lança promoção', resumo: null };
    const ok = bankEntryFromPortal({ ...a, imagem: { url: 'https://cdn.example/smiles.jpg', origem: 'fonte_terceiro', credito: 'Divulgação/Smiles', link: 'https://smiles.com.br', baseDeDireito: 'excecao_validada' } }, idOf);
    expect(ok).toMatchObject({ credit: 'Divulgação/Smiles', basis: { kind: 'validated_exception' } });
    expect(ok!.tags).toContain('marca:smiles');
    expect(bankEntryFromPortal({ ...a, imagem: { url: 'https://cdn.example/i.png', origem: 'ilustracao_gerada', credito: 'Loyalty News', baseDeDireito: 'gerada_ia' } }, idOf)).toBeNull();
    expect(bankEntryFromPortal({ ...a, imagem: { url: 'https://cdn.example/s.jpg', origem: 'fonte_terceiro', credito: 'X', link: 'https://x.example', baseDeDireito: 'pendente' } }, idOf)).toBeNull();
    expect(bankEntryFromPortal({ ...a, imagem: null }, idOf)).toBeNull();
  });
});

describe('banco de imagens: escolha', () => {
  const now = new Date('2026-12-07T12:00:00Z');

  it('nunca usa a foto de outra marca', () => {
    const p = pickBankImage([img('smiles', ['marca:smiles', 'editoria:pontos', 'tema:milhas'])], ['marca:livelo', 'editoria:pontos', 'tema:milhas'], now);
    expect(p).toBeNull();
  });

  it('prefere a foto da mesma marca; sem ela, uma genérica com tema e editoria em comum', () => {
    const pool = [img('generica', ['editoria:pontos', 'tema:milhas']), img('livelo', ['marca:livelo', 'editoria:pontos'])];
    expect(pickBankImage(pool, ['marca:livelo', 'editoria:pontos', 'tema:milhas'], now)?.image.id).toBe('livelo');
    expect(pickBankImage(pool, ['editoria:pontos', 'tema:milhas'], now)?.image.id).toBe('generica');
  });

  it('último recurso: foto genérica da mesma editoria (nunca foto de marca nem de outra editoria)', () => {
    expect(pickBankImage([img('g', ['editoria:pontos'])], ['editoria:mercado'], now)).toBeNull();
    expect(pickBankImage([img('m', ['editoria:mercado', 'marca:livelo'])], ['editoria:mercado'], now)).toBeNull();
    expect(pickBankImage([img('g', ['editoria:mercado', 'tema:hotel'])], ['editoria:mercado'], now)).toMatchObject({ image: { id: 'g' }, strong: false });
  });

  it('casamento forte vence o último recurso, mesmo que a foto forte seja mais usada', () => {
    const forte = img('forte', ['marca:livelo', 'editoria:pontos'], { useCount: 9 });
    const fraca = img('fraca', ['editoria:pontos', 'tema:hotel']);
    expect(pickBankImage([fraca, forte], ['marca:livelo', 'editoria:pontos', 'tema:milhas'], now)).toMatchObject({ image: { id: 'forte' }, strong: true });
    // matéria de marca e foto genérica sem tema em comum: só como último recurso
    expect(pickBankImage([fraca], ['marca:livelo', 'editoria:pontos', 'tema:milhas'], now)).toMatchObject({ image: { id: 'fraca' }, strong: false });
  });

  it('desempate: a menos usada; foto usada nas últimas 24 h só se não houver outra', () => {
    const tags = ['marca:latam', 'tema:aviao'];
    const a = img('a', tags, { useCount: 1, lastUsedAt: '2026-12-07T10:00:00Z' });
    const b = img('b', tags, { useCount: 5, lastUsedAt: '2026-12-01T10:00:00Z' });
    const c = img('c', tags, { useCount: 2, lastUsedAt: '2026-12-02T10:00:00Z' });
    expect(pickBankImage([a, b, c], tags, now)?.image.id).toBe('c');
    expect(pickBankImage([a], tags, now)?.image.id).toBe('a');
  });

  it('a decisão do banco passa no gate de imagem com o crédito e a base da origem', () => {
    const d = bankImageDecision(img('x', ['marca:livelo']));
    expect(d).toMatchObject({ mode: 'source_image', credit: 'Reprodução/Fonte', creditLink: 'https://fonte.example/materia', alt: 'Imagem de arquivo (Reprodução/Fonte)' });
    expect(checkImage(d).verdict).toBe('pass');
  });
});

describe('banco de imagens: caso Fórum PANROTAS x falha da Latam (17/12)', () => {
  const latam = imageTagsFor({ editoria: 'travel', headline: 'Anac recomenda chegar mais cedo ao aeroporto por falha digital da Latam', resumo: 'Com site e aplicativo da Latam instáveis, a Anac pediu que passageiros com embarque próximo cheguem com folga.' });
  const forum = img('forum', imageTagsFor({ editoria: 'travel', headline: 'Conheça o tema e os nomes do Fórum PANROTAS 2027', resumo: 'Evento debate inteligência artificial e tecnologia nas viagens.' }));

  it('arte de evento não ilustra matéria que não é de evento', () => {
    expect(forum.tags).toContain('tema:evento');
    expect(rankBankImages([forum], latam)).toEqual([]);
    expect(pickBankImage([forum], imageTagsFor({ editoria: 'travel', headline: 'Congresso de turismo reúne agentes em São Paulo' }))).not.toBeNull();
  });

  it('tema abstrato (tecnologia) não basta para casar foto genérica com matéria de marca; tema visual (aeroporto) basta', () => {
    const tech = img('tech', ['editoria:travel', 'tema:tecnologia']);
    const aero = img('aero', ['editoria:travel', 'tema:aeroporto']);
    const ranked = rankBankImages([tech, aero], latam);
    expect(ranked[0]!.image.id).toBe('aero');
    expect(ranked[0]!.strong).toBe(true);
    expect(ranked.find((p) => p.image.id === 'tech')?.strong ?? false).toBe(false);
  });

  it('endereço de banner/cartaz não é foto', () => {
    expect(looksLikeNonPhoto('https://admin.example/thumb/?source=media/2026/11/banner-forum-2027.jpg')).toBe(true);
    expect(looksLikeNonPhoto('https://admin.panrotas.com.br/media/thumb/cropper/permalink/fix/1200,675/?source=media-files-original/2026/04/16/x-a321xlr.jpg')).toBe(false);
  });
});

describe('checagem de relevância: leitura do veredito', () => {
  it('lê os três vereditos e ignora resposta ilegível', () => {
    expect(parseImageVerdict('{"veredito":"aceita","motivo":"avião da Latam"}')).toEqual({ fits: true, kind: 'ok', reason: 'avião da Latam' });
    expect(parseImageVerdict('ok ```json\n{"veredito":"não_é_foto","motivo":"banner de evento"}\n```')).toMatchObject({ fits: false, kind: 'not_a_photo' });
    expect(parseImageVerdict('{"veredito":"sem_relacao","motivo":"x"}')).toMatchObject({ fits: false, kind: 'off_topic' });
    expect(parseImageVerdict('{"veredito":"arte_do_assunto","motivo":"x"}')).toMatchObject({ fits: false, kind: 'source_art' });
    expect(parseImageVerdict('não sei')).toBeNull();
    expect(parseImageVerdict('{"veredito":"talvez"}')).toBeNull();
  });
});
