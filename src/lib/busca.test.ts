import { describe, expect, it } from "vitest";
import { filtrarPorBusca, parseBusca } from "./busca";

const alunos = [
  { n: "Bruna Costa", cpf: "11144477735", cod: "AL-000010" },
  { n: "Bruno Mendes", cpf: "52998224725", cod: "AL-000011" },
  { n: "Érica Brum", cpf: "39053344705", cod: "AL-000012" },
  { n: "Joana Alves", cpf: "16899535009", cod: "AL-000013" },
];
const campos = (a: (typeof alunos)[number]) => [a.n, a.cpf, a.cod];

describe("pesquisa de listas", () => {
  it("menos de 3 caracteres não mostra nada (nem lista por padrão)", () => {
    expect(filtrarPorBusca(alunos, "", campos)).toEqual({ modo: "curto", resultados: [] });
    expect(filtrarPorBusca(alunos, "br", campos).resultados).toHaveLength(0);
    expect(filtrarPorBusca(alunos, "  b ", campos).resultados).toHaveLength(0);
  });
  it("a partir de 3 letras pesquisa por parte do nome", () => {
    expect(filtrarPorBusca(alunos, "bru", campos).resultados.map((a) => a.n)).toEqual(["Bruna Costa", "Bruno Mendes", "Érica Brum"]);
    expect(filtrarPorBusca(alunos, "bruna", campos).resultados.map((a) => a.n)).toEqual(["Bruna Costa"]);
  });
  it("ignora maiúsculas e acentos", () => {
    expect(filtrarPorBusca(alunos, "ERICA", campos).resultados).toHaveLength(1);
    expect(filtrarPorBusca(alunos, "éRiCa", campos).resultados).toHaveLength(1);
  });
  it("asterisco lista todos", () => {
    const r = filtrarPorBusca(alunos, " * ", campos);
    expect(r.modo).toBe("todos");
    expect(r.resultados).toHaveLength(4);
  });
  it("encontra por CPF (com ou sem pontuação) e pelo ID permanente", () => {
    expect(filtrarPorBusca(alunos, "168.995.350-09", campos).resultados.map((a) => a.n)).toEqual(["Joana Alves"]);
    expect(filtrarPorBusca(alunos, "52998", campos).resultados.map((a) => a.n)).toEqual(["Bruno Mendes"]);
    expect(filtrarPorBusca(alunos, "AL-000012", campos).resultados.map((a) => a.n)).toEqual(["Érica Brum"]);
    expect(filtrarPorBusca(alunos, "000012", campos).resultados).toHaveLength(1);
  });
  it("parseBusca separa os modos", () => {
    expect(parseBusca("*").modo).toBe("todos");
    expect(parseBusca("ab").modo).toBe("curto");
    expect(parseBusca("abc").modo).toBe("busca");
  });
});
