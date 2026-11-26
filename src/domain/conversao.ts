// Conversão de aulas entre manual e automático (mesma categoria) e conferência de créditos antigos sem câmbio.
// Política inicial do protótipo: compara o valor líquido proporcional da compra original com o preço de hoje do destino.
// Diferença a pagar vira cobrança à parte (o destino só libera depois de paga). Diferença a favor do aluno NÃO é devolvida
// sozinha: vira pendência para a gerência analisar. Aulas usadas ou marcadas não se convertem.
import { brl } from "../lib/money";
import { liberadoPorPolitica, percentualParaCreditos } from "./finance";
import { nomeModalidade, precisaConferir, temCambio } from "./modalidades";
import { criarPendencia } from "./pendencias";
import { precificar } from "./precos";
import type { Cambio, ConversaoCredito, Credito, Resultado, State } from "./types";

const erro = (e: string): { ok: false; erro: string } => ({ ok: false, erro: e });
const gerencia = (s: State, id: string) => { const f = s.funcionarios.find((x) => x.id === id && x.ativo); return !!f && (f.cargo === "gestor" || f.cargo === "gerente"); };

export interface LinhaOrigem { vendaId: string; conversaoId?: string; categoria: string; cambio?: Cambio }
const mesmaLinha = (c: Credito, o: LinhaOrigem) => c.servico === "aula_pratica" && c.vendaId === o.vendaId && c.conversaoId === o.conversaoId && c.categoria === o.categoria && c.cambio === o.cambio;

/** Quantas aulas desta linha podem ser convertidas sem mexer no que foi usado ou está marcado. */
export function podeConverter(s: State, o: LinhaOrigem): number {
  const c = s.fin.creditos.find((x) => mesmaLinha(x, o));
  if (!c) return 0;
  const efetivo = c.contratado - (c.convertido ?? 0);
  const pct = percentualParaCreditos(s, c.vendaId);
  let n = efetivo - c.utilizado;
  // o que sobrar na origem precisa continuar cobrindo as aulas já usadas ou marcadas
  while (n > 0 && liberadoPorPolitica("aula_pratica", efetivo - n, pct) < c.utilizado) n--;
  return Math.max(0, n);
}

/** Valor líquido de cada aula na compra original (bloco montado: preço do bloco com o desconto da venda repartido). Sem bloco, o preço de tabela. */
function valorDeOrigem(s: State, o: LinhaOrigem, quantidade: number, unidade: string, hoje: string): number | null {
  const v = s.vendas.find((x) => x.id === o.vendaId);
  const bloco = v?.itens.find((l) => l.aula && l.aula.categoria === o.categoria && l.aula.cambio === o.cambio);
  if (v && bloco?.aula && !o.conversaoId) {
    const bruto = v.comercialCents + v.descontoCents;
    const liquido = bruto > 0 ? ((bloco.precoUnitCents ?? 0) * v.comercialCents) / bruto : 0;
    return Math.round((liquido * quantidade) / bloco.aula.quantidade);
  }
  return precificar(s, { categoria: o.categoria, cambio: o.cambio, comercial: "avulsa", quantidade, unidade, hoje })?.precoCents ?? null;
}

export function simularConversao(s: State, o: LinhaOrigem & { para: Cambio; quantidade: number; hoje: string; precoDestinoManualCents?: number }):
  { ok: true; disponivel: number; valorOrigemCents: number; valorDestinoCents: number; diferencaCents: number } | { ok: false; erro: string; semPreco?: boolean } {
  const c = s.fin.creditos.find((x) => mesmaLinha(x, o));
  if (!c) return erro("Crédito de origem não encontrado.");
  if (!temCambio(o.categoria) || !o.cambio || precisaConferir(c)) return erro("Este crédito não tem câmbio definido para converter.");
  if (o.para !== "manual" && o.para !== "automatico") return erro("Escolha o câmbio de destino.");
  if (o.para === o.cambio) return erro("O destino é igual à origem.");
  const disponivel = podeConverter(s, o);
  if (!Number.isInteger(o.quantidade) || o.quantidade < 1) return erro("Informe quantas aulas converter.");
  if (o.quantidade > disponivel) return erro(`Só dá para converter ${disponivel} aula(s). Aulas usadas ou marcadas não entram: desmarque ou remarque antes.`);
  const unidade = s.vendas.find((x) => x.id === o.vendaId)?.unidade ?? "";
  const origem = valorDeOrigem(s, o, o.quantidade, unidade, o.hoje);
  const destino = o.precoDestinoManualCents ?? precificar(s, { categoria: o.categoria, cambio: o.para, comercial: "avulsa", quantidade: o.quantidade, unidade, hoje: o.hoje })?.precoCents ?? null;
  if (origem === null) return erro("Não há preço de referência para a origem: cadastre a aula avulsa na tabela de preços.");
  if (destino === null) return { ok: false, erro: `Não há preço de ${nomeModalidade(o.categoria, o.para)} na tabela: informe o preço autorizado.`, semPreco: true };
  return { ok: true, disponivel, valorOrigemCents: origem, valorDestinoCents: destino, diferencaCents: destino - origem };
}

export function converterAulas(s: State, d: LinhaOrigem & { para: Cambio; quantidade: number; justificativa: string; usuarioId: string; hoje: string; precoDestinoManualCents?: number }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Converter aulas exige gerente ou gestor.");
  if (d.justificativa.trim().length < 5) return erro("Explique o motivo da conversão.");
  const sim = simularConversao(s, d);
  if (!sim.ok) return erro(sim.erro);
  const origem = s.fin.creditos.find((x) => mesmaLinha(x, d))!;
  const venda = s.vendas.find((x) => x.id === d.vendaId);
  let st: State = { ...s, seq: s.seq + 1 };
  const id = `CV${st.seq}`;
  let cobrancaId: string | undefined;
  if (sim.diferencaCents > 0) {
    st = { ...st, seq: st.seq + 1 };
    cobrancaId = `R${st.seq}`;
    st = { ...st, fin: { ...st.fin, recebiveis: [...st.fin.recebiveis, { id: cobrancaId, vendaId: d.vendaId, alunoId: origem.alunoId, unidade: venda?.unidade ?? "", descricao: `Diferença da conversão ${id}: ${d.quantidade} aula(s) para ${nomeModalidade(d.categoria, d.para)}`, valorCents: sim.diferencaCents, vencimento: d.hoje, meio: "pix", pagoCents: 0, extra: true }] } };
  }
  const destino: Credito = { alunoId: origem.alunoId, matriculaId: origem.matriculaId, vendaId: d.vendaId, servico: "aula_pratica", categoria: d.categoria, cambio: d.para, contratado: d.quantidade, utilizado: 0, estornado: 0, conversaoId: id, ...(cobrancaId ? { cobrancaId } : {}) };
  const registro: ConversaoCredito = { id, em: d.hoje, porId: d.usuarioId, alunoId: origem.alunoId, vendaId: d.vendaId, categoria: d.categoria, de: d.cambio, para: d.para, quantidade: d.quantidade, valorOrigemCents: sim.valorOrigemCents, valorDestinoCents: sim.valorDestinoCents, diferencaCents: sim.diferencaCents, ...(cobrancaId ? { cobrancaId } : {}), justificativa: d.justificativa.trim() };
  st = { ...st, fin: { ...st.fin, creditos: [...st.fin.creditos.map((c) => (mesmaLinha(c, d) ? { ...c, convertido: (c.convertido ?? 0) + d.quantidade } : c)), destino], conversoes: [...(st.fin.conversoes ?? []), registro] } };
  if (sim.diferencaCents < 0) {
    const aluno = st.alunos.find((a) => a.id === origem.alunoId);
    const p = criarPendencia(st, { titulo: `Analisar diferença a favor de ${aluno?.nome ?? "aluno"}: ${brl(-sim.diferencaCents)}`, descricao: `Conversão ${id}. Nada foi devolvido automaticamente.`, alunoId: origem.alunoId, unidade: venda?.unidade ?? "", responsavelId: d.usuarioId, prazo: d.hoje, prioridade: "media", usuarioId: d.usuarioId, hoje: d.hoje });
    if (!p.ok) return p;
    st = p.state;
  }
  return { ok: true, state: st, id };
}

/** A gerência diz o câmbio de um crédito antigo (registrado antes de o sistema separar manual e automático). */
export function definirCambioDoCredito(s: State, d: { vendaId: string; categoria?: string; categoriaNova: string; cambio?: Cambio; usuarioId: string; justificativa: string; hoje: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Conferir créditos antigos exige gerente ou gestor.");
  if (temCambio(d.categoriaNova) && !d.cambio) return erro("Selecione manual ou automático.");
  if (d.justificativa.trim().length < 5) return erro("Diga como isso foi conferido (contrato, combinado com o aluno...).");
  const alvo = s.fin.creditos.find((c) => c.vendaId === d.vendaId && c.categoria === d.categoria && precisaConferir(c));
  if (!alvo) return erro("Este crédito já foi conferido.");
  if (alvo.categoria && alvo.categoria !== d.categoriaNova) return erro("A categoria contratada não pode mudar na conferência.");
  const creditos = s.fin.creditos.map((c) => (c === alvo ? { ...c, categoria: d.categoriaNova, ...(temCambio(d.categoriaNova) ? { cambio: d.cambio } : {}) } : c));
  return { ok: true, state: { ...s, fin: { ...s.fin, creditos }, config: { ...s.config, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: `Crédito antigo da compra ${d.vendaId} conferido como ${nomeModalidade(d.categoriaNova, d.cambio)}: ${d.justificativa.trim()}` }] } } };
}

