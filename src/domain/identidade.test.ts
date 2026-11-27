import { describe, expect, it } from "vitest";
import { CORES_PADRAO, ESCALA_MARCA_PADRAO, ID_EMPRESA_PADRAO, PASSOS_TOM, avisosDasCores, contraste, coresPrincipais, escalaPrimaria, escalaSecundaria, identidadeDe, normalizarHex, salvarIdentidade, variaveisDaIdentidade } from "./identidade";
import { HOJE } from "./relogio";
import { seed } from "./seed";
import type { Resultado } from "./types";

const must = (r: Resultado) => { if (!r.ok) throw new Error(r.erro); return r.state; };
const de = (cargo: string) => seed.funcionarios.find((f) => f.cargo === cargo && f.ativo)!.id;
// cores difíceis de propósito: muito claras, saturadas e escuras
const CORES = ["#FFEB3B", "#FFFFFF", "#000000", "#00E5FF", "#E91E63", "#2E7D32", "#7C3AED", "#F97316", "#0EA5E9", "#B71C1C", "#9CA3AF"];

describe("escalas geradas pela cor da empresa", () => {
  it.each(CORES)("%s: botões, textos e ícones continuam legíveis", (cor) => {
    const p = escalaPrimaria(cor);
    expect(contraste("#ffffff", p[700])).toBeGreaterThanOrEqual(4.5); // texto branco no botão principal
    expect(contraste(p[700], p[100])).toBeGreaterThanOrEqual(4.4); // item ativo do menu
    expect(contraste(p[800], p[50])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(p[600], "#ffffff")).toBeGreaterThanOrEqual(2.99); // ícones, gráficos e foco
    const s = escalaSecundaria(cor);
    expect(contraste("#ffffff", s[800])).toBeGreaterThanOrEqual(7);
    expect(contraste("#ffffff", s[900])).toBeGreaterThanOrEqual(7);
  });
  it("sem cores próprias vale exatamente o padrão do AutoGestão", () => {
    expect(escalaPrimaria(CORES_PADRAO.primaria)).toBe(ESCALA_MARCA_PADRAO);
    expect(Object.keys(variaveisDaIdentidade(CORES_PADRAO))).toHaveLength(PASSOS_TOM.length * 2);
  });
  it("só mexe nas variáveis da marca e do apoio: verde, vermelho e âmbar não mudam", () => {
    expect(Object.keys(variaveisDaIdentidade({ primaria: "#2E7D32", secundaria: "#B71C1C" })).every((k) => /^--(marca|apoio)-\d+$/.test(k))).toBe(true);
  });
  it("lê o código de cor digitado de vários jeitos", () => {
    expect(normalizarHex(" f80 ")).toBe("#FF8800");
    expect(normalizarHex("#16324f")).toBe("#16324F");
    expect(normalizarHex("laranja")).toBeNull();
  });
  it("avisa quando ajusta o contraste ou a cor parece a de situação", () => {
    expect(avisosDasCores("#FFEB3B", "#16324F").join(" ")).toMatch(/clara demais/);
    expect(avisosDasCores("#B71C1C", "#16324F").join(" ")).toMatch(/vermelho/);
    expect(avisosDasCores("#1D4ED8", "#16324F")).toEqual([]);
  });
});

describe("cores extraídas da logomarca", () => {
  const px = (r: number, g: number, b: number, a: number, n: number) => Array.from({ length: n }, () => [r, g, b, a]).flat();
  it("ignora fundo branco, preto, cinza e transparência, e ordena pelas mais presentes", () => {
    const cores = coresPrincipais([...px(255, 255, 255, 255, 500), ...px(0, 0, 0, 255, 100), ...px(120, 120, 120, 255, 100), ...px(255, 0, 0, 0, 400), ...px(20, 90, 200, 255, 300), ...px(240, 120, 20, 255, 150)]);
    expect(cores).toEqual(["#145AC8", "#F07814"]);
  });
  it("imagem sem cor não sugere nada", () => {
    expect(coresPrincipais(px(250, 250, 250, 255, 50))).toEqual([]);
  });
});

describe("configuração por empresa", () => {
  const cores = { primaria: "#7c3aed", secundaria: "#1e1b4b" };
  it("o gestor salva; as outras empresas continuam no padrão; restaurar apaga só a desta", () => {
    let s = must(salvarIdentidade(seed, { cores, usuarioId: de("gestor"), hoje: HOJE, empresaId: "empresa-a" }));
    s = must(salvarIdentidade(s, { cores: { primaria: "#0ea5e9", secundaria: "#0f172a" }, usuarioId: de("gestor"), hoje: HOJE, empresaId: "empresa-b" }));
    expect(identidadeDe(s, "empresa-a").primaria).toBe("#7C3AED");
    expect(identidadeDe(s, "empresa-b").primaria).toBe("#0EA5E9");
    expect(identidadeDe(s, ID_EMPRESA_PADRAO)).toMatchObject({ ...CORES_PADRAO, personalizada: false });
    s = must(salvarIdentidade(s, { cores: null, usuarioId: de("gestor"), hoje: HOJE, empresaId: "empresa-a" }));
    expect(identidadeDe(s, "empresa-a").personalizada).toBe(false);
    expect(identidadeDe(s, "empresa-b").personalizada).toBe(true);
  });
  it("a empresa ativa é a do cadastro", () => {
    const s = must(salvarIdentidade(seed, { cores, usuarioId: de("gestor"), hoje: HOJE }));
    expect(identidadeDe(s).personalizada).toBe(true);
    expect(identidadeDe({ ...s, cadastro: { ...s.cadastro, empresa: { id: "outra" } } }).personalizada).toBe(false);
  });
  it("sem permissão não muda; com a permissão dada pelo gestor, muda", () => {
    for (const cargo of ["gerente", "atendente", "instrutor"]) expect(salvarIdentidade(seed, { cores, usuarioId: de(cargo), hoje: HOJE }).ok).toBe(false);
    const gerente = de("gerente");
    const liberado = { ...seed, permissoes: { cargos: { ...seed.permissoes?.cargos }, pessoas: { ...seed.permissoes?.pessoas, [gerente]: { conceder: ["identidade_visual"], negar: [] } } } } as typeof seed;
    expect(salvarIdentidade(liberado, { cores, usuarioId: gerente, hoje: HOJE }).ok).toBe(true);
  });
  it("recusa cor mal escrita", () => {
    expect(salvarIdentidade(seed, { cores: { primaria: "azul", secundaria: "#000000" }, usuarioId: de("gestor"), hoje: HOJE }).ok).toBe(false);
  });
});
