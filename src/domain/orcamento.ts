// Orçamento direto: cadastra a pessoa (interessado no CRM) e o orçamento num passo só.
import { addLead, criarOrcamento, type DadosOrc } from "./engine";
import { cpfValido } from "./wizard";
import type { Lead, Resultado, State } from "./types";

const erro = (m: string): Resultado => ({ ok: false, erro: m });
const dig = (v: string) => v.replace(/\D/g, "");

export interface PessoaOrcamento {
  nome: string; /** Opcional no orçamento; passa a ser exigido na venda e na matrícula. */ cpf: string; email?: string; whatsapp: string; telefone?: string;
  categoria: string; unidade: string; origem: string; indicadoPor?: string; obs?: string;
  /** A pessoa já tem negociação aberta de outra categoria e esta é outra contratação. */ outraNegociacao?: boolean;
}

/**
 * Cria o orçamento a partir dos dados da pessoa. Se já existe interessado ativo com o mesmo WhatsApp, reaproveita (sem duplicar no CRM);
 * senão cadastra um novo. As observações entram no histórico do interessado. Devolve o id do orçamento.
 */
export function criarOrcamentoDireto(s: State, p: PessoaOrcamento, d: Omit<DadosOrc, "leadId">): Resultado {
  if (p.nome.trim().length < 3) return erro("Informe o nome do aluno.");
  if (dig(p.cpf) && !cpfValido(p.cpf)) return erro("CPF inválido (confira os 11 dígitos) ou deixe em branco.");
  if (p.email && !/^\S+@\S+\.\S+$/.test(p.email)) return erro("E-mail inválido.");
  if (dig(p.whatsapp).length < 10) return erro("Celular/WhatsApp inválido (com DDD).");
  if (!p.unidade) return erro("Selecione a unidade.");
  if (!p.origem) return erro("Selecione como a pessoa soube do CFC.");
  if (!d.validade || d.validade < d.hoje) return erro("A data de validade não pode estar no passado.");

  const exist = s.leads.find((l) => dig(l.whatsapp) === dig(p.whatsapp) && l.etapa !== "perdido" && l.etapa !== "convertido" && (!p.outraNegociacao || l.categoria === p.categoria));
  let st = s; let leadId: string;
  if (exist) {
    leadId = exist.id;
    st = { ...st, leads: st.leads.map((l) => (l.id === exist.id ? { ...l, cpf: dig(p.cpf) || l.cpf, email: p.email || l.email, telefone: p.telefone || l.telefone } : l)) };
  } else {
    const r = addLead(st, { nome: p.nome.trim(), whatsapp: p.whatsapp, categoria: p.categoria, unidade: p.unidade, origem: p.origem, indicadoPor: p.indicadoPor?.trim() || undefined, responsavelId: d.responsavelId, obs: "", outraNegociacao: p.outraNegociacao, hoje: d.hoje });
    if (!r.ok) return r;
    st = r.state; leadId = r.id!;
    st = { ...st, leads: st.leads.map((l) => (l.id === leadId ? { ...l, cpf: dig(p.cpf) || undefined, email: p.email || undefined, telefone: p.telefone || undefined } : l)) };
  }
  const nota = p.obs?.trim();
  if (nota) st = { ...st, leads: st.leads.map((l) => (l.id === leadId ? { ...l, obs: l.obs ? `${l.obs}\n${nota}` : nota, historico: [...l.historico, { em: d.hoje, texto: `Obs. do orçamento: ${nota}` }] } : l)) };
  return criarOrcamento(st, { ...d, leadId });
}

export const leadPorId = (s: State, id: string): Lead | undefined => s.leads.find((l) => l.id === id);
