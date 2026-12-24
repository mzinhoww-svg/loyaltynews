// @vitest-environment jsdom
import "./setup";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { expectNoViolations } from "./a11y";
import {
  AvisosFlutuantes, Botao, Caixa, CampoTexto, EstadoErro, EstadoVazio, FormularioEtapas, GrupoDeChips, Indicador, ItemCalendario, Medidor,
  Painel, Paginacao, Segmentado, Selo, SeloLogo, Skeleton, StatusCampanha, iniciais, linkFiltro, useAviso, SELOS,
} from "../components/ln";

describe("componentes do estilo LN (LN-0.11)", () => {
  it("linkFiltro: nofollow só em filtro; página, âncora e lista sem filtro continuam seguidas", () => {
    expect(linkFiltro("/agenda?mes=2027-04")).toEqual({ href: "/agenda?mes=2027-04", rel: "nofollow" });
    expect(linkFiltro("/campanhas/pro?mes=2026-10&page=2#mes")).toHaveProperty("rel", "nofollow");
    for (const h of ["/agenda", "/noticias?page=2", "/campanhas/pro#c-1", "/indicadores/transferencias?"]) expect(linkFiltro(h)).toEqual({ href: h });
  });

  it("Botao: ação, só ícone com nome acessível, carregando desabilita", async () => {
    const { container } = render(
      <div>
        <Botao variante="acao">Comparar</Botao>
        <Botao soIcone icone="x">Fechar</Botao>
        <Botao carregando>Salvar</Botao>
        <Botao variante="perigo" disabled>Excluir</Botao>
      </div>,
    );
    expect(screen.getByRole("button", { name: "Fechar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Salvar/ })).toHaveAttribute("aria-busy", "true");
    await expectNoViolations(container);
  });

  it("GrupoDeChips: aria-pressed e Limpar filtros só com algo ativo", async () => {
    function T() {
      const [a, setA] = useState<string[]>([]);
      return <GrupoDeChips legenda="Tipo" opcoes={[{ valor: "aerea", rotulo: "Aérea" }, { valor: "banco", rotulo: "Banco" }]} ativos={a} aoAlternar={(v) => setA((x) => (x.includes(v) ? x.filter((y) => y !== v) : [...x, v]))} aoLimpar={() => setA([])} />;
    }
    const { container } = render(<T />);
    expect(screen.queryByText("Limpar filtros")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Aérea" }));
    expect(screen.getByRole("button", { name: "Aérea" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByText("Limpar filtros"));
    expect(screen.getByRole("button", { name: "Aérea" })).toHaveAttribute("aria-pressed", "false");
    await expectNoViolations(container);
  });

  it("Segmentado: setas movem a aba ativa e o foco", async () => {
    function T() {
      const [ativa, setAtiva] = useState("ativas");
      return (
        <>
          <Segmentado rotulo="Campanhas" abas={[{ id: "ativas", rotulo: "Ativas agora", contagem: 3 }, { id: "proximas", rotulo: "Próximas" }, { id: "historico", rotulo: "Histórico" }]} ativa={ativa} aoMudar={setAtiva} />
          <div role="tabpanel" id={`aba-painel-${ativa}`} aria-labelledby={`aba-${ativa}`}>{ativa}</div>
        </>
      );
    }
    const { container } = render(<T />);
    const primeira = screen.getByRole("tab", { name: /Ativas agora/ });
    primeira.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Próximas" })).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Próximas" }));
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Histórico" })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Ativas agora/ })).toHaveAttribute("aria-selected", "true");
    await expectNoViolations(container);
  });

  it("Selo: texto único, dica acessível e status sempre com texto", async () => {
    const { container } = render(
      <div>
        <Selo tipo="patrocinado" />
        <Selo tipo="afiliado" />
        <Selo tipo="estimativa" />
        <Selo tipo="atualizado" data="2026-12-16T12:00:00Z" />
        <StatusCampanha status="ativa" />
        <StatusCampanha status="prevista" />
        <StatusCampanha status="encerrada" />
      </div>,
    );
    expect(screen.getByRole("button", { name: new RegExp(`Patrocinado: ${SELOS.patrocinado.dica}`) })).toBeInTheDocument();
    expect(screen.getByText(/Atualizado em 16 dez 2026/)).toBeInTheDocument();
    for (const t of ["Ativa", "Prevista", "Encerrada"]) expect(screen.getByText(t)).toBeInTheDocument();
    await expectNoViolations(container);
  });

  it("SeloLogo: alt 'Logo <nome>' com arquivo; monograma com iniciais sem arquivo", async () => {
    const { container } = render(<div><SeloLogo nome="Livelo" src="/brands/livelo/logo.svg" /><SeloLogo nome="Azul Fidelidade" tamanho="grande" /></div>);
    expect(screen.getByAltText("Logo Livelo")).toHaveAttribute("width", "40");
    expect(screen.getByRole("img", { name: "Logo Azul Fidelidade (provisório)" })).toHaveTextContent("AF");
    expect(iniciais("Smiles")).toBe("SM");
    expect(iniciais("Clube de Pontos do Banco")).toBe("CP");
    await expectNoViolations(container);
  });

  it("Indicador: número, sem dado e carregando", async () => {
    const { container } = render(
      <div>
        <Indicador rotulo="Programas monitorados" valor={30} contexto="em 6 tipos" icone="award" />
        <Indicador rotulo="Mudanças no mês" valor={null} />
        <Indicador rotulo="Campanhas ativas" carregando href="/campanhas" />
      </div>,
    );
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("Ainda sem dados")).toBeInTheDocument();
    expect(screen.getByText("Carregando Campanhas ativas")).toBeInTheDocument();
    await expectNoViolations(container);
  });

  it("Painel, vazio, skeleton, erro, medidor, item de calendário, paginação, etapas e campos sem violação", async () => {
    const { container } = render(
      <main>
        <Painel titulo="Programas" subtitulo="30 no total" icone="award" acoes={<Botao>Exportar</Botao>}>
          <EstadoVazio titulo="Nada por aqui">Nenhum programa com esses filtros. Tire um filtro para ver mais.</EstadoVazio>
          <Skeleton linhas={2} />
          <EstadoErro href="/programas">Não foi possível carregar os programas.</EstadoErro>
          <Medidor valor={0.6} rotulo="Dias desde a última campanha" inicio="0 dias" fim="45 dias" />
          <ItemCalendario data="2027-01-10" titulo="Livelo para Smiles com até 80%" href="/campanhas/x" meta={<StatusCampanha status="ativa" />} />
          <Paginacao atual={2} total={5} hrefDe={(p) => `/programas?p=${p}`} />
          <FormularioEtapas etapa={2} total={4} titulo="Como você acompanha fidelidade?" acoes={<Botao variante="acao" type="submit">Continuar</Botao>}>
            <CampoTexto id="email" rotulo="E-mail" type="email" erro="Digite um e-mail válido." ajuda="Usamos só para entrar." />
            <Caixa name="news" rotulo="Quero receber a The Loyal" />
          </FormularioEtapas>
        </Painel>
      </main>,
    );
    expect(screen.getByRole("textbox", { name: "E-mail" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("checkbox", { name: "Quero receber a The Loyal" })).not.toBeChecked();
    expect(screen.getByRole("meter", { name: "Dias desde a última campanha" })).toHaveAttribute("aria-valuenow", "60");
    expect(screen.getByText("2")).toHaveAttribute("aria-current", "page");
    await expectNoViolations(container);
  });

  it("AvisoFlutuante: anuncia em região viva e oferece Desfazer", async () => {
    let desfeito = false;
    function Gatilho() {
      const aviso = useAviso();
      return <button type="button" onClick={() => aviso("Programa adicionado aos favoritos", () => { desfeito = true; })}>Favoritar</button>;
    }
    render(<AvisosFlutuantes><Gatilho /></AvisosFlutuantes>);
    await userEvent.click(screen.getByRole("button", { name: "Favoritar" }));
    expect(screen.getByRole("status")).toHaveTextContent("Programa adicionado aos favoritos");
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(desfeito).toBe(true);
  });
});
