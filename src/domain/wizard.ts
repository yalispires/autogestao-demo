import type { Composicao } from "./composicao";
import { itemDaLinha } from "./linhas";
import { formatCpf, parseBrl } from "../lib/money";
import { ALCADA_DESCONTO_PCT, calcularOrcamento, converterOrcamento, registrarVenda, temMatriculaAtiva } from "./engine";
import { regraDeParcelamento } from "./meiosPagamento";
import { temPermissao } from "./permissoes";
import { errosDoPagamento, linhasDoPagamento, pagamentoDeLinhas, planoDoPagamento, type EstadoPagamento } from "./pagamentoEtapas";
import type { FormaPagamento, LinhaItem, Pagamento, Resultado, State } from "./types";
export type { LinhaRascunho } from "./pagamentoEtapas";

export const PASSOS = [
  { id: "pessoa", nome: "Dados pessoais" },
  { id: "endereco", nome: "Endereço" },
  { id: "processo", nome: "Processo" },
  { id: "pacote", nome: "Pacote e itens" },
  { id: "pagamento", nome: "Pagamento" },
  { id: "responsaveis", nome: "Responsáveis" },
  { id: "revisao", nome: "Revisão" },
] as const;
export type PassoId = (typeof PASSOS)[number]["id"];
/** Os passos da tela: o pagamento é feito depois, no Caixa do aluno. */
export const PASSOS_DA_TELA = PASSOS.filter((p) => p.id !== "pagamento");

export const FORMAS: { id: FormaPagamento; nome: string }[] = [
  { id: "dinheiro", nome: "Dinheiro" }, { id: "pix", nome: "Pix" }, { id: "cartao", nome: "Cartão" },
  { id: "boleto", nome: "Boleto" }, { id: "promissoria", nome: "Promissória" },
];

export interface Rascunho extends EstadoPagamento {
  /** Escolhas do montador; os itens saem daqui a cada tela. Matrícula vinda de proposta não usa. */ composicao?: Composicao;
  leadId?: string; orcamentoId?: string; unidade: string;
  nome: string; cpf: string; nascimento: string; telefone: string; email: string;
  nomeMae: string; nomePai: string; nacionalidade: string; naturalEstado: string; naturalCidade: string;
  cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string;
  categoria: string; tipoProcesso: string;
  itens: LinhaItem[]; desconto: string;
  negociadorId: string; operadorId: string; caixaId: string; aprovadorId: string;
}

export const novoRascunho = (): Rascunho => ({
  unidade: "", nome: "", cpf: "", nascimento: "", telefone: "", email: "",
  nomeMae: "", nomePai: "", nacionalidade: "Brasileira", naturalEstado: "", naturalCidade: "",
  cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "",
  categoria: "B", tipoProcesso: "Primeira habilitação", itens: [], desconto: "",
  temEntrada: "", entrada: "", entradaForma: "", entradaModo: "", restante: [],
  negociadorId: "F3", operadorId: "F3", caixaId: "F3", aprovadorId: "",
});

export function rascunhoDeLead(s: State, leadId: string): Rascunho {
  const l = s.leads.find((x) => x.id === leadId);
  const r = novoRascunho();
  if (!l) return r;
  return { ...r, leadId, nome: l.nome, cpf: l.cpf ? formatCpf(l.cpf) : "", email: l.email ?? "", telefone: l.whatsapp, categoria: l.categoria, unidade: l.unidade, negociadorId: l.responsavelId };
}

export function rascunhoDeOrcamento(s: State, orcId: string): Rascunho {
  const o = s.orcamentos.find((x) => x.id === orcId);
  if (!o) return novoRascunho();
  const v = o.versoes[o.versoes.length - 1];
  const base = rascunhoDeLead(s, o.leadId);
  // pessoa que já é aluna: o que o cadastro dela já tem não é pedido de novo
  const a = s.alunos.find((x) => base.cpf && x.cpf.replace(/\D/g, "") === base.cpf.replace(/\D/g, ""));
  const doAluno: Partial<Rascunho> = a ? {
    nome: a.nome, nascimento: a.nascimento ?? "", email: a.email ?? base.email, nomeMae: a.nomeMae ?? "", nomePai: a.nomePai ?? "", nacionalidade: a.nacionalidade ?? base.nacionalidade,
    naturalEstado: a.naturalidade?.estado ?? "", naturalCidade: a.naturalidade?.cidade ?? "",
    ...(a.endereco ? { cep: a.endereco.cep, rua: a.endereco.rua, numero: a.endereco.numero, complemento: a.endereco.complemento ?? "", bairro: a.endereco.bairro, cidade: a.endereco.cidade, uf: a.endereco.uf } : {}),
  } : {};
  const cents = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");
  return {
    ...base, ...doAluno, orcamentoId: orcId, itens: v.itens, desconto: cents(v.descontoCents),
    // Do orçamento vêm só o valor da entrada e as parcelas previstas; a FORMA de pagamento é escolhida na matrícula.
    temEntrada: v.entradaCents > 0 ? "sim" : "nao", entrada: cents(v.entradaCents), entradaModo: v.entradaCents > 0 ? "outro" : "", parcelasOrcamento: v.parcelas, negociadorId: o.responsavelId,
  };
}

/** Valida CPF pelos dígitos verificadores. */
export function cpfValido(cpf: string): boolean {
  const d = cpf.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export function totais(s: State, r: Rascunho) {
  const cargo = s.funcionarios.find((f) => f.id === r.negociadorId)?.cargo ?? "atendente";
  const o = r.orcamentoId ? s.orcamentos.find((x) => x.id === r.orcamentoId) : undefined;
  const calc = calcularOrcamento(s, r.itens, parseBrl(r.desconto), 0, 1, cargo, o?.versoes[o.versoes.length - 1]?.precos);
  const operador = s.funcionarios.find((f) => f.id === r.operadorId)?.cargo ?? "atendente";
  return { ...calc, precisaAprovacao: calc.precisaAprovacao || (!r.orcamentoId && calc.desconto > Math.floor((calc.comercial * ALCADA_DESCONTO_PCT[operador]) / 100)) };
}

/** Quanto falta distribuir no pagamento (negativo = passou do total). */
export const planoPagamento = (s: State, r: Rascunho) => planoDoPagamento(totais(s, r).total, r);

/** O pagamento combinado, no formato guardado na venda (entrada + partes do restante). */
export const pagamentoDoRascunho = (r: Rascunho, hoje: string): Pagamento => pagamentoDeLinhas(linhasDoPagamento(r, hoje));

/** Lista de pendências do passo; vazio = pode avançar. */
/** Limites do pagamento deste rascunho (parcelas pelo tipo de processo; data passada só com permissão). */
export const regrasDoRascunho = (s: State, r: Rascunho, hoje: string) => ({ regra: regraDeParcelamento(s, r.tipoProcesso), minVenc: temPermissao(s, r.operadorId, "retroativo") ? undefined : hoje });

export interface OpcoesDaMatricula { /** o pagamento fica para o Caixa do aluno */ pagarNoCaixa?: boolean }
export function validarPasso(s: State, passo: PassoId, r: Rascunho, hoje: string, o: OpcoesDaMatricula = {}): string[] {
  const e: string[] = [];
  const dig = (v: string) => v.replace(/\D/g, "");
  switch (passo) {
    case "pessoa":
      if (r.nome.trim().length < 3) e.push("Informe o nome completo.");
      if (!cpfValido(r.cpf)) e.push("CPF inválido (confira os 11 dígitos).");
      if (!r.nascimento) e.push("Informe a data de nascimento.");
      else if (r.nascimento > hoje) e.push("Data de nascimento não pode ser futura.");
      if (dig(r.telefone).length < 10) e.push("Telefone/WhatsApp inválido (com DDD).");
      if (!r.email.trim()) e.push("Informe o e-mail.");
      else if (!/^\S+@\S+\.\S+$/.test(r.email)) e.push("E-mail inválido.");
      if (r.nomeMae.trim().length < 3) e.push("Informe o nome da mãe.");
      if (!r.nacionalidade.trim()) e.push("Informe a nacionalidade.");
      if (!r.naturalEstado) e.push("Escolha o estado da naturalidade.");
      else if (!r.naturalCidade.trim()) e.push("Escolha a cidade da naturalidade.");
      break;
    case "endereco":
      if (dig(r.cep).length !== 8) e.push("CEP deve ter 8 dígitos.");
      if (!r.rua.trim()) e.push("Informe a rua.");
      if (!r.numero.trim()) e.push("Informe o número (ou S/N).");
      if (!r.bairro.trim()) e.push("Informe o bairro.");
      if (!r.cidade.trim()) e.push("Informe a cidade.");
      if (!/^[A-Za-z]{2}$/.test(r.uf)) e.push("UF com 2 letras.");
      break;
    case "processo":
      if (!r.unidade) e.push("Escolha a unidade.");
      if (!r.categoria.trim()) e.push("Informe a categoria.");
      if (!r.tipoProcesso.trim()) e.push("Informe o tipo de processo.");
      if (cpfValido(r.cpf) && temMatriculaAtiva(s, r.cpf, r.categoria, r.tipoProcesso)) e.push("Este aluno já tem matrícula ATIVA nesta categoria e tipo de processo.");
      break;
    case "pacote": {
      if (r.itens.length === 0) e.push("Selecione ao menos um item.");
      if (!r.itens.some((l) => itemDaLinha(s, l)?.grupo === "pacote")) e.push("Matrícula completa exige um pacote.");
      const c = totais(s, r);
      if (c.precisaAprovacao) {
        const ap = s.funcionarios.find((f) => f.id === r.aprovadorId);
        if (!r.orcamentoId && (!ap || (ap.cargo !== "gerente" && ap.cargo !== "gestor"))) e.push(`Desconto acima da alçada (${ALCADA_DESCONTO_PCT.atendente}% p/ atendente): escolha um aprovador gerente/gestor.`);
      }
      break;
    }
    case "pagamento":
      e.push(...errosDoPagamento(totais(s, r).total, r, regrasDoRascunho(s, r, hoje)));
      break;
    case "responsaveis":
      for (const [k, nome] of [["negociadorId", "negociador"], ["operadorId", "operador"], ["caixaId", "caixa"]] as const) {
        const f = s.funcionarios.find((x) => x.id === r[k]);
        if (!f || !f.ativo) e.push(`Selecione o ${nome} (funcionário ativo).`);
      }
      break;
    case "revisao":
      for (const p of o.pagarNoCaixa ? PASSOS_DA_TELA.slice(0, -1) : PASSOS.slice(0, -1)) e.push(...validarPasso(s, p.id, r, hoje).map((m) => `${p.nome}: ${m}`));
      break;
  }
  return e;
}

/** Conclui o roteiro: cria aluno (ou reaproveita), matrícula e venda; converte orçamento se houver. Idempotente via regras do engine. */
export function finalizarMatricula(s: State, r: Rascunho, hoje: string, o: OpcoesDaMatricula = {}): Resultado {
  const erros = validarPasso(s, "revisao", r, hoje, o);
  if (erros.length) return { ok: false, erro: erros[0] };
  const aluno = {
    nome: r.nome.trim(), cpf: r.cpf, telefone: r.telefone, unidade: r.unidade, nascimento: r.nascimento, email: r.email || undefined,
    nomeMae: r.nomeMae.trim() || undefined, nomePai: r.nomePai.trim() || undefined, nacionalidade: r.nacionalidade || undefined,
    naturalidade: r.naturalEstado ? { estado: r.naturalEstado, cidade: r.naturalCidade } : undefined,
    endereco: { cep: r.cep.replace(/\D/g, ""), rua: r.rua, numero: r.numero, complemento: r.complemento || undefined, bairro: r.bairro, cidade: r.cidade, uf: r.uf.toUpperCase() },
  };
  const pagamento = o.pagarNoCaixa ? undefined : pagamentoDoRascunho(r, hoje);
  const condicao = o.pagarNoCaixa ? { aguardarPagamento: true } : { pagamento };
  if (r.orcamentoId) {
    return converterOrcamento(s, r.orcamentoId, { aluno, operadorId: r.operadorId, caixaId: r.caixaId, categoria: r.categoria, tipoProcesso: r.tipoProcesso, hoje, unidade: r.unidade, ...condicao });
  }
  const res = registrarVenda(s, {
    tipo: "matricula_completa", aluno, itens: r.itens, descontoCents: parseBrl(r.desconto), negociadorId: r.negociadorId,
    participantesIds: [], operadorId: r.operadorId, caixaId: r.caixaId, categoria: r.categoria, tipoProcesso: r.tipoProcesso,
    hoje, unidade: r.unidade, aprovadorId: r.aprovadorId || undefined, ...condicao,
  });
  if (res.ok && r.leadId) {
    return { ...res, state: { ...res.state, leads: res.state.leads.map((l) => l.id === r.leadId ? { ...l, etapa: "convertido", vendaId: res.id, proximoContato: undefined, proximaAcao: undefined, desfecho: undefined, historico: [...l.historico, { em: hoje, porId: r.operadorId, tipo: "venda" as const, texto: `Venda ${res.id} registrada` }] } : l) } };
  }
  return res;
}
