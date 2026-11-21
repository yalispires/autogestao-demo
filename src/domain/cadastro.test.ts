import { describe, expect, it } from "vitest";
import { adicionarCidade, adicionarFuncionario, adicionarLocal, alternarUnidade, atualizarFuncionario, cidadesComUnidade, definirDistancia, locaisDe, removerCidade, unidadesLista } from "./cadastro";
import { criarViagem, distanciaKm, resumoDeslocamento } from "./frota";
import { cadastrarVeiculo } from "./frota";
import { seedInicial } from "./seed-inicial";
import { estadoValido } from "../lib/persistencia";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);

describe("base inicial", () => {
  it("tem as cidades, funcionários, locais e 5 alunos informados", () => {
    expect(cidadesComUnidade(seedInicial)).toEqual(["João Pinheiro", "Luizlândia do Oeste", "São Gonçalo do Abaeté", "Varjão de Minas"]);
    expect(seedInicial.cadastro.cidades.filter((c) => !c.unidade).map((c) => c.nome)).toEqual(["Patos de Minas", "Paracatu"]);
    expect(seedInicial.funcionarios.filter((f) => f.cargo === "instrutor").map((f) => f.nome)).toEqual(["Neuri Moura", "Leonardo Nunes", "Ozeias", "Edmar", "Wilhan", "Jedson"]);
    expect(locaisDe(seedInicial, "teorica").map((l) => l.nome)).toEqual(["UAI Paracatu", "UAI Patos de Minas"]);
    expect(locaisDe(seedInicial, "pratica", "Patos de Minas")).toHaveLength(5);
    expect(seedInicial.alunos).toHaveLength(5);
    expect(seedInicial.alunos.map((a) => a.codigo)).toEqual(["AL-000001", "AL-000002", "AL-000003", "AL-000004", "AL-000005"]);
    expect(estadoValido(seedInicial)).toBe(true);
    expect(estadoValido({})).toBe(false);
  });
  it("sobrevive a salvar e recarregar (JSON)", () => {
    const volta = JSON.parse(JSON.stringify(seedInicial)) as State;
    expect(estadoValido(volta)).toBe(true);
    expect(volta.alunos).toHaveLength(5);
  });
  it("unidades têm o formato dos registros", () => {
    expect(unidadesLista(seedInicial)[0]).toEqual({ id: "Unidade João Pinheiro", label: "João Pinheiro" });
  });
});

describe("cadastro de cidades, distâncias e locais", () => {
  it("cidade nova, sem duplicar; remover só se não estiver em uso", () => {
    const s = must(adicionarCidade(seedInicial, "Brasilândia", false));
    expect(falha(adicionarCidade(s, "brasilândia", false))).toMatch(/já está/);
    expect(falha(removerCidade(s, "João Pinheiro"))).toMatch(/funcionários/);
    expect(must(removerCidade(s, "Brasilândia")).cadastro.cidades.some((c) => c.nome === "Brasilândia")).toBe(false);
    expect(falha(alternarUnidade(seedInicial, "João Pinheiro"))).toMatch(/funcionários|veículos/);
  });
  it("distância é simétrica e some ao apagar; viagem pede a distância", () => {
    let s = seedInicial;
    expect(distanciaKm(s, "João Pinheiro", "Paracatu")).toBeNull();
    expect(resumoDeslocamento(s, "João Pinheiro", "Paracatu")).toBeNull();
    s = must(definirDistancia(s, "Paracatu", "João Pinheiro", 90));
    expect(distanciaKm(s, "João Pinheiro", "Paracatu")).toBe(90);
    expect(resumoDeslocamento(s, "João Pinheiro", "Paracatu")?.texto).toBe("90 km · tempo médio 1h30");
    expect(distanciaKm(must(definirDistancia(s, "Paracatu", "João Pinheiro", null)), "João Pinheiro", "Paracatu")).toBeNull();
  });
  it("viagem sem distância cadastrada é recusada com instrução clara", () => {
    let s = must(cadastrarVeiculo(seedInicial, { tipo: "carro", categoria: "B", marca: "FIAT", modelo: "MOBI", placa: "AAA-1A11", automatico: false, cidadeBase: "João Pinheiro", kmAtual: 0, usuarioId: "F2" }));
    const veiculoId = s.frota.veiculos[0].id;
    const dados = { veiculoId, destino: "Paracatu", saida: "2030-01-10 08:00", motoristaIdaId: "F4", meioRetorno: "rodoviario" as const, motivo: "operacional" as const, usuarioId: "F2" };
    expect(falha(criarViagem(s, dados))).toMatch(/Informe a distância/);
    s = must(definirDistancia(s, "João Pinheiro", "Paracatu", 90));
    expect(criarViagem(s, dados).ok).toBe(true);
  });
  it("locais de prova: sem duplicar na mesma cidade", () => {
    const s = must(adicionarLocal(seedInicial, { tipo: "pratica", nome: "Novo Local", cidade: "Paracatu" }));
    expect(locaisDe(s, "pratica", "Paracatu")).toHaveLength(1);
    expect(falha(adicionarLocal(s, { tipo: "pratica", nome: "novo local", cidade: "Paracatu" }))).toMatch(/já está/);
    expect(falha(adicionarLocal(s, { tipo: "pratica", nome: "X1", cidade: "Inexistente" }))).toMatch(/cidade/);
  });
});

describe("funcionários", () => {
  it("cadastra instrutor, renomeia e desativa", () => {
    let s = must(adicionarFuncionario(seedInicial, { nome: "Novo Instrutor", cargo: "instrutor", cidade: "Varjão de Minas" }));
    const f = s.funcionarios.at(-1)!;
    expect(f.cidades).toEqual(["Varjão de Minas"]);
    expect(f.unidade).toBe("Unidade Varjão de Minas");
    expect(falha(adicionarFuncionario(s, { nome: "novo instrutor", cargo: "instrutor", cidade: "Varjão de Minas" }))).toMatch(/Já existe/);
    expect(falha(adicionarFuncionario(s, { nome: "Fulano", cargo: "atendente", cidade: "Paracatu" }))).toMatch(/unidade/);
    s = must(atualizarFuncionario(s, "F1", { nome: "Maria Gestora" }));
    expect(s.funcionarios.find((x) => x.id === "F1")!.nome).toBe("Maria Gestora");
    s = must(atualizarFuncionario(s, f.id, { ativo: false }));
    expect(s.funcionarios.find((x) => x.id === f.id)!.ativo).toBe(false);
  });
});

describe("editar veículo", () => {
  it("corrige o cadastro, bloqueia placa repetida e permite desativar", async () => {
    const { cadastrarVeiculo, editarVeiculo, ativarVeiculo } = await import("./frota");
    const base = { tipo: "carro" as const, categoria: "B", marca: "FIAT", cidadeBase: "João Pinheiro", automatico: false, usuarioId: "F2" };
    let s = must(cadastrarVeiculo(seedInicial, { ...base, modelo: "MOBI", placa: "AAA-1A11", kmAtual: 0 }));
    s = must(cadastrarVeiculo(s, { ...base, modelo: "UNO", placa: "BBB-2B22", kmAtual: 0 }));
    const [a, b] = s.frota.veiculos;
    s = must(editarVeiculo(s, a.id, { ...base, modelo: "ARGO", placa: "aaa-1a11", cidadeBase: "Varjão de Minas" }));
    expect(s.frota.veiculos[0]).toMatchObject({ modelo: "ARGO", cidadeBase: "Varjão de Minas", placa: "AAA-1A11" });
    expect(falha(editarVeiculo(s, b.id, { ...base, modelo: "UNO", placa: "AAA-1A11" }))).toMatch(/outro veículo/);
    expect(falha(editarVeiculo(s, a.id, { ...base, modelo: "ARGO", placa: "AAA-1A11", cidadeBase: "Paracatu" }))).toMatch(/unidade/);
    expect(must(ativarVeiculo(s, a.id, false, "F2")).frota.veiculos[0].ativo).toBe(false);
  });
});
