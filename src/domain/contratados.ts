// Itens contratados do aluno: remover/devolver crédito não usado e protocolo de entrega de material didático.
// A remoção ajusta só a QUANTIDADE do crédito; qualquer acerto de valor é feito na negociação do Caixa do aluno.
import { calcularOrcamento } from "./engine";
import { gerarFinanceiro } from "./finance";
import { itemDaLinha, nomeDaLinha } from "./linhas";
import type { Cambio, Resultado, ServicoCredito, State, Venda } from "./types";

const erro = (m: string): Resultado => ({ ok: false, erro: m });
const gerencia = (s: State, id: string) => { const f = s.funcionarios.find((x) => x.id === id && x.ativo); return !!f && (f.cargo === "gerente" || f.cargo === "gestor"); };

export function removerCredito(s: State, d: { vendaId: string; servico: ServicoCredito; categoria?: string; cambio?: Cambio; qtd: number; motivo: string; usuarioId: string; hoje: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Remover itens contratados exige gerente/gestor.");
  const c = s.fin.creditos.find((x) => x.vendaId === d.vendaId && x.servico === d.servico && x.categoria === d.categoria && x.cambio === d.cambio);
  if (!c) return erro("Crédito não encontrado.");
  if (!Number.isInteger(d.qtd) || d.qtd < 1) return erro("Informe a quantidade a remover.");
  const livre = c.contratado - c.utilizado;
  if (d.qtd > livre) return erro(livre <= 0 ? "Não há saldo sem uso para remover (tudo já foi usado)." : `Só dá para remover até ${livre} (o resto já foi usado).`);
  if (d.motivo.trim().length < 5) return erro("Informe o motivo da remoção.");
  const id = `CR${s.seq + 1}`;
  return {
    ok: true, id,
    state: {
      ...s, seq: s.seq + 1,
      fin: {
        ...s.fin,
        creditos: s.fin.creditos.map((x) => (x === c ? { ...x, contratado: x.contratado - d.qtd } : x)),
        creditosRemovidos: [...(s.fin.creditosRemovidos ?? []), { id, alunoId: c.alunoId, vendaId: d.vendaId, servico: d.servico, categoria: d.categoria, cambio: d.cambio, qtd: d.qtd, motivo: d.motivo.trim(), em: d.hoje, porId: d.usuarioId, devolvido: false }],
      },
    },
  };
}

/** Desfaz uma remoção: o crédito volta a ficar contratado. */
export function devolverCredito(s: State, removidoId: string, usuarioId: string): Resultado {
  if (!gerencia(s, usuarioId)) return erro("Devolver crédito exige gerente/gestor.");
  const r = (s.fin.creditosRemovidos ?? []).find((x) => x.id === removidoId);
  if (!r) return erro("Registro não encontrado.");
  if (r.devolvido) return erro("Este crédito já foi devolvido.");
  const c = s.fin.creditos.find((x) => x.vendaId === r.vendaId && x.servico === r.servico && x.categoria === r.categoria && x.cambio === r.cambio);
  if (!c) return erro("Crédito de origem não encontrado.");
  return {
    ok: true,
    state: { ...s, fin: { ...s.fin, creditos: s.fin.creditos.map((x) => (x === c ? { ...x, contratado: x.contratado + r.qtd } : x)), creditosRemovidos: (s.fin.creditosRemovidos ?? []).map((x) => (x.id === removidoId ? { ...x, devolvido: true } : x)) } },
  };
}

/** Protocolo de entrega de material didático (apostila etc.): quem entregou, quando e observação. */
export function registrarEntrega(s: State, d: { vendaId: string; itemId: string; entregue: boolean; usuarioId: string; hoje: string; hora: string; obs?: string }): Resultado {
  const v = s.vendas.find((x) => x.id === d.vendaId);
  if (!v || !v.itens.some((i) => i.itemId === d.itemId)) return erro("Item da compra não encontrado.");
  if (!s.funcionarios.some((f) => f.id === d.usuarioId && f.ativo)) return erro("Usuário inválido.");
  const antes = v.entregas?.[d.itemId];
  const nova = d.entregue
    ? { entregue: true, porId: antes?.entregue ? antes.porId : d.usuarioId, em: antes?.entregue ? antes.em : `${d.hoje} ${d.hora}`, obs: d.obs ?? antes?.obs }
    : { entregue: false, obs: d.obs ?? antes?.obs };
  return { ok: true, state: { ...s, vendas: s.vendas.map((x) => (x.id === d.vendaId ? { ...x, entregas: { ...(x.entregas ?? {}), [d.itemId]: nova } } : x)) } };
}

/**
 * Tira um item colocado por engano, enquanto a compra ainda não tem forma de pagamento (nenhuma cobrança nem dinheiro).
 * Valores, créditos e repasse da taxa são recalculados; tirando o último item, a compra é cancelada. Fica anotado na ficha.
 */
export function removerItemDaCompra(s: State, d: { vendaId: string; indice: number; usuarioId: string; hoje: string }): Resultado {
  const erro = (m: string): Resultado => ({ ok: false, erro: m });
  const v = s.vendas.find((x) => x.id === d.vendaId);
  if (!v) return erro("Compra não encontrada.");
  const quem = s.funcionarios.find((f) => f.id === d.usuarioId && f.ativo && f.cargo !== "instrutor");
  if (!quem) return erro("Usuário inválido.");
  if (!v.pagamentoPendente || s.fin.recebiveis.some((r) => r.vendaId === v.id)) return erro("Só dá para remover antes de definir o pagamento. Depois disso, fale com a gerência.");
  if (v.orcamentoId) return erro("Esta compra veio de uma proposta: os itens são os que o cliente aprovou.");
  const linha = v.itens[d.indice];
  if (!linha) return erro("Item não encontrado.");
  if (s.fin.creditos.some((c) => c.vendaId === v.id && (c.utilizado > 0 || c.conversaoId))) return erro("Há aula ou exame desta compra já usado: não dá para remover.");
  if (itemDaLinha(s, linha)?.grupo === "taxa" && s.fin.repasses.some((r) => r.vendaId === v.id && r.pago)) return erro("A taxa desta compra já foi repassada ao órgão.");
  const nome = nomeDaLinha(s, linha);
  let itens = v.itens.filter((_, i) => i !== d.indice);

  // a marcação de exame que ia junto com o bloco removido passa para um bloco que ficou
  const dados = linha.aula?.exames;
  if (dados) {
    for (const tipo of ["teorico", "pratico"] as const) {
      if (!dados[tipo]) continue;
      if (tipo === "teorico" && itens.some((l) => l.aula?.exames?.teorico)) continue;
      const alvo = itens.findIndex((l) => l.aula && l.aula.comercial === linha.aula!.comercial && (tipo === "teorico" || l.aula.categoria === linha.aula!.categoria));
      if (alvo >= 0) itens = itens.map((l, i) => (i === alvo ? { ...l, aula: { ...l.aula!, exames: { ...l.aula!.exames, [tipo]: dados[tipo] } } } : l));
    }
  }

  const contrato = v.matriculaId ? s.fin.contratos.find((c) => c.matriculaId === v.matriculaId) : undefined;
  const sobraPacote = itens.some((l) => itemDaLinha(s, l)?.grupo === "pacote");
  if (v.matriculaId && contrato?.assinatura === "assinado") return erro("O contrato desta compra já foi assinado: fale com a gerência.");
  const semMatricula = !!v.matriculaId && !sobraPacote; // sem pacote não há processo de habilitação
  const aluno = s.alunos.find((a) => a.id === v.alunoId);
  const anotar = (st: State, texto: string): State => ({ ...st, alunos: st.alunos.map((a) => (a.id === aluno?.id ? { ...a, anotacoes: [...(a.anotacoes ?? []), { em: d.hoje, texto, porId: d.usuarioId }] } : a)) });

  let st: State = {
    ...s,
    matriculas: semMatricula ? s.matriculas.filter((m) => m.id !== v.matriculaId) : s.matriculas,
    fin: { ...s.fin, creditos: s.fin.creditos.filter((c) => c.vendaId !== v.id), repasses: s.fin.repasses.filter((r) => r.vendaId !== v.id), contratos: semMatricula ? s.fin.contratos.filter((c) => c.matriculaId !== v.matriculaId) : s.fin.contratos },
  };
  if (itens.length === 0) return { ok: true, state: anotar({ ...st, vendas: st.vendas.filter((x) => x.id !== v.id) }, `Compra ${v.id} cancelada antes do pagamento (item removido: ${nome}).`) };

  const calc = calcularOrcamento(s, itens, v.descontoCents, 0, 1, "gestor");
  const nova: Venda = { ...v, itens, comercialCents: calc.comercialLiquido, taxasCents: calc.taxas, descontoCents: calc.desconto, ...(semMatricula ? { matriculaId: undefined, tipo: "venda_rapida" as const } : {}) };
  st = { ...st, vendas: st.vendas.map((x) => (x.id === v.id ? nova : x)), fin: { ...st.fin, contratos: st.fin.contratos.map((c) => (nova.matriculaId && c.matriculaId === nova.matriculaId ? { ...c, valorCents: nova.comercialCents } : c)) } };
  st = gerarFinanceiro(st, nova, { semRecebiveis: true }); // refaz os créditos e o repasse das taxas que ficaram
  return { ok: true, state: anotar(st, `Item removido da compra ${v.id} antes do pagamento: ${nome}.`) };
}
