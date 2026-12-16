import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import {
  ArticleCard, BlocoNewsletter, Botao, BotaoLink, Caixa, CampoTexto, CartaoBento, CartaoPrograma, ChipLink, EstadoErro, EstadoVazio, FormularioEtapas,
  Icone, Indicador, ItemCalendario, LinhaDeIndicadores, Medidor, Painel, Paginacao, Radio, Selecao, Selo, SeloExemplo, SeloLogo, SegmentadoLinks,
  Skeleton, StatusCampanha, TabelaComparativa, TituloTela, AvisoAfiliado,
} from '@ln/ui';
import { findModule } from '@/lib/studio/modules';
import { requireModule } from '../../_lib/guard';
import { DemoChips, DemoFeedback, DemoSegmentado } from './Demos';
import { CascaDemo } from './CascaDemo';

export const metadata: Metadata = { title: 'Catálogo de componentes' };
export const dynamic = 'force-dynamic';

// Dados de EXEMPLO só para mostrar os componentes. Nada aqui é publicado nem representa um programa real.
const EX = { atualizado: '2026-12-16T12:00:00Z' };

function Bloco({ titulo, uso, children }: { titulo: string; uso: string; children: React.ReactNode }) {
  return (
    <Painel titulo={titulo} subtitulo={<code style={{ fontSize: '0.8125rem' }}>{uso}</code>} nivel={2}>
      <div className="lnk-pilha">{children}</div>
    </Painel>
  );
}

export default async function CatalogoPage({ searchParams }: { searchParams: Promise<{ tema?: string }> }) {
  await requireModule(findModule('catalogo')!);
  const escuro = (await searchParams).tema === 'escuro';
  const p = escuro ? 'e' : 'c';
  return (
    <div data-estilo="ln" data-theme={escuro ? 'dark' : 'light'} style={{ padding: 20, borderRadius: 26, margin: '-8px -8px 0' }}>
      <div className="lnk-pilha" style={{ gap: 20 }}>
        <TituloTela
          titulo="Catálogo de componentes"
          subtitulo="Estilo LN: formato do estilo Mongarde (Matheus Mongarde, ZapFlow OS, MIT) com as cores da LoyaltyNews. Todos os dados desta página são exemplos."
          acao={<SegmentadoLinks rotulo="Tema" ativa={escuro ? 'escuro' : 'claro'} abas={[{ id: 'claro', rotulo: 'Claro', icone: 'sun' }, { id: 'escuro', rotulo: 'Escuro', icone: 'moon' }]} hrefs={{ claro: '/studio/catalogo', escuro: '/studio/catalogo?tema=escuro' }} />}
        />

        <Bloco titulo="Botões" uso={'<Botao variante="acao|quieto|perigo" icone soIcone carregando disabled>'}>
          <div className="lnk-linha">
            <Botao variante="acao" icone="columns-3">Comparar</Botao>
            <Botao icone="download">Exportar</Botao>
            <Botao variante="perigo" icone="trash-2">Excluir</Botao>
            <Botao soIcone icone="settings">Configurações</Botao>
            <Botao variante="acao" carregando>Salvando</Botao>
            <Botao disabled>Desabilitado</Botao>
            <BotaoLink href="#" icone="external-link">Link com cara de botão</BotaoLink>
          </div>
        </Bloco>

        <Bloco titulo="Chips e abas segmentadas" uso={'<GrupoDeChips legenda opcoes ativos aoAlternar aoLimpar> · <Segmentado abas ativa aoMudar>'}>
          <DemoChips />
          <div className="lnk-linha"><ChipLink href="#" ativo>Tem clube</ChipLink><ChipLink href="#">Sem clube</ChipLink></div>
          <DemoSegmentado prefixo={`seg-${p}`} />
        </Bloco>

        <Bloco titulo="Selos" uso={'<Selo tipo="patrocinado|afiliado|estimativa|atualizado" data> · <StatusCampanha status>'}>
          <div className="lnk-linha">
            <Selo tipo="patrocinado" />
            <Selo tipo="afiliado" />
            <Selo tipo="estimativa" />
            <Selo tipo="atualizado" data={EX.atualizado} />
            <SeloExemplo />
          </div>
          <div className="lnk-linha">
            <StatusCampanha status="ativa" />
            <StatusCampanha status="prevista" />
            <StatusCampanha status="encerrada" />
          </div>
          <p className="lnk-linha" style={{ margin: 0 }}><a href="#">Abrir oferta</a><AvisoAfiliado /></p>
        </Bloco>

        <Bloco titulo="Selo de logo" uso={'<SeloLogo nome src tamanho="padrao|grande">'}>
          <div className="lnk-linha" style={{ gap: 16 }}>
            <SeloLogo nome="Programa Exemplo" src="/icon.svg" /><span>Com arquivo aprovado (40 px)</span>
            <SeloLogo nome="Programa Exemplo" src="/icon.svg" tamanho="grande" /><span>64 px</span>
            <SeloLogo nome="Clube Exemplo" /><span>Monograma (sem arquivo oficial)</span>
            <SeloLogo nome="Clube Exemplo" tamanho="grande" />
          </div>
        </Bloco>

        <Bloco titulo="Indicadores e cartões bento" uso={'<LinhaDeIndicadores><Indicador rotulo valor contexto icone variacao href carregando>'}>
          <LinhaDeIndicadores rotulo="Indicadores de exemplo">
            <Indicador rotulo="Programas monitorados" valor="30" contexto="em 6 tipos" icone="award" />
            <Indicador rotulo="Mudanças no mês" valor="12" contexto="programas mudaram" icone="history" variacao={{ sentido: 'sobe', texto: '4 a mais que em novembro' }} />
            <Indicador rotulo="Campanhas ativas" valor="7" contexto="agora" icone="calendar-clock" href="#" />
            <Indicador rotulo="Sem dado" valor={null} icone="gauge" />
            <Indicador rotulo="Carregando" carregando icone="loader-circle" />
          </LinhaDeIndicadores>
          <div className="lnk-bento">
            <CartaoBento><strong>Cartão bento</strong><span className="lnk-campo__ajuda">Resumo com seta para abrir outra tela.</span></CartaoBento>
            <CartaoBento><Medidor valor={0.62} rotulo="Dias desde a última campanha (exemplo)" inicio="0 dias" fim="intervalo típico: 45 dias" /><Selo tipo="estimativa" /></CartaoBento>
          </div>
        </Bloco>

        <Bloco titulo="Card de programa e tabela comparativa" uso={'<CartaoPrograma> · <TabelaComparativa colunas secoes legenda soDiferencas>'}>
          <div className="lnk-bento">
            <CartaoPrograma slug="exemplo-a" nome="Programa Exemplo A" tipo="Coalizão" fatos={['Clube: sim', 'Transfere para 4 aéreas']} campanhasAtivas={2} href="#" />
            <CartaoPrograma slug="exemplo-b" nome="Programa Exemplo B" tipo="Aérea" fatos={['Clube: não']} href="#" comparando />
            <CartaoPrograma slug="exemplo-c" nome="Programa Exemplo C" tipo="Banco" fatos={['Pontos não expiram']} href="#" compararDesabilitado />
          </div>
          <TabelaComparativa
            legenda="Comparação de exemplo"
            colunas={[{ id: 'a', nome: 'Exemplo A', removerHref: '#' }, { id: 'b', nome: 'Exemplo B', removerHref: '#' }, { id: 'c', nome: 'Exemplo C', removerHref: '#' }]}
            secoes={[
              { titulo: 'Visão geral', linhas: [{ rotulo: 'Tipo', valores: ['Coalizão', 'Aérea', 'Banco'] }, { rotulo: 'Empresa', valores: ['Exemplo S.A.', null, 'Banco Exemplo'] }] },
              { titulo: 'Clube', linhas: [{ rotulo: 'Tem clube', valores: ['Sim', 'Não', 'Sim'] }] },
            ]}
          />
        </Bloco>

        <Bloco titulo="Item de calendário" uso={'<ItemCalendario data titulo href meta logo>'}>
          <ItemCalendario data="2027-01-10" titulo="Exemplo: transferência bonificada com até 80%" href="#" logo={<SeloLogo nome="Exemplo" />} meta={<><StatusCampanha status="ativa" /><span>termina em 2 dias</span><Selo tipo="patrocinado" /></>} />
          <ItemCalendario data="2027-02-03" titulo="Exemplo: compra de pontos com desconto" href="#" meta={<><StatusCampanha status="prevista" /><span>começa em 3 semanas</span></>} />
          <ItemCalendario data="2026-11-20" titulo="Exemplo: clube com bônus" href="#" meta={<StatusCampanha status="encerrada" />} />
        </Bloco>

        <Bloco titulo="Card de notícia (3 variações)" uso={'<ArticleCard size="lg|md|compact">'}>
          <div className="lnk-pilha">
            <ArticleCard size="lg" title="Exemplo de destaque com resumo" href="#" excerpt="Resumo curto de exemplo para mostrar a variação de destaque." publishedAt={EX.atualizado} readingMinutes={3} />
            <div className="lnk-bento">
              <ArticleCard size="md" title="Exemplo de card padrão" href="#" excerpt="Resumo de exemplo." publishedAt={EX.atualizado} readingMinutes={2} />
              <ArticleCard size="compact" title="Exemplo de card compacto" href="#" publishedAt={EX.atualizado} />
            </div>
          </div>
        </Bloco>

        <Bloco titulo="Painel, estados vazio, carregando e erro" uso={'<Painel titulo subtitulo icone acoes> · <EstadoVazio> · <Skeleton> · <EstadoErro href>'}>
          <Painel titulo="Painel de exemplo" subtitulo="Cabeçalho com ícone, título, subtítulo e ações" icone="award" acoes={<Botao icone="plus">Novo</Botao>} nivel={3}>
            <EstadoVazio titulo="Nenhum programa ainda" acao={<Botao variante="acao" icone="plus">Cadastrar programa</Botao>}>Cadastre o primeiro programa para ele aparecer aqui.</EstadoVazio>
          </Painel>
          <Skeleton linhas={3} />
          <EstadoErro href="/studio/catalogo">Não foi possível carregar os programas agora.</EstadoErro>
        </Bloco>

        <Bloco titulo="Campos e formulário em etapas" uso={'<FormularioEtapas etapa total titulo beneficio acoes> · <CampoTexto> <Selecao> <Caixa> <Radio>'}>
          <FormularioEtapas etapa={2} total={4} titulo="Como você acompanha fidelidade?" beneficio="Assim mostramos primeiro o que importa para você." acoes={<><Botao icone="chevron-left">Voltar</Botao><Botao variante="acao">Continuar</Botao></>}>
            <div className="lnk-pilha" style={{ maxWidth: 460 }}>
              <Radio name={`perfil-${p}`} value="consumidor" rotulo="Como consumidor" ajuda="Acompanho pontos, milhas e campanhas." />
              <Radio name={`perfil-${p}`} value="profissional" rotulo="Como profissional" ajuda="Trabalho com fidelidade, CRM ou pagamentos." />
              <CampoTexto id={`email-${p}`} rotulo="E-mail" type="email" ajuda="Usamos só para entrar e para o que você escolher." />
              <CampoTexto id={`email-erro-${p}`} rotulo="E-mail (com erro)" type="email" defaultValue="maria@" erro="Digite um e-mail completo, como nome@empresa.com.br." />
              <Selecao id={`area-${p}`} rotulo="Área" opcoes={[{ valor: '', rotulo: 'Escolha' }, { valor: 'crm', rotulo: 'CRM e CX' }]} />
              <CampoTexto id={`obs-${p}`} rotulo="Observações" multilinha />
              <Caixa name={`news-${p}`} rotulo="Quero receber a The Loyal" ajuda="Nunca vem marcada: você escolhe." />
            </div>
          </FormularioEtapas>
        </Bloco>

        <Bloco titulo="Bloco de newsletter" uso={'<BlocoNewsletter titulo descricao frequencia formulario exemploHref>'}>
          <BlocoNewsletter
            titulo="The Loyal"
            descricao="Campanhas ativas, a agenda da semana e as notícias que mexem com seus pontos."
            frequencia="De segunda a sexta"
            exemploHref="#"
            formulario={<form className="lnk-news__form" action="#"><label className="lnk-sr" htmlFor={`nl-${p}`}>Seu e-mail</label><input id={`nl-${p}`} className="lnk-entrada" type="email" placeholder="seu@email.com" /><Botao variante="acao" type="submit">Assinar</Botao></form>}
          />
        </Bloco>

        <Bloco titulo="Avisos flutuantes, janelas e gavetas" uso={'<AvisosFlutuantes> + useAviso() · <Janela aberta aoFechar titulo rodape> · <Gaveta deBaixo>'}>
          <DemoFeedback />
        </Bloco>

        <Bloco titulo="Paginação" uso={'<Paginacao atual total hrefDe>'}>
          <Paginacao atual={3} total={9} hrefDe={{ 1: '#', 2: '#', 3: '#', 4: '#', 5: '#', 6: '#', 7: '#', 8: '#', 9: '#' }} />
        </Bloco>

        <Bloco titulo="Casca logada (Conta LN e LN Pro)" uso={'<CascaLogada marca itens titulo data acao>'}>
          <p className="lnk-campo__ajuda" style={{ margin: 0 }}>Menu aberto, recolhido (botão no pé do menu) e gaveta abaixo de 1024 px. Prévia em moldura de 900 px.</p>
          <CascaDemo />
        </Bloco>

        <Bloco titulo="Ícones" uso={'<Icone nome tamanho rotulo>'}>
          <div className="lnk-linha" style={{ gap: 14 }}>
            {(['award', 'calendar-clock', 'calendar-days', 'mail', 'user-round', 'bell-ring', 'columns-3', 'link-2', 'history', 'trending-up', 'megaphone', 'badge-check', 'layout-dashboard'] as const).map((n) => (
              <span key={n} className="lnk-linha" style={{ gap: 6 }}><span className="lnk-circulo"><Icone nome={n} /></span><code style={{ fontSize: '0.75rem' }}>{n}</code></span>
            ))}
          </div>
        </Bloco>
      </div>
    </div>
  );
}
