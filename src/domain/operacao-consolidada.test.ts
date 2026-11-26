import { describe, expect, it } from "vitest";
import { conferirAula, conferirExame, definirResultadoExame, estadoSlot, registrarPresenca, type DadosExame } from "./agenda";
import { ativarVeiculo, bloquearGrade, criarViagem } from "./frota";
import { adicionarFuncionario, atualizarFuncionario } from "./cadastro";
import { confirmarMovimento, registrarRecebimento } from "./finance";
import { aguardarRetorno, todasPendencias } from "./pendencias";
import { seed } from "./seed";
import type { Aula, Exame, Recebivel, Resultado, State } from "./types";

const H = "2026-11-18";
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const instrutor = seed.funcionarios.find((f) => f.ativo && f.cargo === "instrutor")!;
const carro = seed.frota.veiculos.find((v) => v.ativo && v.tipo !== "simulador")!;
const aula = (x: Partial<Aula> = {}): Aula => ({ id: "AU1", alunoId: seed.alunos[0].id, instrutorId: instrutor.id, veiculoId: carro.id, data: "2026-11-25", hora: "09:00", duracaoMin: 50, cidade: carro.cidadeBase, status: "agendada", criadaPorId: "F3", ...x } as Aula);
const exame = (x: Partial<Exame> = {}): Exame => ({ id: "EX1", alunoId: seed.alunos[0].id, tipo: "teorico", data: "2026-11-25", hora: "09:00", cidade: "Centro", local: "UAI", protocolo: "", status: "marcado", criadoPorId: "F3", ...x });
const base = (aulas: Aula[] = [], exames: Exame[] = []): State => ({ ...seed, agenda: { ...seed.agenda, aulas, exames, bloqueios: [] }, frota: { ...seed.frota, viagens: [] } });

describe("agenda, exames e frota", () => {
  it("presença não pode ser marcada antes de a aula começar", () => {
    const s = base([aula()]);
    expect(falha(registrarPresenca(s, "AU1", "realizada", `${H} 10:00`))).toContain("depois que a aula começar");
    expect(registrarPresenca(s, "AU1", "realizada", "2026-11-25 09:10").ok).toBe(true);
  });
  it("resultado de exame só a partir do horário, e voltar para marcado não duplica o exame", () => {
    const s = base([], [exame()]);
    expect(falha(definirResultadoExame(s, "EX1", "aprovado", { usuarioId: "F3", agora: `${H} 10:00` }))).toContain("a partir desse horário");
    const dois = base([], [exame({ status: "reprovado", data: "2026-11-10" }), exame({ id: "EX2" })]);
    expect(falha(definirResultadoExame(dois, "EX1", "marcado", { usuarioId: "F3", agora: `${H} 10:00` }))).toContain("outro exame deste tipo");
  });
  it("instrutor que acompanha um exame não recebe aula no mesmo horário, nem exame quando está em aula", () => {
    const comExame = base([], [exame({ instrutorId: instrutor.id })]);
    const m = conferirAula(comExame, { alunoId: seed.alunos[1].id, instrutorId: instrutor.id, veiculoId: carro.id, data: "2026-11-25", hora: "09:00", hoje: H, usuarioId: "F3" });
    expect(m.join(" ")).toContain("acompanha um exame");
    const d: DadosExame = { alunoId: seed.alunos[1].id, tipo: "teorico", data: "2026-11-25", hora: "09:00", cidade: "Centro", local: "UAI", protocolo: "x", hoje: H, usuarioId: "F3", instrutorId: instrutor.id };
    expect(conferirExame(base([aula()]), d).join(" ")).toContain("O instrutor do exame tem aula");
  });
  it("exame prático respeita o bloqueio do veículo", () => {
    const s = { ...base(), agenda: { ...base().agenda, bloqueios: [{ id: "B1", veiculoId: carro.id, data: "2026-11-25", hora: "09:00", porId: "F1", motivo: "oficina" }] } };
    expect(conferirExame(s, { alunoId: seed.alunos[0].id, tipo: "pratico", data: "2026-11-25", hora: "09:00", cidade: carro.cidadeBase, local: "pista", protocolo: "x", hoje: H, usuarioId: "F3", veiculoId: carro.id }).join(" ")).toContain("bloqueado para o veículo");
  });
  it("grade bloqueada não esconde a aula já marcada, e veículo com compromisso não é desativado", () => {
    const s = base([aula({ data: "2099-01-05" })]);
    const b = bloquearGrade(s, carro.id, true, "F1");
    expect(b.ok && estadoSlot(b.state, carro.id, "2099-01-05", "09:00").tipo).toBe("aula");
    expect(falha(ativarVeiculo(s, carro.id, false, "F1"))).toContain("1 aula(s) agendada(s)");
  });
});

describe("permissões da equipe", () => {
  const gerente = seed.funcionarios.find((f) => f.ativo && f.cargo === "gerente")!;
  const gestor = seed.funcionarios.find((f) => f.ativo && f.cargo === "gestor")!;
  it("gerente não altera nem cria gestor, e o único gestor não é desativado", () => {
    expect(falha(atualizarFuncionario(seed, gestor.id, { nome: "Outro Nome" }, gerente.id))).toContain("Só o gestor");
    expect(falha(adicionarFuncionario(seed, { nome: "Novo Gestor", cargo: "gestor", cidade: "Centro", usuarioId: gerente.id }))).toContain("Só o gestor");
    expect(falha(atualizarFuncionario(seed, gestor.id, { ativo: false }, gestor.id))).toContain("único gestor");
  });
  it("instrutor com aula pela frente não é desativado", () => {
    expect(falha(atualizarFuncionario(base([aula({ data: "2099-01-05" })]), instrutor.id, { ativo: false }, gestor.id))).toContain("1 aula(s)");
  });
  it("gerente restrito a uma unidade não confirma recebimento de outra", () => {
    const s: State = { ...seed, permissoes: { cargos: {}, pessoas: { [gerente.id]: { conceder: [], negar: [], unidades: ["Unidade Centro"] } } }, fin: { ...seed.fin, movimentos: [{ id: "M1", data: H, tipo: "entrada", valorCents: 1000, unidade: "Unidade Norte", contaDestinoId: "BANCO", categoria: "recebimento", descricao: "x", usuarioId: "F3", confirmado: false, meio: "pix" }] } };
    expect(falha(confirmarMovimento(s, "M1", gerente.id))).toContain("unidade que você não acompanha");
    expect(confirmarMovimento(s, "M1", gestor.id).ok).toBe(true);
  });
});

describe("cenários de ponta a ponta no domínio", () => {
  it("parcela vencida gera uma cobrança só, o contato não quita e o pagamento confirmado resolve", () => {
    const r: Recebivel = { id: "R1", vendaId: "V9", alunoId: seed.alunos[0].id, unidade: "Unidade Centro", descricao: "Parcela", valorCents: 50000, vencimento: "2026-11-01", meio: "pix", pagoCents: 0 };
    let s: State = { ...seed, tratativas: [], fin: { ...seed.fin, recebiveis: [r], movimentos: [] } };
    const cobrancas = (x: State) => todasPendencias(x, H).filter((p) => p.tipo === "cobranca");
    expect(cobrancas(s)).toHaveLength(1);
    const aguarda = aguardarRetorno(s, cobrancas(s)[0], { hoje: H, usuarioId: "F3", dias: 2 });
    expect(aguarda.ok && aguarda.state.fin.recebiveis[0].pagoCents).toBe(0);
    const pago = registrarRecebimento(s, { recebivelId: "R1", valorCents: 50000, meio: "pix", contaId: seed.fin.contas.find((c) => c.tipo === "banco")!.id, hoje: H, usuarioId: "F3" });
    if (!pago.ok) throw new Error(pago.erro);
    expect(cobrancas(pago.state)).toHaveLength(0); // com o Pix lançado não há o que cobrar...
    expect(pago.state.fin.recebiveis[0].pagoCents).toBe(0); // ...mas só vale depois de confirmado
    const ok = confirmarMovimento(pago.state, pago.state.fin.movimentos[0].id, "F1");
    expect(ok.ok && ok.state.fin.recebiveis[0].pagoCents).toBe(50000);
    s = ok.ok ? ok.state : s;
    expect(falha(confirmarMovimento(s, s.fin.movimentos[0].id, "F1"))).toContain("já foi resolvido");
  });
  it("veículo compartilhado não pode sair de novo antes de voltar", () => {
    const vg = { id: "VGA", veiculoId: carro.id, origem: carro.cidadeBase, destino: "Paracatu", saida: "2026-11-24 10:00", chegada: "2026-11-24 12:00", motoristaIdaId: instrutor.id, meioRetorno: "mesmo_veiculo" as never, motivo: "exame" as never, status: "planejada" as const };
    const s = { ...base(), frota: { ...seed.frota, viagens: [vg] } };
    const outro = seed.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor")[1];
    const r = criarViagem(s, { veiculoId: carro.id, destino: "Paracatu", saida: "2026-11-24 07:00", chegada: "2026-11-24 11:00", motoristaIdaId: outro.id, meioRetorno: "mesmo_veiculo" as never, motivo: "exame" as never, usuarioId: "F1" });
    expect(r.ok).toBe(false);
  });
});
