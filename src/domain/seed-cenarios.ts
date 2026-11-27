// Cenários de demonstração dos pacotes flexíveis, criados com as MESMAS regras do sistema. Só entram em "Carregar dados de
// demonstração": a base usada pelos testes fica como estava.
import { agendarAula } from "./agenda";
import { converterAulas } from "./conversao";
import { PADRAO_INICIAL } from "./meiosPagamento";
import { montarBloco, salvarPreco, type BlocoPedido } from "./precos";
import type { LinhaItem, ModalidadeComercial, Resultado, State } from "./types";
import { venderComPagamento, type PagoAgora, type ParaDepois } from "./vendaCompleta";

const CPFS = ["86288366757", "70548445052", "15350946056", "29537995093", "98765432100", "45317828791"];

export function comCenariosDePacotes(base: State, hoje: string): State {
  let s: State = {
    ...base,
    frota: {
      ...base.frota,
      veiculos: [...base.frota.veiculos, { id: "VE9", tipo: "moto", categoria: "A", marca: "HONDA", modelo: "PCX (automática)", placa: "ABJ-9H00", automatico: true, cidadeBase: "Centro", kmAtual: 3200, ativo: true }],
      grades: [...base.frota.grades, { veiculoId: "VE9", horaInicio: "07:00", horaFim: "18:00", duracaoMin: 50, intervaloMin: 10 }],
    },
  };
  const passo = (r: Resultado) => { if (r.ok) s = r.state; return r; };
  // preço ILUSTRATIVO do carro automático, só na demonstração, para a conversão mostrar diferença a pagar
  passo(salvarPreco(s, { id: "PR-B-automatico", categoria: "B", cambio: "automatico", comercial: "todas", quantidade: 1, precoCents: 11000, usuarioId: "F1", hoje }));
  const pixConferido = { ...(s.config.meiosPagamento ?? PADRAO_INICIAL), baixa: { ...(s.config.meiosPagamento ?? PADRAO_INICIAL).baixa, pix: { modo: "autorizacao" as const, dias: 0 } } };
  const caixa = s.fin.contas.find((c) => c.tipo === "caixa" && c.donoId === "F3")!.id;
  const banco = s.fin.contas.find((c) => c.tipo === "banco")!.id;

  const vender = (i: number, nome: string, comercial: ModalidadeComercial, blocos: BlocoPedido[], pago: "tudo" | "parte" | "pix_pendente") => {
    const linhas: LinhaItem[] = blocos.flatMap((b) => { const r = montarBloco(s, b, { comercial, unidade: "Unidade Centro", hoje, usuarioId: "F2" }); return r.ok ? [r.linha] : []; });
    const total = linhas.reduce((a, l) => a + (l.precoUnitCents ?? 0), 0);
    const agora: PagoAgora[] = pago === "pix_pendente" ? [{ forma: "pix", valorCents: total, contaId: banco }] : [{ forma: "dinheiro", valorCents: pago === "tudo" ? total : Math.floor(total * 0.4), contaId: caixa }];
    const depois: ParaDepois[] = pago === "parte" ? [{ forma: "promissoria", valorCents: total - agora[0].valorCents, parcelas: 2, primeiroVencimento: hoje }] : [];
    const config = s.config;
    if (pago === "pix_pendente") s = { ...s, config: { ...config, meiosPagamento: pixConferido } };
    const r = passo(venderComPagamento(s, { tipo: "venda_rapida", aluno: { nome, cpf: CPFS[i], telefone: `(38) 99900-00${10 + i}`, unidade: "Unidade Centro" }, itens: linhas, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje, unidade: "Unidade Centro", agora, depois, chave: `cenario-${i}` }));
    s = { ...s, config: { ...s.config, meiosPagamento: config.meiosPagamento } };
    return r.ok ? s.vendas.find((v) => v.id === r.id)! : undefined;
  };

  vender(0, "Ana Pacote Simultâneo", "avulsa", [{ categoria: "B", cambio: "manual", quantidade: 10 }, { categoria: "A", cambio: "automatico", quantidade: 5 }], "tudo");
  vender(1, "Bruno Pacote Misto", "avulsa", [{ categoria: "B", cambio: "manual", quantidade: 10 }, { categoria: "B", cambio: "automatico", quantidade: 5 }, { categoria: "A", cambio: "automatico", quantidade: 5 }], "parte");
  vender(2, "Carla Pix Pendente", "avulsa", [{ categoria: "B", cambio: "automatico", quantidade: 3 }], "pix_pendente");
  const reservas = vender(3, "Diego Aula Reservada", "avulsa", [{ categoria: "B", cambio: "manual", quantidade: 4 }], "tudo");
  const esgotado = vender(4, "Elisa Créditos Esgotados", "avulsa", [{ categoria: "A", cambio: "automatico", quantidade: 1 }], "tudo");
  const converte = vender(5, "Fábio Conversão", "avulsa", [{ categoria: "B", cambio: "manual", quantidade: 6 }], "tudo");

  // um horário no futuro, em dia útil
  const dia = (n: number) => { const d = new Date(`${hoje}T12:00:00Z`); let k = 0; while (k < n) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() >= 1 && d.getUTCDay() <= 5) k++; } return d.toISOString().slice(0, 10); };
  const marcar = (alunoId: string, veiculoId: string, data: string, hora: string) => passo(agendarAula(s, { alunoId, instrutorId: "F4", veiculoId, data, hora, hoje, usuarioId: "F3", confirmarOutraCidade: true }));
  if (reservas) marcar(reservas.alunoId, "VE2", dia(2), "15:00");
  if (esgotado) marcar(esgotado.alunoId, "VE9", dia(3), "15:00");
  if (converte) passo(converterAulas(s, { vendaId: converte.id, categoria: "B", cambio: "manual", para: "automatico", quantidade: 2, justificativa: "Aluno vai tirar no automático", usuarioId: "F2", hoje }));
  return s;
}
