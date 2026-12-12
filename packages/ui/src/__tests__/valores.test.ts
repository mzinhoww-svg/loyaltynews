import { describe, expect, it } from "vitest";
import { semQuebraEmValores } from "../utils";

describe("semQuebraEmValores", () => {
  it("junta o símbolo da moeda ao número com espaço inseparável", () => {
    expect(semQuebraEmValores("Insider vende a Light T-Shirt a R$ 39 no Pix")).toBe("Insider vende a Light T-Shirt a R$ 39 no Pix");
    expect(semQuebraEmValores("cupons de R$ 20, R$ 60 e US$ 1,5 mil")).toBe("cupons de R$ 20, R$ 60 e US$ 1,5 mil");
  });
  it("não mexe no resto do texto", () => {
    const t = "Ônibus sobe 6,8% em 2026; R$ sem número fica igual";
    expect(semQuebraEmValores(t)).toBe(t);
  });
});
