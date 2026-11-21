import { brl, formatCpf, parseBrl } from "../lib/money";
import { ALCADA_DESCONTO_PCT, calcularOrcamento, converterOrcamento, registrarVenda, temMatriculaAtiva } from "./engine";
import type { FormaPagamento, LinhaItem, LinhaPagamento, Pagamento, Resultado, State } from "./types";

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

export const FORMAS: { id: FormaPagamento; nome: string }[] = [
  { id: "dinheiro", nome: "Dinheiro" }, { id: "pix", nome: "Pix" }, { id: "cartao", nome: "Cartão" },
  { id: "boleto", nome: "Boleto" }, { id: "promissoria", nome: "Promissória" },
];

/** Uma parte do restante a pagar (a forma só é escolhida pela pessoa: nada vem preenchido). */
export interface LinhaRascunho { id: number; forma: FormaPagamento | ""; valor: string; parcelas: string; venc: string }

export interface Rascunho {
  leadId?: string; orcamentoId?: string; unidade: string;
  nome: string; cpf: string; nascimento: string; telefone: string; email: string;
  nomeMae: string; nomePai: string; nacionalidade: string; naturalEstado: string; naturalCidade: string;
  cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string;
  categoria: string; tipoProcesso: string;
  itens: LinhaItem[]; desconto: string;
  /** "" = ainda não respondeu. */
  temEntrada: "sim" | "nao" | ""; entrada: string; entradaForma: FormaPagamento | "";
  restante: LinhaRascunho[];
  /** Parcelas previstas no orçamento de origem (só sugestão para a 1ª parte do restante). */
  parcelasOrcamento?: number;
  negociadorId: string; operadorId: string; caixaId: string; aprovadorId: string;
}

export const novoRascunho = (): Rascunho => ({
  unidade: "", nome: "", cpf: "", nascimento: "", telefone: "", email: "",
  nomeMae: "", nomePai: "", nacionalidade: "Brasileira", naturalEstado: "", naturalCidade: "",
  cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "",
  categoria: "B", tipoProcesso: "Primeira habilitação", itens: [], desconto: "",
  temEntrada: "", entrada: "", entradaForma: "", restante: [],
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
  const cents = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");
  return {
    ...rascunhoDeLead(s, o.leadId), orcamentoId: orcId, itens: v.itens, desconto: cents(v.descontoCents),
    // Do orçamento vêm só o valor da entrada e as parcelas previstas; a FORMA de pagamento é escolhida na matrícula.
    temEntrada: v.entradaCents > 0 ? "sim" : "nao", entrada: cents(v.entradaCents), parcelasOrcamento: v.parcelas, negociadorId: o.responsavelId,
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
  return calcularOrcamento(s, r.itens, parseBrl(r.desconto), 0, 1, cargo);
}

/** Quanto falta distribuir no pagamento (negativo = passou do total). */
export function planoPagamento(s: State, r: Rascunho) {
  const total = totais(s, r).total;
  const entrada = r.temEntrada === "sim" ? Math.max(0, parseBrl(r.entrada)) : 0;
  const restanteTotal = Math.max(0, total - entrada);
  const alocado = r.restante.reduce((a, l) => a + Math.max(0, parseBrl(l.valor)), 0);
  return { total, entrada, restanteTotal, alocado, falta: total - entrada - alocado };
}

const clampParcelas = (p: string) => Math.max(1, Math.min(36, Math.floor(Number(p) || 1)));
/** O pagamento combinado, no formato guardado na venda (entrada + partes do restante). */
export function pagamentoDoRascunho(r: Rascunho, hoje: string, entradaCents: number): Pagamento {
  const linhas: LinhaPagamento[] = [];
  if (r.temEntrada === "sim" && entradaCents > 0 && r.entradaForma) linhas.push({ forma: r.entradaForma, valorCents: entradaCents, parcelas: 1, vencimento: hoje, entrada: true });
  for (const l of r.restante) if (l.forma) linhas.push({ forma: l.forma, valorCents: parseBrl(l.valor), parcelas: clampParcelas(l.parcelas), vencimento: l.venc });
  const ent = linhas.filter((l) => l.entrada), resto = linhas.filter((l) => !l.entrada);
  return {
    entradaCents: ent.reduce((a, l) => a + l.valorCents, 0), entradaForma: ent[0]?.forma ?? "dinheiro",
    parcelas: resto.reduce((a, l) => a + l.parcelas, 0) || 1, restanteForma: resto[0]?.forma ?? "dinheiro", linhas,
  };
}

/** Lista de pendências do passo; vazio = pode avançar. */
export function validarPasso(s: State, passo: PassoId, r: Rascunho, hoje: string): string[] {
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
      if (!r.itens.some((l) => s.catalogo.find((c) => c.id === l.itemId)?.grupo === "pacote")) e.push("Matrícula completa exige um pacote.");
      const c = totais(s, r);
      if (c.precisaAprovacao) {
        const ap = s.funcionarios.find((f) => f.id === r.aprovadorId);
        if (!r.orcamentoId && (!ap || (ap.cargo !== "gerente" && ap.cargo !== "gestor"))) e.push(`Desconto acima da alçada (${ALCADA_DESCONTO_PCT.atendente}% p/ atendente): escolha um aprovador gerente/gestor.`);
      }
      break;
    }
    case "pagamento": {
      const p = planoPagamento(s, r);
      if (p.total <= 0) { e.push("Total zerado: revise o pacote."); break; }
      if (r.temEntrada === "") { e.push("Diga se haverá entrada."); break; }
      if (r.temEntrada === "sim") {
        if (p.entrada <= 0) e.push("Informe o valor da entrada.");
        else if (p.entrada > p.total) e.push("A entrada não pode ser maior que o total.");
        if (!r.entradaForma) e.push("Escolha como a entrada será paga.");
      }
      r.restante.forEach((l, i) => {
        const n = `Pagamento ${i + 1}`;
        if (!l.forma) e.push(`${n}: escolha a forma de pagamento.`);
        if (parseBrl(l.valor) <= 0) e.push(`${n}: informe o valor.`);
        if (!Number.isInteger(Number(l.parcelas)) || Number(l.parcelas) < 1 || Number(l.parcelas) > 36) e.push(`${n}: parcelas de 1 a 36.`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(l.venc)) e.push(`${n}: informe a data do vencimento.`);
      });
      if (p.falta > 0) e.push(`Falta distribuir ${brl(p.falta)} do total.`);
      else if (p.falta < 0) e.push(`As formas de pagamento passam do total em ${brl(-p.falta)}.`);
      break;
    }
    case "responsaveis":
      for (const [k, nome] of [["negociadorId", "negociador"], ["operadorId", "operador"], ["caixaId", "caixa"]] as const) {
        const f = s.funcionarios.find((x) => x.id === r[k]);
        if (!f || !f.ativo) e.push(`Selecione o ${nome} (funcionário ativo).`);
      }
      break;
    case "revisao":
      for (const p of PASSOS.slice(0, -1)) e.push(...validarPasso(s, p.id, r, hoje).map((m) => `${p.nome}: ${m}`));
      break;
  }
  return e;
}

/** Conclui o roteiro: cria aluno (ou reaproveita), matrícula e venda; converte orçamento se houver. Idempotente via regras do engine. */
export function finalizarMatricula(s: State, r: Rascunho, hoje: string): Resultado {
  const erros = validarPasso(s, "revisao", r, hoje);
  if (erros.length) return { ok: false, erro: erros[0] };
  const aluno = {
    nome: r.nome.trim(), cpf: r.cpf, telefone: r.telefone, unidade: r.unidade, nascimento: r.nascimento, email: r.email || undefined,
    nomeMae: r.nomeMae.trim() || undefined, nomePai: r.nomePai.trim() || undefined, nacionalidade: r.nacionalidade || undefined,
    naturalidade: r.naturalEstado ? { estado: r.naturalEstado, cidade: r.naturalCidade } : undefined,
    endereco: { cep: r.cep.replace(/\D/g, ""), rua: r.rua, numero: r.numero, complemento: r.complemento || undefined, bairro: r.bairro, cidade: r.cidade, uf: r.uf.toUpperCase() },
  };
  const pagamento = pagamentoDoRascunho(r, hoje, planoPagamento(s, r).entrada);
  if (r.orcamentoId) {
    return converterOrcamento(s, r.orcamentoId, { aluno, operadorId: r.operadorId, caixaId: r.caixaId, categoria: r.categoria, tipoProcesso: r.tipoProcesso, hoje, unidade: r.unidade, pagamento });
  }
  const res = registrarVenda(s, {
    tipo: "matricula_completa", aluno, itens: r.itens, descontoCents: parseBrl(r.desconto), negociadorId: r.negociadorId,
    participantesIds: [], operadorId: r.operadorId, caixaId: r.caixaId, categoria: r.categoria, tipoProcesso: r.tipoProcesso,
    hoje, unidade: r.unidade, aprovadorId: r.aprovadorId || undefined, pagamento,
  });
  if (res.ok && r.leadId) {
    return { ...res, state: { ...res.state, leads: res.state.leads.map((l) => l.id === r.leadId ? { ...l, etapa: "convertido" } : l) } };
  }
  return res;
}
