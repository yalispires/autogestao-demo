import { describe, expect, it } from "vitest";
import { agendarAula, validarAula } from "./agenda";
import { bloquearGrade, cadastrarVeiculo, cancelarViagem, concluirViagem, criarViagem, distanciaKm, duracaoViagemMin, fmtDuracao, localizacaoVeiculo, registrarKm, resumoDeslocamento } from "./frota";
import { HOJE, seed as seedOriginal } from "./seed";
import type { Resultado, State } from "./types";

// Estes testes usam o VE1 como mais um carro (localização, instrutor, viagem): aqui ele é manual, como as aulas dos alunos de exemplo.
// A regra de câmbio tem testes próprios em cambio.test.ts e creditos-modalidade.test.ts.
const seed: typeof seedOriginal = { ...seedOriginal, frota: { ...seedOriginal.frota, veiculos: seedOriginal.frota.veiculos.map((v) => (v.id === "VE1" ? { ...v, automatico: false } : v)) } };

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const viagem = { veiculoId: "VE1", destino: "Vale" as const, saida: "2026-11-20 08:00", motoristaIdaId: "F4", meioRetorno: "rodoviario" as const, motivo: "operacional" as const, usuarioId: "F3" };

describe("localização do veículo", () => {
  it("fica na cidade-base, vai para a viagem e fica no destino depois", () => {
    expect(localizacaoVeiculo(seed, "VE1", "2026-11-18", "06:00")).toMatchObject({ cidade: "Centro", emTransito: false });
    expect(localizacaoVeiculo(seed, "VE1", "2026-11-18", "07:30").emTransito).toBe(true);
    expect(localizacaoVeiculo(seed, "VE1", "2026-11-18", "08:30")).toMatchObject({ cidade: "Norte", emTransito: false });
    expect(localizacaoVeiculo(seed, "VE1", "2026-11-25", "10:00").cidade).toBe("Norte");
  });
  it("distâncias e duração estimada (60 km/h)", () => {
    expect(distanciaKm(seed, "Vale", "Centro")).toBe(60);
    expect(distanciaKm(seed, "Centro", "Centro")).toBe(0);
    expect(duracaoViagemMin(seed, "Centro", "Norte")).toBe(90);
  });
});

describe("viagens", () => {
  it("parte de onde o veículo está e calcula a chegada", () => {
    const s = must(criarViagem(seed, viagem)); // VE1 já estará em Norte nesse dia
    const g = s.frota.viagens.at(-1)!;
    expect(g).toMatchObject({ origem: "Norte", destino: "Vale", status: "planejada", chegada: "2026-11-20 09:40" });
    expect(localizacaoVeiculo(s, "VE1", "2026-11-21", "10:00").cidade).toBe("Vale");
  });
  it("valida veículo, motorista, destino e horários", () => {
    expect(falha(criarViagem(seed, { ...viagem, saida: "2026-11-18 07:30", destino: "Serra" }))).toMatch(/já está em viagem/);
    expect(falha(criarViagem(seed, { ...viagem, destino: "Norte" }))).toMatch(/já estará em Norte/);
    expect(falha(criarViagem(seed, { ...viagem, motoristaIdaId: "F3" }))).toMatch(/instrutor ativo/);
    expect(falha(criarViagem(seed, { ...viagem, chegada: "2026-11-20 07:00" }))).toMatch(/depois da saída/);
    expect(falha(criarViagem(seed, { ...viagem, veiculoId: "XX" }))).toMatch(/Veículo/);
  });
  it("o motorista não pode estar em duas viagens nem dando aula durante o trajeto", () => {
    expect(falha(criarViagem(seed, { ...viagem, veiculoId: "VE4", saida: "2026-11-18 07:30", motoristaIdaId: "F4" }))).toMatch(/outra viagem/);
    expect(falha(criarViagem(seed, { ...viagem, veiculoId: "VE6", destino: "Serra", saida: "2026-11-17 07:30", motoristaIdaId: "F7" }))).toMatch(/tem aula/);
  });
  it("não deixa a viagem inviabilizar aulas já marcadas", () => {
    expect(falha(criarViagem(seed, { ...viagem, veiculoId: "VE2", destino: "Serra", saida: "2026-11-17 07:00", motoristaIdaId: "F8" }))).toMatch(/aula marcada/);
  });
  it("o motorista que leva pode ser diferente do instrutor da aula", () => {
    const s = must(agendarAula(seed, { alunoId: "A11", instrutorId: "F7", veiculoId: "VE1", data: "2026-11-18", hora: "09:00", hoje: HOJE, usuarioId: "F3" }));
    expect(s.agenda.aulas.at(-1)).toMatchObject({ instrutorId: "F7", cidade: "Norte" });
    expect(seed.frota.viagens[0].motoristaIdaId).toBe("F4");
  });
  it("cancelar não pode quebrar a cadeia de viagens seguintes", () => {
    const s = must(criarViagem(seed, viagem));
    expect(falha(cancelarViagem(s, seed.frota.viagens[0].id, "F3"))).toMatch(/que sai de Norte/);
    const livre = must(cancelarViagem(s, s.frota.viagens.at(-1)!.id, "F3"));
    expect(livre.frota.viagens.at(-1)!.status).toBe("cancelada");
    expect(falha(cancelarViagem(livre, livre.frota.viagens.at(-1)!.id, "F3"))).toMatch(/planejadas/);
    expect(falha(cancelarViagem(seed, seed.frota.viagens[1].id, "F4"))).toMatch(/permissão/);
  });
  it("concluir só viagens planejadas", () => {
    const agora = { agora: "2026-11-18 08:00", usuarioId: "F3" }; // a viagem do seed sai em 18/11 às 07:00
    expect(falha(concluirViagem(seed, seed.frota.viagens[0].id, { agora: "2026-11-17 20:00", usuarioId: "F3" }))).toMatch(/a partir do dia e horário da viagem \(18\/11 às 07:00\)/);
    const s = must(concluirViagem(seed, seed.frota.viagens[0].id, agora));
    expect(s.frota.viagens[0].status).toBe("concluida");
    expect(localizacaoVeiculo(s, "VE1", "2026-11-25", "10:00").cidade).toBe("Norte"); // concluída continua valendo
    expect(falha(concluirViagem(s, s.frota.viagens[0].id, agora))).toMatch(/planejadas/);
    expect(falha(concluirViagem(seed, seed.frota.viagens[0].id, { agora: "2026-11-18 08:00", usuarioId: "F8" }))).toMatch(/Só o instrutor da viagem/); // outro instrutor
    expect(concluirViagem(seed, seed.frota.viagens[0].id, { agora: "2026-11-18 08:00", usuarioId: "F4" }).ok).toBe(true); // o motorista conclui no próprio login
  });
});

describe("KM, grade e cadastro de veículos", () => {
  it("o odômetro só sobe", () => {
    expect(falha(registrarKm(seed, { veiculoId: "VE1", km: 100, data: HOJE, porId: "F4" }))).toMatch(/não pode ser menor/);
    const s = must(registrarKm(seed, { veiculoId: "VE1", km: 48300, data: HOJE, porId: "F4" }));
    expect(s.frota.veiculos.find((v) => v.id === "VE1")!.kmAtual).toBe(48300);
    expect(s.frota.kms).toHaveLength(1);
  });
  it("bloquear a grade impede novos agendamentos (só gerente/gestor)", () => {
    expect(falha(bloquearGrade(seed, "VE2", true, "F3"))).toMatch(/gerente/);
    const s = must(bloquearGrade(seed, "VE2", true, "F2"));
    expect(validarAula(s, { alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", data: "2026-11-18", hora: "09:00", hoje: HOJE, usuarioId: "F3" })).toMatch(/grade.*bloqueada/);
    expect(validarAula(must(bloquearGrade(s, "VE2", false, "F2")), { alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", data: "2026-11-18", hora: "09:00", hoje: HOJE, usuarioId: "F3" })).toBeNull();
  });
  it("cadastra veículo com placa válida e única, já com grade padrão", () => {
    const novo = { tipo: "carro" as const, categoria: "B", marca: "VW", modelo: "GOL", placa: "xyz1a23", automatico: false, cidadeBase: "Serra" as const, usuarioId: "F2" };
    const s = must(cadastrarVeiculo(seed, novo));
    expect(s.frota.veiculos.at(-1)).toMatchObject({ placa: "XYZ-1A23", ativo: true });
    expect(s.frota.grades.at(-1)).toMatchObject({ horaInicio: "07:00", horaFim: "18:00", duracaoMin: 50, intervaloMin: 10 });
    expect(falha(cadastrarVeiculo(s, novo))).toMatch(/já existe/i);
    expect(falha(cadastrarVeiculo(seed, { ...novo, placa: "123" }))).toMatch(/Placa/);
    expect(falha(cadastrarVeiculo(seed, { ...novo, usuarioId: "F3" }))).toMatch(/gerente/);
  });
});

describe("de onde para onde: distância e tempo médio", () => {
  it("calcula a distância e o tempo médio entre quaisquer duas cidades", () => {
    expect(resumoDeslocamento(seed, "Centro", "Norte")).toEqual({ km: 90, minutos: 90, texto: "90 km · tempo médio 1h30" });
    expect(resumoDeslocamento(seed, "Norte", "Serra")?.texto).toBe("150 km · tempo médio 2h30");
    expect(resumoDeslocamento(seed, "Vale", "Centro")?.km).toBe(resumoDeslocamento(seed, "Centro", "Vale")?.km); // ida e volta iguais
    expect(fmtDuracao(60)).toBe("1h");
    expect(fmtDuracao(45)).toBe("45 min");
  });
  it("aceita a origem informada quando bate com onde o veículo estará", () => {
    const s = must(criarViagem(seed, { ...viagem, origem: "Norte" })); // HB20 já estará em Norte no dia 20
    expect(s.frota.viagens.at(-1)).toMatchObject({ origem: "Norte", destino: "Vale", chegada: "2026-11-20 09:40" });
  });
  it("recusa origem diferente de onde o veículo realmente estará", () => {
    expect(falha(criarViagem(seed, { ...viagem, origem: "Centro" }))).toMatch(/estará em Norte, não em Centro/);
  });
  it("recusa viagem em dia que quebraria uma viagem já planejada (HB20 sai de Centro no dia 18)", () => {
    expect(falha(criarViagem(seed, { veiculoId: "VE1", origem: "Centro", destino: "Norte", saida: "2026-11-17 07:00", motoristaIdaId: "F4", meioRetorno: "carona", motivo: "treinamento", usuarioId: "F3" }))).toMatch(/que sai de Centro, mas o veículo estaria em Norte/);
  });
});
