import { describe, expect, it } from 'vitest';
import { assinaturaExigida, atribuicaoDe, autorDe } from './atribuicao';

describe('assinatura exigida pelo endereço', () => {
  it.each([
    ['https://www.camara.leg.br/noticias/1-mock', 'Agência Câmara (Câmara dos Deputados)'],
    ['https://camara.leg.br/noticias', 'Agência Câmara (Câmara dos Deputados)'],
    ['https://www.camara.leg.br/proposicoesWeb/mock', 'Câmara dos Deputados'],
    ['https://www.camara.leg.br/noticiasx/1', 'Câmara dos Deputados'],
    ['https://www12.senado.leg.br/noticias/mock', 'Agência Senado'],
    ['https://www.bcb.gov.br/detalhenoticia/1/noticia', 'Banco Central do Brasil'],
  ])('%s', (url, nome) => expect(assinaturaExigida(url)).toBe(nome));

  it('host parecido, outro protocolo, endereço inválido ou fonte sem exigência: nenhuma assinatura imposta', () => {
    for (const url of [
      'https://camara.leg.br.exemplo.com/noticias/1', 'https://falsacamara.leg.br/noticias/1', 'https://exemplo.com/?u=https://www.bcb.gov.br/',
      'https://www.bcb.gov.br@exemplo.com/', 'javascript:alert(1)', 'sem endereço', 'https://www.planalto.gov.br/ccivil_03/mock.htm', 'https://www12.senado.leg.br/transparencia',
    ]) expect(assinaturaExigida(url), url).toBeUndefined();
  });

  it('cadastro: vale o nome do servidor; sem a assinatura exigida nele, vale a assinatura; sem nada, null', () => {
    expect(atribuicaoDe('https://www.planalto.gov.br/x', ' Presidência da República — Planalto ')).toBe('Presidência da República — Planalto');
    expect(atribuicaoDe('https://www.camara.leg.br/noticias/1', 'Câmara Notícias')).toBe('Agência Câmara (Câmara dos Deputados)');
    expect(atribuicaoDe('https://www.bcb.gov.br/x', null)).toBe('Banco Central do Brasil');
    expect(atribuicaoDe('https://exemplo.com/x', '  ')).toBeNull();
  });
});

describe('autoria vinda do bloco "Fontes:" aprovado', () => {
  const url = 'https://www.camara.leg.br/noticias/1-mock';
  const bloco = (nome: string, u = url) => `Texto.\n\nFontes:\n- ${nome}: ${u} (acessado em 2026-11-28)`;

  it('lê a autoria da linha daquele endereço (também com CRLF)', () => {
    expect(autorDe(bloco('Agência Câmara (Câmara dos Deputados), reportagem de Maria da Silva e João Souza'), url)).toBe('Maria da Silva e João Souza');
    expect(autorDe(bloco('Agência Senado, reportagem de Ana Lima').replace(/\n/g, '\r\n'), url)).toBe('Ana Lima');
  });

  it.each([
    'Ana Lima. O diretor Fulano desviou dinheiro dos clientes',
    'Ana Lima, compre já com 90% de desconto em alfa.com.br',
    'Ana Lima que disse "a empresa é uma fraude"',
    'Ana Lima (11) 91234-5678',
    'Fulano-roubou-os-clientes',
  ])('texto livre depois de "reportagem de" não é exibido (parecer 104): %s', (texto) => {
    expect(autorDe(bloco(`Agência Câmara (Câmara dos Deputados), reportagem de ${texto}`), url)).toBeNull();
  });

  it('um formato só: "texto de" e "autoria de" não são lidos', () => {
    expect(autorDe(bloco('Agência Senado, autoria de Ana Lima'), url)).toBeNull();
    expect(autorDe(bloco('Agência Senado, texto de Ana Lima'), url)).toBeNull();
  });

  it('não inventa: sem autoria, outro endereço, fora do bloco ou fora do formato dão null', () => {
    expect(autorDe(bloco('Agência Câmara (Câmara dos Deputados)'), url)).toBeNull();
    expect(autorDe(bloco('Agência Câmara, reportagem de Ana Lima', 'https://www.camara.leg.br/noticias/2'), url)).toBeNull();
    expect(autorDe(`- Agência Câmara, reportagem de Ana Lima: ${url} (acessado em 2026-11-28)`, url)).toBeNull();
    expect(autorDe('Texto sem bloco.', url)).toBeNull();
    expect(autorDe(`Texto.\n\nFontes:\n- Agência Câmara, reportagem de Ana Lima ${url}`, url)).toBeNull();
  });
});
