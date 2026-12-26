// Página de lançamento do Anuário das Campanhas de Fidelidade 2026: apresenta o relatório e leva ao formulário de download.
// O PDF e o cadastro são os de /pro/estudos (flag lnPro): o estudo com o slug abaixo precisa estar publicado no Studio. Sem ele, 404.
import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { EstadoErro } from '@ln/ui';
import { PaginaLd } from '../_components/PaginaLd';
import { Baixar } from '../pro/estudos/_components/Baixar';
import { estudosLigados, leitorDoEstudo, lerEstudo, tamanhoLegivel } from '../pro/estudos/_lib/dados';
import '../pro/estudos/estudos.css';
import { Movimento } from './Movimento';
import './anuario.css';

export const dynamic = 'force-dynamic';

const SLUG_ANUARIO = 'anuario-campanhas-fidelidade-2026';
const TITULO = 'Anuário das Campanhas de Fidelidade 2026';
const DESCRICAO = 'Cinco anos de campanhas de pontos e milhas no Brasil em 63 páginas: 8.274 campanhas medidas, os bônus por programa, a disputa entre as companhias aéreas e oito direções para 2027. Download gratuito.';

export const metadata: Metadata = {
  title: `${TITULO}: baixe grátis`,
  description: DESCRICAO,
  alternates: { canonical: '/anuario-2026' },
  openGraph: { title: TITULO, description: DESCRICAO, type: 'article', images: [{ url: '/anuario-2026/og.png', width: 1200, height: 630, alt: TITULO }] },
  twitter: { card: 'summary_large_image', title: TITULO, description: DESCRICAO, images: ['/anuario-2026/og.png'] },
};

const PROVAS = [
  { conta: 8274, t: 'campanhas medidas, uma a uma' },
  { conta: 5, depois: ' anos', t: 'de janeiro de 2022 a dezembro de 2026' },
  { conta: 63, t: 'páginas de dados, gráficos e leitura' },
  { conta: 81, t: 'programas, bancos e parceiros na base' },
];

/** Campanhas por ano (2026 até 16 de dezembro). */
const ANOS = [
  { ano: '2022', n: 1408 },
  { ano: '2023', n: 1803 },
  { ano: '2024', n: 1914, nota: 'pico' },
  { ano: '2025', n: 1646 },
  { ano: '2026', n: 1503, nota: 'até 16/12' },
];
const TETO_ANOS = 1914;

const NUMEROS = [
  { conta: 356, t: 'transferências bonificadas em 2026, o maior número da série. Em 2023 foram 224.' },
  { conta: 42, depois: '%', t: 'das transferências de 2026 anunciaram 100% de bônus ou mais. Em 2023, só 10%.' },
  { conta: 3, depois: ' horas', t: 'é o tempo mediano entre a campanha de uma companhia aérea e a resposta da concorrente.' },
  { conta: 55, antes: '−', depois: '%', t: 'é a queda das campanhas de acúmulo em parceiros desde 2023: de 939 para 425.' },
];

/** Bônus médio de transferência por destino, 2022 e 2026 (em %). A escala das barras vai até 120. */
const COMPANHIAS = [
  { nome: 'Azul Fidelidade', de: 92.5, para: 112, leitura: 'Subiu e abriu distância: houve transferência aberta em 258 dos 350 dias medidos.' },
  { nome: 'Smiles', de: 86.8, para: 79, leitura: 'Ficou no mesmo lugar: a mediana está em 80% desde 2023.' },
  { nome: 'LATAM Pass', de: 64.9, para: 27.7, rotulo: '28%', leitura: 'Caiu para menos da metade e mantém o bônus baixo e constante.' },
];
const ESCALA = 120;
const pctBR = (v: number) => `${String(v).replace('.', ',')}%`;

const PAGINAS = [
  { src: 'capa', alt: 'Capa do Anuário das Campanhas de Fidelidade 2026', legenda: 'Capa' },
  { src: 'numeros', alt: 'Página do anuário com os doze números do ano', legenda: 'Os números do ano' },
  { src: 'transferencia', alt: 'Página do anuário com o bônus médio de transferência por programa de destino, de 2022 a 2026', legenda: 'Transferência bonificada' },
  { src: 'disputa', alt: 'Página do anuário com a matriz de respostas entre Smiles, Azul Fidelidade e LATAM Pass', legenda: 'Quem responde a quem' },
  { src: 'ficha', alt: 'Página do anuário com a ficha da Azul Fidelidade: campanhas por ano, bônus recebido e origens dos pontos', legenda: 'A ficha de cada programa' },
  { src: 'cenarios', alt: 'Página do anuário com três cenários para as campanhas em 2027', legenda: 'Três cenários para 2027' },
];

const PERGUNTAS = [
  'Qual é o bônus normal de cada rota, e quando uma oferta está acima ou abaixo dele?',
  'Em que mês, em que dia da semana e por quantos dias as campanhas costumam rodar?',
  'Quem lança primeiro e quem responde entre Smiles, Azul Fidelidade e LATAM Pass?',
  'Quais bancos ganharam espaço e quais perderam nas transferências bonificadas?',
  'A Black Friday entrega bônus maior ou só mais campanhas?',
  'O que o projeto de lei das milhas e os números da ABEMF mudam em 2027?',
];

const CAPITULOS = [
  { n: '01', t: 'O setor em 2026', d: 'Faturamento, pontos emitidos e resgatados, expiração, o projeto de lei 3083/2026 e o cenário global.' },
  { n: '02', t: 'O mercado de campanhas', d: 'Volume por ano, tipos, sazonalidade, dia da semana e quem mais promove.' },
  { n: '03', t: 'Transferência bonificada', d: 'Bônus por destino, faixas, origens, 22 rotas, duração, calendário e a conta do custo da milha.' },
  { n: '04', t: 'Compra de pontos e milhas', d: 'Descontos, bônus e quantos dias do ano cada programa passou em promoção.' },
  { n: '05', t: 'Clubes, acúmulo e internacionais', d: 'A alta das campanhas de assinatura, a queda do varejo parceiro e os programas de fora.' },
  { n: '06', t: 'Resgates em promoção e cartões', d: 'Quem barateia o resgate, quem aposta no cartão e nas categorias.' },
  { n: '07', t: 'A disputa entre concorrentes', d: 'As 883 respostas identificadas, a matriz de quem responde a quem e a velocidade.' },
  { n: '08', t: 'O calendário do ano', d: 'A Black Friday medida e um guia mês a mês para planejar 2027.' },
  { n: '09', t: 'Os programas, um a um', d: 'Fichas de Livelo, Smiles, Azul Fidelidade, Esfera, LATAM Pass e ALL Accor, e a tabela dos bancos.' },
  { n: '10', t: 'Para onde vamos', d: 'Oito direções, três cenários para 2027, doze indicadores para acompanhar e o recado para cada público.' },
];

const PUBLICOS = [
  { t: 'Quem opera um programa', d: 'Compare a sua régua com a do mercado, rota por rota, e veja em quanto tempo o concorrente responde.' },
  { t: 'Bancos e emissores de cartão', d: 'Saiba quanto os outros bancos oferecem a cada companhia e onde ainda há espaço para se diferenciar.' },
  { t: 'Marcas, varejo e agências', d: 'Entenda por que a campanha avulsa perdeu espaço e o que os programas estão pedindo dos parceiros.' },
  { t: 'Quem acumula pontos e milhas', d: 'Descubra o que é uma oferta comum e o que é raro de verdade, antes de transferir ou comprar.' },
];

const DUVIDAS = [
  { p: 'O anuário é gratuito?', r: 'Sim. O download é gratuito e não exige conta nem cartão.' },
  { p: 'Como eu recebo o arquivo?', r: 'Na hora. Preencha nome e e-mail e o PDF é baixado no seu aparelho em seguida.' },
  { p: 'De onde vêm os números?', r: 'Da base de campanhas do Loyalty News, montada a partir do arquivo público de três veículos especializados e revisada campanha a campanha. Os indicadores do setor são da ABEMF e a parte regulatória vem da Câmara e do Senado. O método e os limites estão descritos no próprio documento.' },
  { p: 'Posso usar os dados em apresentações e reportagens?', r: 'Pode. Gráficos, tabelas e números podem ser reproduzidos com a citação da fonte: Loyalty News, Anuário das Campanhas de Fidelidade 2026.' },
  { p: 'O que vocês fazem com o meu e-mail?', r: 'Registramos quem baixou o material. Os seus dados não são vendidos nem repassados. Os detalhes estão na política de privacidade do portal.' },
];

function Numero({ conta, antes, depois }: { conta: number; antes?: string; depois?: string }) {
  return (
    <strong data-conta={conta} data-antes={antes} data-depois={depois}>
      {antes}{conta.toLocaleString('pt-BR')}{depois}
    </strong>
  );
}

export default async function AnuarioPage() {
  if (!estudosLigados()) notFound();
  const e = await lerEstudo(SLUG_ANUARIO);
  if (e === undefined) notFound();
  if (e === null) {
    return (
      <div data-estilo="ln" className="lnk-tela pes">
        <EstadoErro href="/anuario-2026">Não foi possível carregar a página agora. Tente de novo em instantes.</EstadoErro>
      </div>
    );
  }
  const leitor = await leitorDoEstudo();
  return (
    <div data-estilo="ln" className="lnk-tela anu">
      <PaginaLd nome={TITULO} descricao={DESCRICAO} path="/anuario-2026" />
      <Movimento />

      <section className="anu-abre" aria-labelledby="anu-titulo">
        <div className="anu-abre__texto">
          <h1 id="anu-titulo">
            Cinco anos de campanhas de pontos e milhas,{' '}
            <span className="anu-risco">
              medidos
              <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8.5C38 3 71 3.5 104 6.5s62 3 94-2.5" pathLength={1} /></svg>
            </span>{' '}
            em um só relatório
          </h1>
          <p className="anu-lead">
            O <strong>{TITULO}</strong> mostra o que os programas ofereceram, quando, por quanto tempo, quem respondeu a quem e para onde o setor caminha em 2027. Campanha a campanha, com número e fonte. Primeira edição, dezembro de 2026.
          </p>
          <a className="lnk-btn lnk-btn--acao anu-cta--topo" href="#baixar">Quero o anuário</a>
          <div className="anu-abre__prova">
            <div className="anu-leque" data-inclina>
              <Image src="/anuario-2026/transferencia.webp" alt="" width={827} height={1170} sizes="180px" />
              <Image src="/anuario-2026/numeros.webp" alt="" width={827} height={1170} sizes="180px" />
              <Image src="/anuario-2026/capa.webp" alt={`Capa do ${TITULO}`} width={827} height={1170} sizes="200px" priority />
            </div>
            <ul className="anu-provas">
              {PROVAS.map((p) => (
                <li key={p.t}><Numero conta={p.conta} depois={p.depois} /><span>{p.t}</span></li>
              ))}
            </ul>
          </div>
        </div>
        <div className="anu-abre__form" id="baixar">
          <Baixar
            slug={e.slug}
            titulo={TITULO}
            consentimento={null}
            inicial={leitor ? { nome: leitor.nome, email: leitor.email, empresa: leitor.empresa, cargo: leitor.cargo } : null}
            chamada="Receba o anuário completo"
            ajuda={`Grátis. Preencha e o PDF de 63 páginas é baixado na hora${e.tamanho ? ` (${tamanhoLegivel(e.tamanho)})` : ''}. Não precisa de conta.`}
            botao="Quero o anuário"
            id="anu-form"
          />
          <p className="anu-form__nota">Seus dados não são vendidos nem repassados. Veja a <a href="/privacidade">política de privacidade</a>.</p>
        </div>
      </section>

      <section className="anu-bloco anu-mercado" aria-labelledby="anu-numeros">
        <div className="anu-mercado__texto" data-mv>
          <h2 id="anu-numeros">O mercado fez menos campanhas e campanhas maiores</h2>
          <p className="anu-sub">O total de campanhas cai desde 2024, enquanto a transferência bonificada bateu recorde e o percentual anunciado subiu.</p>
        </div>
        <figure className="anu-anos" data-mv>
          <figcaption>Campanhas de pontos e milhas por ano</figcaption>
          <ol>
            {ANOS.map((a, i) => (
              <li key={a.ano} className={a.nota === 'pico' ? 'is-pico' : undefined} style={{ ['--h' as string]: `${((a.n / TETO_ANOS) * 100).toFixed(1)}%`, ['--i' as string]: i }}>
                <b>{a.n.toLocaleString('pt-BR')}</b>
                <i aria-hidden="true" />
                <span>{a.ano}{a.nota && a.nota !== 'pico' ? <small> {a.nota}</small> : null}</span>
              </li>
            ))}
          </ol>
        </figure>
        <ul className="anu-numeros" data-mv>
          {NUMEROS.map((x, i) => (
            <li key={x.t} style={{ ['--i' as string]: i }}><Numero conta={x.conta} antes={x.antes} depois={x.depois} /><span>{x.t}</span></li>
          ))}
        </ul>
      </section>

      <section className="anu-bloco anu-tres" aria-labelledby="anu-tres">
        <div data-mv>
          <h2 id="anu-tres">Três companhias aéreas, três estratégias</h2>
          <p className="anu-sub">Em 2022, Smiles, Azul Fidelidade e LATAM Pass ofereciam bônus de transferência parecidos. Em 2026, cada uma está em um lugar. O anuário mostra o caminho de cada uma, ano a ano e banco por banco.</p>
          <a className="lnk-btn lnk-btn--acao anu-cta" href="#baixar">Quero o anuário</a>
        </div>
        <figure className="anu-trilhas" data-mv>
          <figcaption>Bônus médio de transferência, de 2022 a 2026</figcaption>
          <ul>
            {COMPANHIAS.map((c, i) => (
              <li key={c.nome} style={{ ['--de' as string]: `${((c.de / ESCALA) * 100).toFixed(1)}%`, ['--para' as string]: `${((c.para / ESCALA) * 100).toFixed(1)}%`, ['--i' as string]: i }}>
                <div className="anu-trilhas__topo"><h3>{c.nome}</h3><b>{c.rotulo ?? pctBR(c.para)}</b></div>
                <div className="anu-trilhas__trilho" role="img" aria-label={`${c.nome}: ${pctBR(c.de)} em 2022, ${pctBR(c.para)} em 2026`}>
                  <i className="anu-trilhas__barra" />
                  <i className="anu-trilhas__antes" />
                </div>
                <p><span>2022: {pctBR(c.de)}.</span> {c.leitura}</p>
              </li>
            ))}
          </ul>
        </figure>
      </section>

      <section className="anu-bloco" aria-labelledby="anu-perguntas">
        <div data-mv>
          <h2 id="anu-perguntas">Perguntas que o anuário responde com número</h2>
          <ul className="anu-lista">
            {PERGUNTAS.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
        <div className="anu-folhas" data-mv>
          <p className="anu-folhas__titulo" id="anu-folhas">Folheie algumas páginas</p>
          <ul tabIndex={0} aria-labelledby="anu-folhas">
            {PAGINAS.map((a, i) => (
              <li key={a.src} style={{ ['--i' as string]: i }}>
                <figure>
                  <Image src={`/anuario-2026/${a.src}.webp`} alt={a.alt} width={827} height={1170} sizes="(max-width: 899px) 62vw, 264px" />
                  <figcaption>{a.legenda}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="anu-bloco" aria-labelledby="anu-capitulos">
        <h2 id="anu-capitulos" data-mv>Dez capítulos, do retrato do setor ao que esperar de 2027</h2>
        <ol className="anu-capitulos" data-mv>
          {CAPITULOS.map((c, i) => (
            <li key={c.n} style={{ ['--i' as string]: i }}><span className="anu-capitulos__n">{c.n}</span><div><h3>{c.t}</h3><p>{c.d}</p></div></li>
          ))}
        </ol>
      </section>

      <section className="anu-bloco" aria-labelledby="anu-publicos">
        <h2 id="anu-publicos" data-mv>Os mesmos dados, uma leitura para cada lugar da mesa</h2>
        <ul className="anu-publicos" data-mv>
          {PUBLICOS.map((p, i) => (
            <li key={p.t} style={{ ['--i' as string]: i }}><h3>{p.t}</h3><p>{p.d}</p></li>
          ))}
        </ul>
      </section>

      <section className="anu-bloco anu-duas" aria-labelledby="anu-duvidas">
        <div data-mv>
          <h2 id="anu-duvidas">Antes de baixar</h2>
          <div className="anu-duvidas">
            {DUVIDAS.map((d, i) => (
              <details key={d.p} open={i === 0}>
                <summary>{d.p}</summary>
                <p>{d.r}</p>
              </details>
            ))}
          </div>
        </div>
        <aside className="anu-fecho" aria-labelledby="anu-fecho" data-mv>
          <h2 id="anu-fecho">Comece 2027 sabendo o que é normal e o que é raro</h2>
          <p>São 63 páginas para ler em uma tarde e consultar o ano inteiro.</p>
          <a className="lnk-btn lnk-btn--acao" href="#baixar">Baixar o anuário grátis</a>
        </aside>
      </section>

      <div className="anu-barra">
        <p><strong>{TITULO}</strong><span>63 páginas, download gratuito</span></p>
        <a className="lnk-btn lnk-btn--acao" href="#baixar">Quero o anuário</a>
      </div>
    </div>
  );
}
