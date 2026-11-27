import { matriculaEmAberto } from "./types";
import { fotografarLinha } from "./linhas";
import { errosDasLinhas } from "./precos";
import { itemDaLinha } from "./linhas";
import { gerarContrato, gerarFinanceiro } from "./finance";
import { barraDataPassada } from "./permissoes";
import { errosDeParcelamento, regraDeParcelamento } from "./meiosPagamento";
import type {
  Aluno, Cargo, NovoAluno, EtapaFunil, Lead, LinhaItem, Orcamento, OrcVersao, Pagamento, Resultado, State, TipoVenda, Venda,
} from "./types";

// ---- Políticas SIMULADAS (decisões pendentes no cap. 17: não são regras reais) ----
/** Desconto máximo (%) sem aprovação, por cargo. VALORES ILUSTRATIVOS. */
export const ALCADA_DESCONTO_PCT: Record<Cargo, number> = { atendente: 5, instrutor: 0, gerente: 15, gestor: 100 };
/** Comissão % ilustrativa por cargo sobre venda ATRIBUÍDA. Política real pendente. */
export const COMISSAO_PCT_SIMULADA: Record<Cargo, number> = { atendente: 2, instrutor: 5, gerente: 0, gestor: 0 };

const ok = (state: State, id?: string): Resultado => ({ ok: true, state, id });
const erro = (e: string): Resultado => ({ ok: false, erro: e });
const nextId = (s: State, p: string): [State, string] => [{ ...s, seq: s.seq + 1 }, `${p}${s.seq + 1}`];
const onlyDigits = (v: string) => v.replace(/\D/g, "");

// ---- Cálculo de orçamento (centavos inteiros) ----
export function calcularOrcamento(
  s: State, itens: LinhaItem[], descontoCents: number, entradaCents: number, parcelas: number, cargoAutor: Cargo,
  /** Preços gravados na proposta; item sem gravação usa o preço atual. */
  precos?: Record<string, number>,
) {
  let comercial = 0, taxas = 0;
  for (const l of itens) {
    const it = itemDaLinha(s, l);
    if (!it) continue;
    const v = (precos?.[l.itemId] ?? it.precoCents) * l.qtd; // it já traz o preço gravado na linha
    if (it.grupo === "taxa") taxas += v; else comercial += v;
  }
  const desconto = Math.min(Math.max(0, Math.round(descontoCents)), comercial); // desconto só incide no comercial
  const comercialLiquido = comercial - desconto;
  const total = comercialLiquido + taxas;
  const entrada = Math.min(Math.max(0, Math.round(entradaCents)), total);
  const restante = total - entrada;
  const n = Math.max(1, Math.floor(parcelas));
  const base = Math.floor(restante / n);
  const resto = restante - base * n; // centavos restantes vão para a 1ª parcela: soma sempre exata
  const valoresParcelas = Array.from({ length: n }, (_, i) => base + (i === 0 ? resto : 0));
  const limite = Math.floor((comercial * ALCADA_DESCONTO_PCT[cargoAutor]) / 100);
  return {
    comercial, taxas, desconto, comercialLiquido, total, entrada, restante,
    valoresParcelas: restante === 0 ? [] : valoresParcelas,
    precisaAprovacao: desconto > limite,
  };
}

// ---- CRM ----
export function addLead(s: State, d: Omit<Lead, "id" | "historico" | "etapa"> & { hoje: string; /** a pessoa já tem negociação aberta de OUTRA categoria/serviço */ outraNegociacao?: boolean }): Resultado {
  if (!d.nome.trim()) return erro("Informe o nome.");
  if (onlyDigits(d.whatsapp).length < 10) return erro("WhatsApp inválido.");
  if (s.config.indicadoPorObrigatorio && (d.origem === "Indicação" || d.origem === "Instrutor") && !d.indicadoPor?.trim()) return erro("Informe quem indicou (regra da empresa).");
  const dup = s.leads.find((l) => onlyDigits(l.whatsapp) === onlyDigits(d.whatsapp) && l.etapa !== "perdido" && l.etapa !== "convertido" && (!d.outraNegociacao || l.categoria === d.categoria));
  if (dup) return erro(`Já existe interessado ativo com este WhatsApp (${dup.nome}).`);
  const [s2, id] = nextId(s, "L");
  const { hoje, outraNegociacao: _, ...resto } = d;
  void _;
  return ok({ ...s2, leads: [...s2.leads, { ...resto, id, etapa: "novo", historico: [{ em: hoje, texto: "Interessado cadastrado" }] }] }, id);
}

export function moverLead(s: State, id: string, etapa: EtapaFunil, hoje: string): Resultado {
  const l = s.leads.find((x) => x.id === id);
  if (!l) return erro("Interessado não encontrado.");
  return ok({ ...s, leads: s.leads.map((x) => x.id === id ? { ...x, etapa, historico: [...x.historico, { em: hoje, texto: `Etapa: ${etapa}` }] } : x) });
}

// ---- Orçamentos ----
export interface DadosOrc {
  leadId: string; responsavelId: string; itens: LinhaItem[]; descontoCents: number;
  entradaCents: number; parcelas: number; validade: string; hoje: string; aprovadorId?: string; justificativa?: string;
}

function montarVersao(s: State, d: DadosOrc, n: number): { v?: OrcVersao; e?: string } {
  const resp = s.funcionarios.find((f) => f.id === d.responsavelId);
  if (!resp) return { e: "Responsável comercial inválido." };
  if (d.itens.length === 0 || d.itens.some((i) => i.qtd < 1)) return { e: "Selecione ao menos um item." };
  const c = calcularOrcamento(s, d.itens, d.descontoCents, d.entradaCents, d.parcelas, resp.cargo);
  const linhasErradas = errosDasLinhas(s, d.itens, { unidade: s.leads.find((l) => l.id === d.leadId)?.unidade, hoje: d.hoje });
  if (linhasErradas) return { e: linhasErradas };
  const precos = Object.fromEntries(d.itens.map((i) => [i.itemId, itemDaLinha(s, i)?.precoCents ?? 0]));
  let aprov;
  if (c.precisaAprovacao) {
    const ap = s.funcionarios.find((f) => f.id === d.aprovadorId);
    if (!ap || !ap.ativo || (ap.cargo !== "gerente" && ap.cargo !== "gestor")) return { e: "Desconto fora da alçada: exige aprovação de gerente/gestor." };
    const lim = Math.floor((c.comercial * ALCADA_DESCONTO_PCT[ap.cargo]) / 100);
    if (c.desconto > lim) return { e: "Desconto acima da alçada do aprovador." };
    if (!d.justificativa?.trim()) return { e: "Informe a justificativa da aprovação." };
    aprov = { porId: ap.id, em: d.hoje, justificativa: d.justificativa };
  }
  return { v: { n, itens: d.itens.map((i) => fotografarLinha(s, i, precos[i.itemId])), descontoCents: c.desconto, entradaCents: c.entrada, parcelas: Math.max(1, Math.floor(d.parcelas)), validade: d.validade, criadoEm: d.hoje, criadoPorId: d.responsavelId, aprovacaoDesconto: aprov, precos } };
}

export function criarOrcamento(s: State, d: DadosOrc): Resultado {
  if (!s.leads.find((l) => l.id === d.leadId)) return erro("Interessado não encontrado.");
  const { v, e } = montarVersao(s, d, 1);
  if (!v) return erro(e!);
  const [s2, id] = nextId(s, "O");
  const o: Orcamento = { id, leadId: d.leadId, responsavelId: d.responsavelId, status: "rascunho", versoes: [v] };
  const leads = s2.leads.map((l) => l.id === d.leadId && (l.etapa === "novo" || l.etapa === "em_atendimento") ?{ ...l, etapa: "orcamento" as EtapaFunil } : l);
  return ok({ ...s2, leads, orcamentos: [...s2.orcamentos, o] }, id);
}

/** Nova versão preserva as anteriores; volta a rascunho (precisa reenviar/aprovar). */
export function revisarOrcamento(s: State, orcId: string, d: DadosOrc): Resultado {
  const o = s.orcamentos.find((x) => x.id === orcId);
  if (!o) return erro("Orçamento não encontrado.");
  if (o.status === "convertido") return erro("Orçamento já convertido não pode ser revisado.");
  const { v, e } = montarVersao(s, { ...d, leadId: o.leadId, responsavelId: o.responsavelId }, o.versoes.length + 1);
  if (!v) return erro(e!);
  return ok({ ...s, orcamentos: s.orcamentos.map((x) => x.id === orcId ? { ...x, status: "rascunho", versoes: [...x.versoes, v] } : x) });
}

/** Só marcar como enviado após confirmação da atendente (envio por WhatsApp é manual). */
export function marcarEnviado(s: State, orcId: string, confirmado: boolean): Resultado {
  if (!confirmado) return erro("Confirme que a mensagem foi enviada pelo WhatsApp.");
  const o = s.orcamentos.find((x) => x.id === orcId);
  if (!o) return erro("Orçamento não encontrado.");
  if (o.status !== "rascunho") return erro("Só rascunhos podem ser marcados como enviados.");
  return ok({ ...s, orcamentos: s.orcamentos.map((x) => x.id === orcId ? { ...x, status: "enviado" } : x) });
}

export function aprovarOrcamento(s: State, orcId: string): Resultado {
  const o = s.orcamentos.find((x) => x.id === orcId);
  if (!o) return erro("Orçamento não encontrado.");
  if (o.status !== "enviado" && o.status !== "negociacao") return erro("Só orçamentos enviados podem ser aprovados pelo cliente.");
  return ok({ ...s, orcamentos: s.orcamentos.map((x) => x.id === orcId ? { ...x, status: "aprovado" } : x) });
}

export function mensagemWhatsApp(s: State, o: Orcamento): string {
  const lead = s.leads.find((l) => l.id === o.leadId)!;
  const v = o.versoes[o.versoes.length - 1];
  const resp = s.funcionarios.find((f) => f.id === o.responsavelId);
  const c = calcularOrcamento(s, v.itens, v.descontoCents, v.entradaCents, v.parcelas, resp?.cargo ?? "atendente");
  const fmt = (x: number) => (x / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const linhas = v.itens.map((l) => { const it = itemDaLinha(s, l)!; return `• ${l.qtd}x ${it.nome}`; });
  return [
    `Olá, ${lead.nome}! Segue seu orçamento:`, ...linhas,
    `Total: ${fmt(c.total)}${c.taxas ? ` (inclui ${fmt(c.taxas)} de taxas oficiais)` : ""}`,
    c.entrada ? `Entrada: ${fmt(c.entrada)}` : "",
    c.valoresParcelas.length ? `Restante: ${c.valoresParcelas.length}x (1ª de ${fmt(c.valoresParcelas[0])})` : "",
    `Válido até ${v.validade.split("-").reverse().join("/")}.`,
  ].filter(Boolean).join("\n");
}

// ---- Alunos / matrículas / vendas ----
/** Próximo ID permanente (AL-000001, AL-000002...). Sequencial, nunca reutilizado: baseia-se no maior já emitido. */
export function proximoCodigo(s: State): string {
  const maior = s.alunos.reduce((m, a) => Math.max(m, Number(a.codigo.replace(/\D/g, "")) || 0), 0);
  return `AL-${String(maior + 1).padStart(6, "0")}`;
}

export function acharOuCriarAluno(s: State, d: NovoAluno): { state: State; aluno: Aluno; criado: boolean } | { erro: string } {
  const cpf = onlyDigits(d.cpf);
  if (cpf.length !== 11) return { erro: "CPF deve ter 11 dígitos." };
  const ex = s.alunos.find((a) => a.cpf === cpf);
  if (ex) {
    // Identidade única: reaproveita o cadastro e só COMPLETA campos que estavam vazios (nunca sobrescreve).
    const aluno: Aluno = {
      ...ex, nascimento: ex.nascimento ?? d.nascimento, email: ex.email ?? d.email, endereco: ex.endereco ?? d.endereco,
      nomeMae: ex.nomeMae ?? d.nomeMae, nomePai: ex.nomePai ?? d.nomePai, nacionalidade: ex.nacionalidade ?? d.nacionalidade, naturalidade: ex.naturalidade ?? d.naturalidade,
    };
    return { state: { ...s, alunos: s.alunos.map((a) => a.id === ex.id ? aluno : a) }, aluno, criado: false };
  }
  const [s2, id] = nextId(s, "A");
  const aluno: Aluno = { ...d, cpf, id, codigo: proximoCodigo(s) }; // id e código sempre vêm do sistema, nunca de quem cadastra
  return { state: { ...s2, alunos: [...s2.alunos, aluno] }, aluno, criado: true };
}

export interface DadosVenda {
  tipo: TipoVenda; aluno: NovoAluno; itens: LinhaItem[]; descontoCents: number;
  negociadorId: string; participantesIds: string[]; operadorId: string; caixaId: string;
  categoria?: string; tipoProcesso?: string; hoje: string; unidade: string;
  orcamentoId?: string; aprovadorId?: string; justificativa?: string; pagamento?: Pagamento; precos?: Record<string, number>;
  /** Registra a compra sem definir o pagamento; ele é definido depois, no Caixa do aluno. */
  aguardarPagamento?: boolean;
  /** Identificador do envio na tela: repetir o envio devolve a venda já criada. */ chaveEnvio?: string;
}

/** Já existe matrícula ATIVA deste CPF na mesma categoria e tipo de processo? */
export function temMatriculaAtiva(s: State, cpf: string, categoria: string, tipoProcesso: string): boolean {
  const a = s.alunos.find((x) => x.cpf === onlyDigits(cpf));
  return !!a && s.matriculas.some((m) => m.alunoId === a.id && m.categoria === categoria && m.tipoProcesso === tipoProcesso && matriculaEmAberto(m));
}

export function registrarVenda(s: State, d: DadosVenda): Resultado {
  const repetida = d.chaveEnvio ? s.vendas.find((v) => v.chaveEnvio === d.chaveEnvio) : undefined;
  if (repetida) return ok(s, repetida.id);
  for (const id of [d.negociadorId, d.operadorId, d.caixaId, ...d.participantesIds]) {
    if (!s.funcionarios.find((f) => f.id === id)) return erro("Funcionário inválido na autoria.");
  }
  if (d.itens.length === 0) return erro("Selecione ao menos um item.");
  if (d.itens.some((i) => !Number.isInteger(i.qtd) || i.qtd < 1)) return erro("Quantidade inválida.");
  // proposta convertida mantém o que foi combinado; venda nova segue a tabela de hoje
  if (!d.orcamentoId) { const e = errosDasLinhas(s, d.itens, { unidade: d.unidade, hoje: d.hoje }); if (e) return erro(e); }
  const neg = s.funcionarios.find((f) => f.id === d.negociadorId)!;
  const c = calcularOrcamento(s, d.itens, d.descontoCents, 0, 1, neg.cargo, d.precos);
  // venda sem orçamento: escolher um gestor como vendedor não libera desconto para quem está registrando
  const passaDoOperador = !d.orcamentoId && c.desconto > Math.floor((c.comercial * ALCADA_DESCONTO_PCT[s.funcionarios.find((f) => f.id === d.operadorId)!.cargo]) / 100);
  if (c.precisaAprovacao || passaDoOperador) {
    const ap = s.funcionarios.find((f) => f.id === d.aprovadorId);
    if (!ap || !ap.ativo || (ap.cargo !== "gerente" && ap.cargo !== "gestor") || c.desconto > Math.floor((c.comercial * ALCADA_DESCONTO_PCT[ap.cargo]) / 100)) return erro("Desconto fora da alçada: exige aprovação.");
  }
  if (d.tipo === "matricula_completa" && (!d.categoria || !d.tipoProcesso)) return erro("Matrícula completa exige categoria e tipo de processo.");
  const limite = errosDeParcelamento(regraDeParcelamento(s, d.tipo === "matricula_completa" ? d.tipoProcesso : undefined), d.pagamento?.linhas ?? []);
  if (limite.length) return erro(limite[0]);
  for (const l of d.pagamento?.linhas ?? []) { const passado = barraDataPassada(s, d.operadorId, l.vencimento, d.hoje); if (passado) return erro(passado); }

  const r = acharOuCriarAluno(s, d.aluno);
  if ("erro" in r) return erro(r.erro);

  if (d.tipo === "matricula_completa") {
    const dup = r.state.matriculas.find((m) => m.alunoId === r.aluno.id && m.categoria === d.categoria && m.tipoProcesso === d.tipoProcesso && matriculaEmAberto(m));
    if (dup) return erro("Este aluno já possui matrícula ativa nesta categoria e tipo de processo.");
  }
  const [st0, vId] = nextId(r.state, "V");
  let st = st0; let mId: string | undefined;
  if (d.tipo === "matricula_completa") {
    [st, mId] = nextId(st, "M");
    st = { ...st, matriculas: [...st.matriculas, { id: mId, alunoId: r.aluno.id, categoria: d.categoria!, tipoProcesso: d.tipoProcesso!, status: d.aguardarPagamento && !d.pagamento && c.comercialLiquido + c.taxas > 0 ? "aguardando_pagamento" : "ativa", vendaId: vId }] };
  }
  const venda: Venda = {
    id: vId, alunoId: r.aluno.id, tipo: d.tipo, itens: d.itens.map((i) => fotografarLinha(s, i, d.precos?.[i.itemId])), comercialCents: c.comercialLiquido, taxasCents: c.taxas,
    descontoCents: c.desconto, negociadorId: d.negociadorId,
    participantesIds: [...new Set(d.participantesIds.filter((p) => p !== d.negociadorId))],
    operadorId: d.operadorId, caixaId: d.caixaId, orcamentoId: d.orcamentoId, matriculaId: mId, criadaEm: d.hoje, unidade: d.unidade, pagamento: d.pagamento, autoria: [],
    ...(d.aguardarPagamento && !d.pagamento ? { pagamentoPendente: true } : {}), ...(d.chaveEnvio ? { chaveEnvio: d.chaveEnvio } : {}),
  };
  st = gerarFinanceiro({ ...st, vendas: [...st.vendas, venda] }, venda, { semRecebiveis: !!venda.pagamentoPendente }); // recebíveis, repasse das taxas e créditos
  if (mId) st = gerarContrato(st, mId, d.hoje);
  return ok(st, vId);
}

/** Converte orçamento aprovado e válido em venda. Idempotente: nunca duplica. */
export function converterOrcamento(
  s: State, orcId: string,
  d: { aluno: NovoAluno; operadorId: string; caixaId: string; categoria?: string; tipoProcesso?: string; hoje: string; unidade: string; pagamento?: Pagamento; /** a forma de pagamento é definida em seguida, no mesmo fluxo da venda rápida */ aguardarPagamento?: boolean },
): Resultado {
  const o = s.orcamentos.find((x) => x.id === orcId);
  if (!o) return erro("Orçamento não encontrado.");
  if (o.status === "convertido" || o.vendaId) return erro("Orçamento já convertido em venda.");
  if (o.status !== "aprovado") return erro("Só orçamentos aprovados podem ser convertidos.");
  // uma oportunidade vira uma venda só (propostas alternativas incluídas)
  const origem = s.leads.find((l) => l.id === o.leadId);
  if (origem?.etapa === "convertido" || origem?.vendaId || s.orcamentos.some((x) => x.leadId === o.leadId && x.vendaId)) return erro("Esta oportunidade já virou venda.");
  if (origem?.desfecho || origem?.etapa === "perdido") return erro("A oportunidade está encerrada: reabra antes de converter.");
  const v = o.versoes[o.versoes.length - 1];
  if (v.validade < d.hoje) return erro("Orçamento vencido: revise com nova versão.");
  const resp = s.funcionarios.find((f) => f.id === o.responsavelId)!;
  const calc = calcularOrcamento(s, v.itens, v.descontoCents, 0, 1, resp.cargo, v.precos);
  if (calc.precisaAprovacao && !v.aprovacaoDesconto) return erro("Desconto sem aprovação registrada.");
  const tipo: TipoVenda = v.itens.some((l) => itemDaLinha(s, l)?.tipoVenda === "matricula_completa") ? "matricula_completa" : "venda_rapida";
  const r = registrarVenda(s, {
    tipo, aluno: d.aluno, itens: v.itens, descontoCents: v.descontoCents, negociadorId: o.responsavelId,
    participantesIds: origem?.participantesIds ?? [], operadorId: d.operadorId, caixaId: d.caixaId, categoria: d.categoria, tipoProcesso: d.tipoProcesso,
    hoje: d.hoje, unidade: d.unidade, orcamentoId: o.id, aprovadorId: v.aprovacaoDesconto?.porId, pagamento: d.pagamento, precos: v.precos, aguardarPagamento: d.aguardarPagamento,
  });
  if (!r.ok) return r;
  const vendaId = r.id!;
  const leadId = o.leadId;
  return ok({
    ...r.state,
    orcamentos: r.state.orcamentos.map((x) => x.id === orcId ? { ...x, status: "convertido", vendaId, atualizadoEm: d.hoje } : x),
    leads: r.state.leads.map((l) => l.id === leadId ? { ...l, etapa: "convertido", proximoContato: undefined, proximaAcao: undefined, historico: [...l.historico, { em: d.hoje, porId: d.operadorId, tipo: "venda" as const, orcId, texto: `Proposta ${orcId} convertida na venda ${vendaId}` }] } : l),
  }, vendaId);
}

/** Alterar autoria após conclusão: justificativa + aprovador (gerente/gestor) + trilha. */
export function alterarAutoria(s: State, vendaId: string, novoNegociadorId: string, justificativa: string, aprovadorId: string, hoje: string): Resultado {
  const v = s.vendas.find((x) => x.id === vendaId);
  if (!v) return erro("Venda não encontrada.");
  if (!justificativa.trim()) return erro("Justificativa obrigatória.");
  const ap = s.funcionarios.find((f) => f.id === aprovadorId);
  if (!ap || !ap.ativo || (ap.cargo !== "gerente" && ap.cargo !== "gestor")) return erro("Aprovação de gerente/gestor ativo obrigatória.");
  if (!s.funcionarios.find((f) => f.id === novoNegociadorId)) return erro("Novo negociador inválido.");
  if (novoNegociadorId === v.negociadorId) return erro("O negociador já é este funcionário.");
  return ok({
    ...s, vendas: s.vendas.map((x) => x.id === vendaId ? {
      ...x, negociadorId: novoNegociadorId, participantesIds: x.participantesIds.filter((p) => p !== novoNegociadorId),
      autoria: [...x.autoria, { em: hoje, deId: x.negociadorId, paraId: novoNegociadorId, justificativa, aprovadorId }],
    } : x),
  });
}

// ---- Relatórios ----
export interface LinhaComissao {
  funcionarioId: string; vendasAtribuidas: number; valorAtribuidoCents: number;
  matriculasRealizadas: number; recebimentosProcessadosCents: number; comissaoPrevistaCents: number; participacoes: number;
}

/** Visões SEPARADAS: atribuído ≠ matrícula realizada ≠ recebimento processado. Comissão é só PREVISTA e simulada. */
export function relatorioComercial(s: State, filtro: { unidade?: string; ativos?: "todos" | "ativos" | "inativos" } = {}): LinhaComissao[] {
  const vendas = s.vendas.filter((v) => !filtro.unidade || v.unidade === filtro.unidade);
  return s.funcionarios
    .filter((f) => filtro.ativos === "ativos" ? f.ativo : filtro.ativos === "inativos" ? !f.ativo : true)
    .map((f) => {
      const atrib = vendas.filter((v) => v.negociadorId === f.id);
      const valor = atrib.reduce((a, v) => a + v.comercialCents, 0);
      return {
        funcionarioId: f.id, vendasAtribuidas: atrib.length, valorAtribuidoCents: valor,
        matriculasRealizadas: vendas.filter((v) => v.operadorId === f.id && v.tipo === "matricula_completa").length,
        recebimentosProcessadosCents: vendas.filter((v) => v.caixaId === f.id).reduce((a, v) => a + v.comercialCents + v.taxasCents, 0),
        comissaoPrevistaCents: Math.round((valor * COMISSAO_PCT_SIMULADA[f.cargo]) / 100),
        participacoes: vendas.filter((v) => v.participantesIds.includes(f.id)).length,
      };
    });
}

/** Edita o cadastro. ID, código e CPF NÃO mudam por aqui (correção de CPF exigirá aprovação — Fase 6). */
export type DadosEditaveis = Partial<Omit<Aluno, "id" | "codigo" | "cpf">>;
export function atualizarAluno(s: State, alunoId: string, patch: DadosEditaveis): Resultado {
  const a = s.alunos.find((x) => x.id === alunoId);
  if (!a) return erro("Aluno não encontrado.");
  const { nome, telefone, email } = { ...a, ...patch };
  if (nome.trim().length < 3) return erro("Informe o nome completo.");
  if (onlyDigits(telefone).length < 10) return erro("Telefone inválido (com DDD).");
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return erro("E-mail inválido.");
  const seguro = { ...patch } as Record<string, unknown>;
  delete seguro.id; delete seguro.codigo; delete seguro.cpf; // blindagem: mesmo que alguém envie, não altera
  return ok({ ...s, alunos: s.alunos.map((x) => x.id === alunoId ? { ...x, ...seguro, id: x.id, codigo: x.codigo, cpf: x.cpf } : x) });
}
