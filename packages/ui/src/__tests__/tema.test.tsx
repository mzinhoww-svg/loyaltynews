// @vitest-environment jsdom
import "./setup";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoViolations } from "./a11y";
import { AlternarTema, CHAVE_TEMA, EscolhaTema } from "../components/ln";

function sistema(escuro: boolean) {
  const ouvintes = new Set<() => void>();
  const mq = { matches: escuro, addEventListener: (_: string, f: () => void) => ouvintes.add(f), removeEventListener: (_: string, f: () => void) => ouvintes.delete(f) };
  window.matchMedia = vi.fn(() => mq) as unknown as typeof window.matchMedia;
  return { mudar(v: boolean) { mq.matches = v; ouvintes.forEach((f) => f()); } };
}

describe("tema claro/escuro (pedido do dono 17/12)", () => {
  beforeEach(() => { localStorage.clear(); document.documentElement.setAttribute("data-theme", "light"); });

  it("EscolhaTema: padrão Automático; Escuro salva; Automático apaga e volta a seguir o sistema", async () => {
    const s = sistema(false);
    const { container } = render(<EscolhaTema />);
    expect(screen.getByRole("button", { name: "Automático" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: /Escuro/ }));
    expect(localStorage.getItem(CHAVE_TEMA)).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: /Escuro/ })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Automático" }));
    expect(localStorage.getItem(CHAVE_TEMA)).toBeNull();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    act(() => s.mudar(true));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    await expectNoViolations(container);
  });

  it("botão da barra e escolha do menu ficam em sintonia", async () => {
    sistema(false);
    render(<div><AlternarTema /><EscolhaTema /></div>);
    await userEvent.click(screen.getByRole("button", { name: "Tema escuro" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: /Escuro/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Tema escuro" })).toHaveAttribute("aria-pressed", "true");
  });
});
