// Qualidade dos dados (Fase 6, bloco 1): verificações automáticas que apontam registros incoerentes antes que
// eles contaminem os relatórios. Só aponta — não corrige nada sozinho.
import { abertoRecebivel, saldoConta } from "./finance";
import { addDays } from "../lib/money";
import type { State } from "./types";

export type Gravidade = "alta" | "media" | "baixa";
export interface Inconsistencia {
  id: string;                 // estável: a mesma situação gera sempre o mesmo id (não duplica)
  tipo: string;               // ex.: "Pagamento sem origem"
  gravidade: Gravidade;
  descricao: string;
  refId: string;
  alunoId?: string; unidade?: string;
  /** O que fazer para resolver. */
  sugestao: string;
}

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dma = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

/** Roda todas as verificações. "hoje" decide o que já devia ter acontecido (ex.: aula passada sem presença). */
export function verificarInconsistencias(s: State, hoje: string): Inconsistencia[] {
  const r: Inconsistencia[] = [];
  const add = (x: Inconsistencia) => r.push(x);
  const rec = new Map(s.fin.recebiveis.map((x) => [x.id, x]));

  // 1. Recebimento sem parcela/origem identificável
  for (const m of s.fin.movimentos) {
    if (m.tipo === "entrada" && m.categoria === "recebimento" && (!m.recebivelId || !rec.has(m.recebivelId))) {
      add({ id: `q:sem-origem:${m.id}`, tipo: "Recebimento sem origem", gravidade: "alta", refId: m.id, unidade: m.unidade, descricao: `${brl(m.valorCents)} em ${dma(m.data)} (${m.descricao}) não está ligado a nenhuma parcela.`, sugestao: "Estorne e lance de novo pela parcela do aluno." });
    }
  }
  // 2. Parcela com mais pago que o valor (saldo negativo)
  for (const p of s.fin.recebiveis) {
    if (p.pagoCents > p.valorCents) add({ id: `q:pago-a-mais:${p.id}`, tipo: "Parcela paga a mais", gravidade: "alta", refId: p.id, alunoId: p.alunoId, unidade: p.unidade, descricao: `${p.descricao}: valor ${brl(p.valorCents)}, pago ${brl(p.pagoCents)}.`, sugestao: "Confira os recebimentos dessa parcela; estorne o que estiver em dobro." });
  }
  // 3. Recebimento possivelmente duplicado (mesma parcela, valor, dia e conta)
  const vistos = new Map<string, string>();
  for (const m of s.fin.movimentos) {
    if (m.tipo !== "entrada" || m.rejeitado || !m.recebivelId) continue;
    const estornado = s.fin.movimentos.some((x) => x.estornoDe === m.id);
    if (estornado) continue;
    const chave = `${m.recebivelId}|${m.valorCents}|${m.data}|${m.contaDestinoId}`;
    const outro = vistos.get(chave);
    if (outro) add({ id: `q:duplicado:${m.id}`, tipo: "Recebimento possivelmente duplicado", gravidade: "media", refId: m.id, unidade: m.unidade, alunoId: rec.get(m.recebivelId)?.alunoId, descricao: `${brl(m.valorCents)} lançado duas vezes na mesma parcela, no mesmo dia e conta (${outro} e ${m.id}).`, sugestao: "Se foi engano, estorne um deles." });
    else vistos.set(chave, m.id);
  }
  // 4. Aula que já passou sem presença ou falta (há mais de 2 dias)
  const limiteAula = addDays(hoje, -2);
  for (const a of s.agenda.aulas) {
    if (a.status === "agendada" && a.data < limiteAula) add({ id: `q:aula-sem-presenca:${a.id}`, tipo: "Aula sem presença", gravidade: "media", refId: a.id, alunoId: a.alunoId, descricao: `Aula de ${dma(a.data)} às ${a.hora} continua como agendada.`, sugestao: "Lance presença ou falta (o instrutor faz em Meu dia; a atendente pela grade)." });
  }
  // 5. Exame que já passou sem resultado
  for (const e of s.agenda.exames) {
    if (e.status === "marcado" && e.data < hoje) add({ id: `q:exame-sem-resultado:${e.id}`, tipo: "Exame sem resultado", gravidade: "media", refId: e.id, alunoId: e.alunoId, descricao: `Exame ${e.tipo} de ${dma(e.data)} sem resultado lançado.`, sugestao: "Lance Apto, Inapto ou Ausente em Exames → Resultados." });
  }
  // 6. Abastecimento com quilometragem incoerente (zero ou menor que um registro anterior do mesmo veículo)
  const porVeiculo = new Map<string, NonNullable<State["frota"]["abastecimentos"]>>();
  for (const x of s.frota.abastecimentos ?? []) porVeiculo.set(x.veiculoId, [...(porVeiculo.get(x.veiculoId) ?? []), x]);
  for (const [vid, lista] of porVeiculo) {
    const ord = [...lista].sort((a, b) => (a.data + a.id).localeCompare(b.data + b.id));
    let maior = 0;
    for (const x of ord) {
      if (!x.km || x.km <= 0) add({ id: `q:km-zero:${x.id}`, tipo: "Abastecimento sem KM", gravidade: "baixa", refId: x.id, descricao: `Abastecimento de ${dma(x.data)} sem quilometragem válida.`, sugestao: "Sem KM não dá para calcular consumo; corrija o registro." });
      else if (x.km < maior) add({ id: `q:km-volta:${x.id}`, tipo: "Quilometragem voltou", gravidade: "media", refId: x.id, descricao: `Abastecimento de ${dma(x.data)} com ${x.km.toLocaleString("pt-BR")} km, menor que um registro anterior (${maior.toLocaleString("pt-BR")} km) do veículo ${s.frota.veiculos.find((v) => v.id === vid)?.placa ?? vid}.`, sugestao: "Confira o KM digitado." });
      maior = Math.max(maior, x.km || 0);
    }
  }
  // 7. Venda sem responsável comercial válido
  for (const v of s.vendas) {
    if (!v.negociadorId || !s.funcionarios.some((f) => f.id === v.negociadorId)) add({ id: `q:venda-sem-responsavel:${v.id}`, tipo: "Venda sem responsável", gravidade: "alta", refId: v.id, alunoId: v.alunoId, unidade: v.unidade, descricao: `Venda de ${dma(v.criadaEm)} (${brl(v.comercialCents)}) sem negociador cadastrado.`, sugestao: "Defina a autoria em Autoria das vendas." });
    if (v.taxasCents > 0 && !s.fin.repasses.some((p) => p.vendaId === v.id)) add({ id: `q:taxa-sem-repasse:${v.id}`, tipo: "Taxa sem repasse", gravidade: "media", refId: v.id, alunoId: v.alunoId, unidade: v.unidade, descricao: `Venda com ${brl(v.taxasCents)} de taxas sem o repasse ao Detran registrado.`, sugestao: "Confira a venda: as taxas precisam virar repasse." });
  }
  // 8. Despesa sem categoria
  for (const c of s.fin.contasPagar) {
    if (!c.cancelada && !c.categoria?.trim()) add({ id: `q:despesa-sem-categoria:${c.id}`, tipo: "Despesa sem categoria", gravidade: "baixa", refId: c.id, unidade: c.unidade, descricao: `${c.descricao} (${brl(c.valorCents)}) sem categoria.`, sugestao: "Sem categoria ela fica fora dos relatórios de despesas." });
  }
  // 9. Registro sem unidade quando ela é obrigatória
  for (const v of s.vendas) if (!v.unidade?.trim()) add({ id: `q:sem-unidade:venda:${v.id}`, tipo: "Sem unidade", gravidade: "media", refId: v.id, alunoId: v.alunoId, descricao: `Venda de ${dma(v.criadaEm)} sem unidade.`, sugestao: "Sem unidade ela não aparece no filtro por unidade." });
  for (const p of s.fin.recebiveis) if (!p.unidade?.trim()) add({ id: `q:sem-unidade:parcela:${p.id}`, tipo: "Sem unidade", gravidade: "media", refId: p.id, alunoId: p.alunoId, descricao: `Parcela ${p.descricao} sem unidade.`, sugestao: "Sem unidade ela não aparece no filtro por unidade." });
  for (const c of s.fin.contasPagar) if (!c.unidade?.trim()) add({ id: `q:sem-unidade:pagar:${c.id}`, tipo: "Sem unidade", gravidade: "baixa", refId: c.id, descricao: `Conta a pagar ${c.descricao} sem unidade.`, sugestao: "Informe a unidade ou o centro de custo." });
  // 10. Caixa físico com saldo negativo (saiu mais do que entrou)
  for (const c of s.fin.contas) {
    if ((c.tipo === "caixa" || c.tipo === "cofre") && saldoConta(s, c.id, hoje) < 0) add({ id: `q:saldo-negativo:${c.id}`, tipo: "Saldo negativo", gravidade: "alta", refId: c.id, unidade: c.unidade, descricao: `${c.nome} está com saldo de ${brl(saldoConta(s, c.id, hoje))}. Dinheiro físico não pode ficar negativo.`, sugestao: "Confira as saídas e transferências dessa conta." });
  }
  // 11. Parcela ativa com saldo mas aluno sem cadastro
  for (const p of s.fin.recebiveis) {
    if (abertoRecebivel(p) > 0 && !s.alunos.some((a) => a.id === p.alunoId)) add({ id: `q:parcela-sem-aluno:${p.id}`, tipo: "Parcela sem aluno", gravidade: "alta", refId: p.id, unidade: p.unidade, descricao: `Parcela ${p.descricao} aponta para um aluno que não existe.`, sugestao: "Restaure o aluno ou cancele a parcela com justificativa." });
  }
  const ordem: Record<Gravidade, number> = { alta: 0, media: 1, baixa: 2 };
  return r.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade] || a.tipo.localeCompare(b.tipo));
}
