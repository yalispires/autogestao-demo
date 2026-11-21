// Itens contratados do aluno: remover/devolver crédito não usado e protocolo de entrega de material didático.
// A remoção ajusta só a QUANTIDADE do crédito; qualquer acerto de valor é feito na negociação do Caixa do aluno.
import type { Cambio, Resultado, ServicoCredito, State } from "./types";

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
