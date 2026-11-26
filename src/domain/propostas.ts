// Central de Propostas: a ÚNICA fonte de verdade comercial.
// Pessoa = WhatsApp/CPF (e o aluno, quando existe). Oportunidade = o interessado (Lead). Proposta = Orçamento (com versões).
// A etapa da oportunidade é CALCULADA a partir das propostas, da venda vinculada e do desfecho; não existe um segundo status solto.
// Tarefas de retorno são calculadas a partir de `proximoContato` (central de pendências), por isso nunca se duplicam.
import { addDays } from "../lib/money";
import { barraDataPassada } from "./permissoes";
import { diaSemana } from "../lib/tempo";
import { addLead, aprovarOrcamento, calcularOrcamento, marcarEnviado, revisarOrcamento, type DadosOrc } from "./engine";
import { percentual, type Periodo } from "./indicadores";
import { diasAbertos } from "./painel";
import { unidadesPermitidas } from "./permissoes";
import type { Interacao, Lead, Orcamento, OrcVersao, RegrasComercial, Resultado, State, StatusOrc } from "./types";

const ok = (state: State, id?: string): Resultado => ({ ok: true, state, id });
const erro = (e: string): Resultado => ({ ok: false, erro: e });
const dig = (v: string) => v.replace(/\D/g, "");
const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
const dentro = (d: string | undefined, p: { de: string; ate: string }) => !!d && d.slice(0, 10) >= p.de && d.slice(0, 10) <= p.ate;
export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate.slice(0, 10)}T12:00:00Z`) - Date.parse(`${de.slice(0, 10)}T12:00:00Z`)) / 86400000);
const func = (s: State, id?: string) => s.funcionarios.find((f) => f.id === id && f.ativo);
const ehGerencia = (s: State, id: string) => { const f = func(s, id); return f?.cargo === "gestor" || f?.cargo === "gerente"; };
const dm = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

// ---------------- Nomes ----------------
export const NOME_STATUS: Record<StatusOrc, string> = { rascunho: "Rascunho", enviado: "Aguardando resposta", negociacao: "Em negociação", aprovado: "Aprovado", convertido: "Convertido", recusado: "Recusado", cancelado: "Cancelado", indefinido: "Necessita classificação" };
export type EtapaOp = "novo" | "em_atendimento" | "aguardando_proposta" | "aguardando_resposta" | "negociacao" | "aprovada" | "ganha" | "perdida" | "sem_resposta" | "arquivada";
export const NOME_ETAPA: Record<EtapaOp, string> = { novo: "Novo interessado", em_atendimento: "Em atendimento", aguardando_proposta: "Aguardando proposta", aguardando_resposta: "Aguardando resposta", negociacao: "Em negociação", aprovada: "Aprovada, falta converter", ganha: "Ganha", perdida: "Perdida", sem_resposta: "Sem resposta", arquivada: "Arquivada" };
export const ETAPAS_ENCERRADAS: EtapaOp[] = ["ganha", "perdida", "sem_resposta", "arquivada"];
export const CANAIS = ["WhatsApp", "Telefone", "Presencial", "Instagram", "E-mail", "Outro"];
export const RESULTADOS = [
  { id: "nao_respondeu", nome: "Não respondeu" }, { id: "interesse", nome: "Demonstrou interesse" }, { id: "nova_proposta", nome: "Solicitou nova proposta" },
  { id: "desconto", nome: "Solicitou desconto" }, { id: "avaliando", nome: "Está avaliando" }, { id: "novo_contato", nome: "Solicitou novo contato" },
  { id: "aprovou", nome: "Aprovou a proposta" }, { id: "recusou", nome: "Recusou a proposta" },
] as const;
export type ResultadoContato = (typeof RESULTADOS)[number]["id"];

// ---------------- Regras configuráveis ----------------
export const MOTIVOS_PADRAO = ["Preço acima do esperado", "Condições de pagamento", "Fechou com concorrente", "Desistiu da habilitação", "Horários incompatíveis", "Serviço indisponível", "Preferiu outra localização", "Adiou a contratação", "Outro motivo"];
export const REGRAS_PADRAO: RegrasComercial = { validadeDias: 3, retornoDias: [1, 3, 7], alertaVencimentoDias: 1, paradoDias: 7, motivosPerda: MOTIVOS_PADRAO, atendenteVe: "unidade" };
export const regrasComerciais = (s: State): RegrasComercial => ({ ...REGRAS_PADRAO, ...s.config.comercial });
export function definirRegrasComerciais(s: State, d: RegrasComercial, usuarioId: string, hoje: string): Resultado {
  if (!ehGerencia(s, usuarioId)) return erro("Só gestor ou gerente altera as regras comerciais.");
  const inteiro = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  if (!inteiro(d.validadeDias, 1, 365)) return erro("Validade padrão: de 1 a 365 dias.");
  if (d.retornoDias.length < 1 || d.retornoDias.length > 5 || d.retornoDias.some((n) => !inteiro(n, 1, 60))) return erro("Prazos de retorno: de 1 a 5 prazos, cada um de 1 a 60 dias úteis.");
  if (!inteiro(d.alertaVencimentoDias, 1, 30) || !inteiro(d.paradoDias, 1, 90)) return erro("Confira os dias de aviso (vencimento: 1 a 30; parado: 1 a 90).");
  const motivos = [...new Set(d.motivosPerda.map((m) => m.trim()).filter(Boolean))];
  if (motivos.length === 0) return erro("Cadastre ao menos um motivo de perda.");
  return ok({ ...s, config: { ...s.config, comercial: { ...d, motivosPerda: motivos }, alteracoes: [...s.config.alteracoes, { em: hoje, porId: usuarioId, texto: "Regras comerciais alteradas" }] } });
}

/** Soma dias úteis (respeita os dias de funcionamento da empresa). */
export function somarDiasUteis(s: State, de: string, n: number): string {
  const abertos = diasAbertos(s);
  let d = de, falta = n;
  for (let i = 0; falta > 0 && i < 400; i++) { d = addDays(d, 1); if (abertos.includes(diaSemana(d))) falta--; }
  return d;
}

// ---------------- Propostas e oportunidades ----------------
export const versaoVigente = (o: Orcamento): OrcVersao => o.versoes[o.versoes.length - 1];
const cargoDe = (s: State, id: string) => s.funcionarios.find((f) => f.id === id)?.cargo ?? "atendente";
/** Valores de uma versão, com os preços gravados nela (versões antigas sem gravação usam o preço atual do catálogo). */
export function valoresDaVersao(s: State, o: Orcamento, v: OrcVersao = versaoVigente(o)) {
  return calcularOrcamento(s, v.itens, v.descontoCents, v.entradaCents, v.parcelas, cargoDe(s, o.responsavelId), v.precos);
}
const indices = new WeakMap<Orcamento[], Map<string, Orcamento[]>>();
export function propostasDe(s: State, leadId: string): Orcamento[] {
  let m = indices.get(s.orcamentos);
  if (!m) { m = new Map(); for (const o of s.orcamentos) { const l = m.get(o.leadId); if (l) l.push(o); else m.set(o.leadId, [o]); } indices.set(s.orcamentos, m); }
  return m.get(leadId) ?? [];
}
const viva = (o: Orcamento) => o.status !== "recusado" && o.status !== "cancelado";
const ultimaData = (o: Orcamento) => o.atualizadoEm ?? versaoVigente(o).criadoEm;

/**
 * A proposta que representa a oportunidade (uma só, para não somar versões nem alternativas):
 * convertida, senão aprovada, senão a viva mais avançada (negociação, enviada, rascunho) e, empatando, a mexida por último.
 */
export function propostaVigente(s: State, leadId: string): Orcamento | undefined {
  const l = propostasDe(s, leadId);
  const vivas = l.filter(viva);
  return l.find((o) => o.status === "convertido") ?? vivas.find((o) => o.status === "aprovado")
    ?? [...vivas].sort((a, b) => AVANCO[b.status] - AVANCO[a.status] || maisNova(a, b))[0] ?? [...l].sort(maisNova)[0];
}
const AVANCO: Record<StatusOrc, number> = { convertido: 5, aprovado: 4, negociacao: 3, enviado: 2, rascunho: 1, indefinido: 0, recusado: 0, cancelado: 0 };
const maisNova = (a: Orcamento, b: Orcamento) => ultimaData(b).localeCompare(ultimaData(a)) || b.id.localeCompare(a.id, "pt-BR", { numeric: true });

/** Venda que fechou a oportunidade (por proposta convertida ou matrícula direta do interessado). */
export function vendaDaOportunidade(s: State, l: Lead) {
  const ids = [...propostasDe(s, l.id).map((o) => o.vendaId), l.vendaId].filter(Boolean);
  return ids.length ? s.vendas.find((v) => ids.includes(v.id)) : undefined;
}

export function etapaDaOportunidade(s: State, l: Lead): EtapaOp {
  if (vendaDaOportunidade(s, l) || l.etapa === "convertido") return "ganha";
  if (l.desfecho) return l.desfecho.tipo;
  if (l.etapa === "perdido") return "perdida";
  const vivas = propostasDe(s, l.id).filter(viva);
  if (vivas.some((o) => o.status === "aprovado")) return "aprovada";
  if (vivas.some((o) => o.status === "negociacao")) return "negociacao";
  if (vivas.some((o) => o.status === "enviado")) return "aguardando_resposta";
  if (vivas.length > 0) return "aguardando_proposta";
  if (l.etapa === "novo") return "novo";
  return l.etapa === "orcamento" ? "aguardando_proposta" : "em_atendimento";
}
export const aberta = (e: EtapaOp) => !ETAPAS_ENCERRADAS.includes(e);

export type Validade = "vigente" | "proxima" | "vencida" | "sem";
export const NOME_VALIDADE: Record<Validade, string> = { vigente: "Vigente", proxima: "Perto de vencer", vencida: "Vencida", sem: "Sem validade" };
export function validadeDe(s: State, v: OrcVersao | undefined, hoje: string): Validade {
  if (!v?.validade) return "sem";
  if (v.validade < hoje) return "vencida";
  return v.validade <= addDays(hoje, regrasComerciais(s).alertaVencimentoDias) ? "proxima" : "vigente";
}

export const criadaEm = (s: State, l: Lead) => l.historico[0]?.em ?? propostasDe(s, l.id)[0]?.versoes[0]?.criadoEm ?? "";
const EVENTOS_DE_CONTATO = ["contato"];
export const ultimoContatoDe = (l: Lead) => [...l.historico].reverse().find((h) => h.tipo && EVENTOS_DE_CONTATO.includes(h.tipo))?.em;

export interface Oportunidade {
  lead: Lead; etapa: EtapaOp; proposta?: Orcamento; criadaEm: string;
  /** Valor comercial (sem taxas) e total (com taxas) da proposta vigente. */
  comercialCents: number; totalCents: number; validade: Validade;
  ultimoContato?: string; ultimaMovimentacao: string; proximoContato?: string; atrasada: boolean; paraHoje: boolean;
  semProximaAcao: boolean; semResponsavel: boolean; responsavelId: string; acompanhaId: string; parada: boolean;
}
export function oportunidade(s: State, lead: Lead, hoje: string): Oportunidade {
  const etapa = etapaDaOportunidade(s, lead);
  const proposta = propostaVigente(s, lead.id);
  const c = proposta ? valoresDaVersao(s, proposta) : undefined;
  const viva_ = aberta(etapa);
  const prox = viva_ ? lead.proximoContato : undefined;
  const mov = [lead.historico.at(-1)?.em, proposta ? ultimaData(proposta) : undefined].filter(Boolean).sort().at(-1) ?? "";
  const acompanhaId = lead.acompanhaPorId ?? lead.responsavelId;
  return {
    lead, etapa, proposta, criadaEm: criadaEm(s, lead), comercialCents: c?.comercialLiquido ?? 0, totalCents: c?.total ?? 0,
    validade: validadeDe(s, proposta && versaoVigente(proposta), hoje), ultimoContato: ultimoContatoDe(lead), ultimaMovimentacao: mov,
    proximoContato: prox, atrasada: !!prox && prox < hoje, paraHoje: prox === hoje,
    semProximaAcao: viva_ && !prox && !lead.semAcompanhamento, semResponsavel: viva_ && !func(s, acompanhaId),
    responsavelId: lead.responsavelId, acompanhaId, parada: viva_ && !!mov && diasEntre(mov, hoje) >= regrasComerciais(s).paradoDias,
  };
}

/** Quem pode ver a oportunidade: gestor vê tudo; as unidades restritas valem para todos; a atendente vê as suas e, conforme a regra, as da unidade dela. */
export function podeVer(s: State, usuarioId: string, l: Lead): boolean {
  const f = func(s, usuarioId);
  if (!f || f.cargo === "instrutor") return false;
  if (f.cargo === "gestor") return true;
  const minha = l.responsavelId === f.id || l.acompanhaPorId === f.id;
  const unidades = unidadesPermitidas(s, f.id);
  if (unidades && !unidades.includes(l.unidade)) return false;
  if (f.cargo === "gerente") return true;
  return minha || (regrasComerciais(s).atendenteVe === "unidade" && l.unidade === f.unidade);
}
export const oportunidadesVisiveis = (s: State, usuarioId: string, hoje: string) => s.leads.filter((l) => podeVer(s, usuarioId, l)).map((l) => oportunidade(s, l, hoje));

// ---------------- Gravação (com histórico) ----------------
const evento = (e: Interacao): Interacao => e;
function comEvento(s: State, leadId: string, e: Interacao, patch: Partial<Lead> = {}): State {
  return { ...s, leads: s.leads.map((l) => (l.id === leadId ? { ...l, ...patch, historico: [...l.historico, e] } : l)) };
}
const comOrc = (s: State, orcId: string, patch: Partial<Orcamento>): State => ({ ...s, orcamentos: s.orcamentos.map((o) => (o.id === orcId ? { ...o, ...patch } : o)) });

function carregar(s: State, orcId: string, usuarioId: string) {
  const o = s.orcamentos.find((x) => x.id === orcId);
  const l = o && s.leads.find((x) => x.id === o.leadId);
  if (!o || !l) return "Proposta não encontrada.";
  if (!podeVer(s, usuarioId, l)) return "Você não tem acesso a esta oportunidade.";
  return { o, l };
}
function carregarLead(s: State, leadId: string, usuarioId: string) {
  const l = s.leads.find((x) => x.id === leadId);
  if (!l) return "Oportunidade não encontrada.";
  if (!podeVer(s, usuarioId, l)) return "Você não tem acesso a esta oportunidade.";
  return l;
}
const mudouStatus = (o: Orcamento, para: StatusOrc, porId: string, em: string, extra = ""): Interacao =>
  evento({ em, porId, tipo: "status", orcId: o.id, de: o.status, para, texto: `Proposta ${o.id}: ${NOME_STATUS[o.status]} → ${NOME_STATUS[para]}${extra}` });

/** Proposta mostrada ao cliente (o sistema não confirma entrega: a pessoa confirma que enviou). Já agenda o primeiro retorno. */
export function apresentarProposta(s: State, orcId: string, d: { usuarioId: string; hoje: string; confirmado: boolean }): Resultado {
  const c = carregar(s, orcId, d.usuarioId);
  if (typeof c === "string") return erro(c);
  if (!aberta(etapaDaOportunidade(s, c.l))) return erro("A oportunidade está encerrada: reabra antes.");
  const r = marcarEnviado(s, orcId, d.confirmado);
  if (!r.ok) return r;
  const futuro = c.l.proximoContato && c.l.proximoContato > d.hoje ? c.l.proximoContato : undefined;
  const prox = c.l.semAcompanhamento ? c.l.proximoContato : futuro ?? somarDiasUteis(s, d.hoje, regrasComerciais(s).retornoDias[0]);
  let st = comOrc(r.state, orcId, { apresentadoEm: d.hoje, atualizadoEm: d.hoje });
  st = comEvento(st, c.l.id, mudouStatus(c.o, "enviado", d.usuarioId, d.hoje, prox ? `. Retorno em ${dm(prox)}` : ""), { proximoContato: prox, proximaAcao: "Saber se avaliou a proposta", etapa: "aguardando" });
  return ok(st, orcId);
}

export function iniciarNegociacao(s: State, orcId: string, d: { usuarioId: string; hoje: string }): Resultado {
  const c = carregar(s, orcId, d.usuarioId);
  if (typeof c === "string") return erro(c);
  if (c.o.status !== "enviado") return erro("Só uma proposta aguardando resposta passa para negociação.");
  return ok(comEvento(comOrc(s, orcId, { status: "negociacao", atualizadoEm: d.hoje }), c.l.id, mudouStatus(c.o, "negociacao", d.usuarioId, d.hoje), { etapa: "negociacao" }), orcId);
}

/** Aceite do cliente. Não é venda: só cria a pendência de conversão. */
export function aprovarProposta(s: State, orcId: string, d: { usuarioId: string; hoje: string }): Resultado {
  const c = carregar(s, orcId, d.usuarioId);
  if (typeof c === "string") return erro(c);
  if (!aberta(etapaDaOportunidade(s, c.l))) return erro("A oportunidade está encerrada: reabra antes.");
  if (propostasDe(s, c.l.id).some((o) => o.id !== orcId && o.status === "aprovado")) return erro("Já existe outra proposta aprovada nesta oportunidade. Cancele ou revise a outra antes.");
  if (versaoVigente(c.o).validade < d.hoje) return erro("Proposta vencida: revalide os preços (nova versão) antes de aprovar.");
  const r = aprovarOrcamento(s, orcId);
  if (!r.ok) return r;
  const st = comEvento(comOrc(r.state, orcId, { atualizadoEm: d.hoje }), c.l.id, mudouStatus(c.o, "aprovado", d.usuarioId, d.hoje), { proximoContato: d.hoje, proximaAcao: "Converter em venda", etapa: "aguardando" });
  return ok(st, orcId);
}

export function cancelarProposta(s: State, orcId: string, d: { usuarioId: string; hoje: string; justificativa: string }): Resultado {
  const c = carregar(s, orcId, d.usuarioId);
  if (typeof c === "string") return erro(c);
  if (c.o.status === "convertido" || c.o.vendaId) return erro("Proposta convertida não pode ser cancelada.");
  if (c.o.status === "cancelado") return erro("Proposta já cancelada.");
  if (d.justificativa.trim().length < 5) return erro("Cancelar exige uma justificativa.");
  const st = comOrc(s, orcId, { status: "cancelado", atualizadoEm: d.hoje, encerramento: { motivo: d.justificativa.trim(), em: d.hoje, porId: d.usuarioId } });
  return ok(comEvento(st, c.l.id, mudouStatus(c.o, "cancelado", d.usuarioId, d.hoje, `: ${d.justificativa.trim()}`)), orcId);
}

/** Classifica um orçamento antigo sem situação conhecida (o sistema não adivinha). */
export function classificarProposta(s: State, orcId: string, status: "rascunho" | "enviado" | "negociacao" | "recusado", d: { usuarioId: string; hoje: string }): Resultado {
  const c = carregar(s, orcId, d.usuarioId);
  if (typeof c === "string") return erro(c);
  if (c.o.status !== "indefinido") return erro("Esta proposta já tem situação.");
  return ok(comEvento(comOrc(s, orcId, { status, atualizadoEm: d.hoje }), c.l.id, mudouStatus(c.o, status, d.usuarioId, d.hoje)), orcId);
}

/** Nova versão: as anteriores ficam guardadas (substituídas); só a última vale. */
export function revisarProposta(s: State, orcId: string, d: DadosOrc & { motivo: string; usuarioId: string }): Resultado {
  const c = carregar(s, orcId, d.usuarioId);
  if (typeof c === "string") return erro(c);
  if (!aberta(etapaDaOportunidade(s, c.l))) return erro("A oportunidade está encerrada: reabra antes de revisar.");
  if (d.motivo.trim().length < 3) return erro("Diga o motivo da revisão.");
  if (!d.validade || d.validade < d.hoje) return erro("A data de validade não pode estar no passado.");
  const r = revisarOrcamento(s, orcId, d);
  if (!r.ok) return r;
  let st = r.state;
  const n = versaoVigente(st.orcamentos.find((o) => o.id === orcId)!).n;
  st = { ...st, orcamentos: st.orcamentos.map((o) => (o.id === orcId ? { ...o, atualizadoEm: d.hoje, apresentadoEm: undefined, versoes: o.versoes.map((v) => (v.n === n ? { ...v, motivo: d.motivo.trim(), criadoPorId: d.usuarioId } : v)) } : o)) };
  return ok(comEvento(st, c.l.id, { em: d.hoje, porId: d.usuarioId, tipo: "versao", orcId, texto: `Proposta ${orcId} revisada (versão ${n}): ${d.motivo.trim()}` }, { proximaAcao: "Apresentar a nova versão", proximoContato: d.hoje }), orcId);
}

export interface DadosContato {
  leadId: string; usuarioId: string; hoje: string; data?: string; hora?: string; contatadoPorId?: string; canal: string; resultado: ResultadoContato; obs?: string;
  proximaAcao?: string; proximoContato?: string; semProximo?: boolean; naoContatar?: boolean;
}
/** Sugestão de próximo retorno: 1º, 2º, 3º prazo configurado. Esgotados os prazos, não sugere mais (não gera tarefa sem fim). */
export function sugerirRetorno(s: State, l: Lead, hoje: string): string | undefined {
  const prazos = regrasComerciais(s).retornoDias;
  const tentativas = l.historico.filter((h) => h.tipo === "contato").length + 1;
  return l.semAcompanhamento || tentativas >= prazos.length + 1 ? undefined : somarDiasUteis(s, hoje, prazos[Math.min(tentativas, prazos.length - 1)]);
}
/** Registra uma tentativa de contato. Contato não fecha venda, não aprova e não recusa: isso tem ação própria. */
export function registrarContato(s: State, d: DadosContato): Resultado {
  const l = carregarLead(s, d.leadId, d.usuarioId);
  if (typeof l === "string") return erro(l);
  const etapa = etapaDaOportunidade(s, l);
  if (!aberta(etapa)) return erro("A oportunidade está encerrada: reabra antes de registrar contato.");
  const quem = d.contatadoPorId ?? d.usuarioId;
  if (!func(s, quem)) return erro("Escolha quem fez o contato.");
  const res = RESULTADOS.find((r) => r.id === d.resultado);
  if (!res || !CANAIS.includes(d.canal)) return erro("Escolha o canal e o resultado.");
  const em = d.data ?? d.hoje;
  if (em > d.hoje) return erro("O contato não pode estar no futuro.");
  const passado = barraDataPassada(s, d.usuarioId, em, d.hoje);
  if (passado) return erro(passado);
  if (d.proximoContato && d.proximoContato < d.hoje) return erro("O próximo contato não pode estar no passado.");
  const parar = d.naoContatar || d.semProximo;
  const proximo = parar ? undefined : d.proximoContato ?? (etapa === "aprovada" ? d.hoje : sugerirRetorno(s, l, d.hoje));
  let st = comEvento(s, l.id, {
    em, hora: d.hora, porId: quem, tipo: "contato", canal: d.canal, resultado: d.resultado,
    texto: `${d.canal}: ${res.nome}${d.obs?.trim() ? `. ${d.obs.trim()}` : ""}${proximo ? `. Próximo contato em ${dm(proximo)}` : ""}`,
  }, { proximoContato: proximo, proximaAcao: proximo ? d.proximaAcao?.trim() || "Retornar contato" : undefined, semAcompanhamento: d.naoContatar || undefined, etapa: l.etapa === "novo" ? "em_atendimento" : l.etapa });
  // pedir desconto, nova proposta ou mostrar interesse leva a proposta apresentada para negociação
  const enviada = propostasDe(st, l.id).find((o) => o.status === "enviado");
  if (enviada && ["interesse", "desconto", "nova_proposta"].includes(d.resultado)) {
    const r = iniciarNegociacao(st, enviada.id, { usuarioId: d.usuarioId, hoje: d.hoje });
    if (r.ok) st = r.state;
  }
  return ok(st, l.id);
}

export function agendarRetorno(s: State, d: { leadId: string; usuarioId: string; hoje: string; data: string; acao?: string }): Resultado {
  const l = carregarLead(s, d.leadId, d.usuarioId);
  if (typeof l === "string") return erro(l);
  if (!aberta(etapaDaOportunidade(s, l))) return erro("A oportunidade está encerrada.");
  if (!d.data || d.data < d.hoje) return erro("Escolha hoje ou uma data futura.");
  const acao = d.acao?.trim() || "Retornar contato";
  return ok(comEvento(s, l.id, { em: d.hoje, porId: d.usuarioId, tipo: "retorno", texto: `Retorno agendado para ${dm(d.data)}: ${acao}` }, { proximoContato: d.data, proximaAcao: acao, semAcompanhamento: undefined }), l.id);
}

/** Encerra sem venda. Só "perdida" é recusa do cliente; sem resposta e arquivada não marcam nenhuma proposta como recusada. */
export function encerrarOportunidade(s: State, d: { leadId: string; usuarioId: string; hoje: string; tipo: "perdida" | "sem_resposta" | "arquivada"; motivo?: string; obs?: string }): Resultado {
  const l = carregarLead(s, d.leadId, d.usuarioId);
  if (typeof l === "string") return erro(l);
  if (!aberta(etapaDaOportunidade(s, l))) return erro("A oportunidade já está encerrada.");
  if (d.tipo === "perdida" && !regrasComerciais(s).motivosPerda.includes(d.motivo ?? "")) return erro("Escolha o motivo da perda.");
  let st = s;
  if (d.tipo === "perdida") {
    for (const o of propostasDe(s, l.id).filter((x) => viva(x))) st = comOrc(st, o.id, { status: "recusado", atualizadoEm: d.hoje, encerramento: { motivo: d.motivo!, obs: d.obs?.trim() || undefined, em: d.hoje, porId: d.usuarioId } });
  }
  const texto = d.tipo === "perdida" ? `Cliente recusou: ${d.motivo}` : d.tipo === "sem_resposta" ? "Encerrada sem resposta do cliente" : "Oportunidade arquivada";
  return ok(comEvento(st, l.id, { em: d.hoje, porId: d.usuarioId, tipo: "encerramento", texto: `${texto}${d.obs?.trim() ? `. ${d.obs.trim()}` : ""}` }, {
    etapa: "perdido", proximoContato: undefined, proximaAcao: undefined,
    desfecho: { tipo: d.tipo, motivo: d.tipo === "perdida" ? d.motivo : undefined, obs: d.obs?.trim() || undefined, em: d.hoje, porId: d.usuarioId },
  }), l.id);
}

export function reabrirOportunidade(s: State, d: { leadId: string; usuarioId: string; hoje: string; motivo?: string }): Resultado {
  const l = carregarLead(s, d.leadId, d.usuarioId);
  if (typeof l === "string") return erro(l);
  const etapa = etapaDaOportunidade(s, l);
  if (etapa === "ganha") return erro("Oportunidade com venda não é reaberta: para uma nova contratação, crie outra oportunidade.");
  if (aberta(etapa)) return erro("A oportunidade já está aberta.");
  const outra = s.leads.find((x) => x.id !== l.id && dig(x.whatsapp) === dig(l.whatsapp) && x.categoria === l.categoria && aberta(etapaDaOportunidade(s, x)));
  if (outra) return erro("Já existe uma negociação aberta desta pessoa para a mesma categoria.");
  return ok(comEvento(s, l.id, { em: d.hoje, porId: d.usuarioId, tipo: "reabertura", texto: `Oportunidade reaberta${d.motivo?.trim() ? `: ${d.motivo.trim()}` : ""}` }, { etapa: "em_atendimento", desfecho: undefined, semAcompanhamento: undefined, proximoContato: d.hoje, proximaAcao: "Retomar o atendimento" }), l.id);
}

/** Passa o acompanhamento para outra pessoa. O responsável comercial (quem leva o crédito) NÃO muda. */
export function transferirAcompanhamento(s: State, d: { leadId: string; paraId: string; usuarioId: string; hoje: string }): Resultado {
  if (!ehGerencia(s, d.usuarioId)) return erro("Só gestor ou gerente redistribui acompanhamentos.");
  const l = carregarLead(s, d.leadId, d.usuarioId);
  if (typeof l === "string") return erro(l);
  const para = func(s, d.paraId);
  if (!para || para.cargo === "instrutor") return erro("Escolha uma pessoa ativa da equipe.");
  if ((l.acompanhaPorId ?? l.responsavelId) === para.id) return erro("Essa pessoa já faz o acompanhamento.");
  return ok(comEvento(s, l.id, { em: d.hoje, porId: d.usuarioId, tipo: "responsavel", texto: `Acompanhamento passado para ${para.nome} (o responsável comercial não mudou)` }, { acompanhaPorId: para.id }), l.id);
}

/** Muda quem leva o crédito comercial: só gerência, com justificativa, e nunca depois da venda (aí vale a correção de autoria da venda). */
export function alterarResponsavelComercial(s: State, d: { leadId: string; paraId: string; justificativa: string; usuarioId: string; hoje: string }): Resultado {
  if (!ehGerencia(s, d.usuarioId)) return erro("Só gestor ou gerente muda o responsável comercial.");
  const l = carregarLead(s, d.leadId, d.usuarioId);
  if (typeof l === "string") return erro(l);
  if (etapaDaOportunidade(s, l) === "ganha") return erro("Já virou venda: corrija a autoria na tela Autoria das vendas.");
  const para = func(s, d.paraId);
  if (!para || para.cargo === "instrutor") return erro("Escolha uma pessoa ativa da equipe.");
  if (para.id === l.responsavelId) return erro("Essa pessoa já é a responsável.");
  if (d.justificativa.trim().length < 5) return erro("Mudar o responsável exige justificativa.");
  const de = s.funcionarios.find((f) => f.id === l.responsavelId)?.nome ?? "—";
  const st = { ...s, orcamentos: s.orcamentos.map((o) => (o.leadId === l.id && !o.vendaId ? { ...o, responsavelId: para.id } : o)) };
  return ok(comEvento(st, l.id, { em: d.hoje, porId: d.usuarioId, tipo: "responsavel", de: l.responsavelId, para: para.id, texto: `Responsável comercial: ${de} → ${para.nome}. Motivo: ${d.justificativa.trim()}` }, { responsavelId: para.id }), l.id);
}

/** Registra quem ajudou no fechamento (apoio). Não muda o crédito nem duplica a venda. */
export function registrarApoio(s: State, d: { leadId: string; funcionarioId: string; usuarioId: string; hoje: string }): Resultado {
  const l = carregarLead(s, d.leadId, d.usuarioId);
  if (typeof l === "string") return erro(l);
  const f = func(s, d.funcionarioId);
  if (!f) return erro("Escolha uma pessoa ativa.");
  if (f.id === l.responsavelId || l.participantesIds?.includes(f.id)) return erro("Essa pessoa já consta na negociação.");
  return ok(comEvento(s, l.id, { em: d.hoje, porId: d.usuarioId, tipo: "apoio", texto: `${f.nome} apoiou a negociação` }, { participantesIds: [...(l.participantesIds ?? []), f.id] }), l.id);
}

/** Interessado que chegou sem pedir orçamento ainda. Reaproveita a negociação aberta da mesma pessoa e categoria. */
export function novoInteressado(s: State, d: { nome: string; whatsapp: string; cpf?: string; categoria: string; unidade: string; origem: string; indicadoPor?: string; obs?: string; responsavelId: string; proximoContato?: string; outraNegociacao?: boolean; usuarioId: string; hoje: string }): Resultado {
  if (d.proximoContato && d.proximoContato < d.hoje) return erro("O retorno não pode estar no passado.");
  const r = addLead(s, { nome: d.nome.trim(), whatsapp: d.whatsapp, cpf: d.cpf ? dig(d.cpf) : undefined, categoria: d.categoria, unidade: d.unidade, origem: d.origem, indicadoPor: d.indicadoPor?.trim() || undefined, obs: d.obs?.trim() ?? "", responsavelId: d.responsavelId, proximoContato: d.proximoContato ?? somarDiasUteis(s, d.hoje, regrasComerciais(s).retornoDias[0]), proximaAcao: "Retornar contato", outraNegociacao: d.outraNegociacao, hoje: d.hoje });
  if (!r.ok) return r;
  return ok({ ...r.state, leads: r.state.leads.map((l) => (l.id === r.id ? { ...l, historico: l.historico.map((h) => ({ ...h, porId: d.usuarioId, tipo: "cadastro" as const })) } : l)) }, r.id);
}

/** A mesma pessoa já passou por aqui? (WhatsApp ou CPF) Usado para não duplicar cadastro e mostrar o histórico. */
export function historicoDaPessoa(s: State, d: { whatsapp?: string; cpf?: string }) {
  const w = dig(d.whatsapp ?? ""), c = dig(d.cpf ?? "");
  const leads = s.leads.filter((l) => (w.length >= 10 && dig(l.whatsapp) === w) || (c.length === 11 && dig(l.cpf ?? "") === c));
  const aluno = s.alunos.find((a) => c.length === 11 && dig(a.cpf) === c) ?? s.alunos.find((a) => w.length >= 10 && dig(a.telefone) === w);
  return { leads: leads.map((l) => ({ lead: l, etapa: etapaDaOportunidade(s, l) })), aluno };
}

// ---------------- Atenção comercial ----------------
export type Atencao = "atrasada" | "hoje" | "aprovada" | "vencendo" | "sem_responsavel" | "sem_acao" | "parada";
export const NOME_ATENCAO: Record<Atencao, string> = { atrasada: "Retornos atrasados", hoje: "Retornos para hoje", aprovada: "Aprovadas sem venda", vencendo: "Propostas vencendo ou vencidas", sem_responsavel: "Sem responsável ativo", sem_acao: "Sem próximo passo marcado", parada: "Paradas há tempo" };
export function casaAtencao(o: Oportunidade, a: Atencao): boolean {
  if (!aberta(o.etapa)) return false;
  if (a === "atrasada") return o.atrasada && o.etapa !== "aprovada";
  if (a === "hoje") return o.paraHoje && o.etapa !== "aprovada";
  if (a === "aprovada") return o.etapa === "aprovada";
  if (a === "vencendo") return !!o.proposta && (o.validade === "proxima" || o.validade === "vencida");
  if (a === "sem_responsavel") return o.semResponsavel;
  if (a === "sem_acao") return o.semProximaAcao;
  return o.parada;
}

// ---------------- Indicadores ----------------
export interface FiltroCentral { unidade?: string; responsavelId?: string; categoria?: string; origem?: string }
export const filtrarOportunidades = (l: Oportunidade[], f: FiltroCentral) => l.filter((o) => (!f.unidade || o.lead.unidade === f.unidade) && (!f.responsavelId || o.responsavelId === f.responsavelId || o.acompanhaId === f.responsavelId) && (!f.categoria || o.lead.categoria === f.categoria) && (!f.origem || o.lead.origem === f.origem));

export interface Conversao { id: string; oportunidade: Oportunidade; vendaId: string; em: string; valorCents: number; negociadorId: string; unidade: string; dias: number | null }
/** Vendas que nasceram da jornada comercial (uma por oportunidade). O crédito é de quem negociou, como na venda. */
export function conversoes(s: State, ops: Oportunidade[]): Conversao[] {
  return ops.flatMap((o) => {
    const v = vendaDaOportunidade(s, o.lead);
    return v ? [{ id: o.lead.id, oportunidade: o, vendaId: v.id, em: v.criadaEm, valorCents: v.comercialCents, negociadorId: v.negociadorId, unidade: v.unidade, dias: o.criadaEm ? Math.max(0, diasEntre(o.criadaEm, v.criadaEm)) : null }] : [];
  });
}
const media = (l: number[]) => (l.length ? Math.round(soma(l, (x) => x) / l.length) : null);
export const mediana = (l: number[]) => { if (!l.length) return null; const o = [...l].sort((a, b) => a - b), m = Math.floor(o.length / 2); return o.length % 2 ? o[m] : Math.round((o[m - 1] + o[m]) / 2); };

/**
 * Métricas. "No período" usa a data do acontecimento; "agora" é a fotografia de hoje.
 * Conversão = das oportunidades CRIADAS no período (coorte), quantas já viraram venda. Versões não criam oportunidades.
 */
export function metricasComerciais(s: State, todas: Oportunidade[], per: Periodo, hoje: string) {
  const coorte = todas.filter((o) => dentro(o.criadaEm, per));
  const convCoorte = coorte.filter((o) => o.etapa === "ganha");
  const doPeriodo = conversoes(s, todas).filter((c) => dentro(c.em, per));
  const abertas = todas.filter((o) => aberta(o.etapa));
  const orcs = todas.flatMap((o) => propostasDe(s, o.lead.id));
  const gerados = orcs.filter((o) => dentro(o.versoes[0]?.criadoEm, per));
  const emitidas = orcs.filter((o) => (o.apresentadoEm ? dentro(o.apresentadoEm, per) : o.status !== "rascunho" && o.status !== "indefinido" && dentro(o.versoes[0]?.criadoEm, per)));
  const revisoes = soma(orcs, (o) => o.versoes.filter((v) => v.n > 1 && dentro(v.criadoEm, per)).length);
  const comProposta = coorte.filter((o) => o.proposta);
  const tempos = doPeriodo.flatMap((c) => (c.dias === null ? [] : [c.dias]));
  const perdidas = todas.filter((o) => o.etapa === "perdida" && dentro(o.lead.desfecho?.em ?? o.ultimaMovimentacao, per));
  const retornos = soma(todas, (o) => o.lead.historico.filter((h) => h.tipo === "contato" && dentro(h.em, per)).length);
  const potencial = abertas.filter((o) => o.proposta);
  return {
    coorte, convCoorte, doPeriodo, abertas, gerados, emitidas, revisoes, perdidas, retornos,
    conversaoPct: percentual(convCoorte.length, coorte.length),
    /** Coorte recente: parte das negociações ainda não teve tempo de fechar. */
    coorteRecente: diasEntre(per.ate, hoje) < 30,
    aprovadas: abertas.filter((o) => o.etapa === "aprovada"),
    atrasadas: abertas.filter((o) => casaAtencao(o, "atrasada")),
    vencendo: abertas.filter((o) => casaAtencao(o, "vencendo")),
    valorOrcadoCents: soma(comProposta, (o) => o.comercialCents),
    potencialCents: soma(potencial.filter((o) => o.validade !== "vencida"), (o) => o.comercialCents),
    potencialVencidoCents: soma(potencial.filter((o) => o.validade === "vencida"), (o) => o.comercialCents),
    aprovadoSemVendaCents: soma(abertas.filter((o) => o.etapa === "aprovada"), (o) => o.comercialCents),
    vendidoCents: soma(doPeriodo, (c) => c.valorCents),
    ticketOrcadoCents: media(comProposta.map((o) => o.comercialCents)),
    ticketVendidoCents: media(doPeriodo.map((c) => c.valorCents)),
    tempoMedioDias: media(tempos), tempoMedianoDias: mediana(tempos), fechamentosContados: tempos.length,
  };
}
export type Metricas = ReturnType<typeof metricasComerciais>;

export interface Grupo { id: string; nome: string; oportunidades: Oportunidade[]; propostas: number; convertidas: number; conversaoPct: number | null; vendidoCents: number; potencialCents: number; ticketCents: number | null; pendentes: number; atrasadas: number; motivos: { motivo: string; qtd: number }[] }
export function motivosDePerda(l: Oportunidade[]) {
  const m = new Map<string, number>();
  for (const o of l) if (o.etapa === "perdida") { const k = o.lead.desfecho?.motivo ?? "Motivo não informado"; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].map(([motivo, qtd]) => ({ motivo, qtd })).sort((a, b) => b.qtd - a.qtd);
}
/** Agrupa por responsável, unidade, categoria ou origem. Taxas saem de numerador e denominador do próprio grupo (nunca média de taxas). */
export function agruparOportunidades(s: State, ops: Oportunidade[], per: Periodo, chave: (o: Oportunidade) => string, nome: (id: string) => string): Grupo[] {
  const ids = [...new Set(ops.map(chave))];
  return ids.map((id) => {
    const l = ops.filter((o) => chave(o) === id);
    const coorte = l.filter((o) => dentro(o.criadaEm, per)), ganhas = coorte.filter((o) => o.etapa === "ganha");
    const vendas = conversoes(s, l).filter((c) => dentro(c.em, per));
    const abertas = l.filter((o) => aberta(o.etapa));
    return {
      id, nome: nome(id), oportunidades: coorte, propostas: soma(coorte, (o) => propostasDe(s, o.lead.id).length), convertidas: ganhas.length,
      conversaoPct: percentual(ganhas.length, coorte.length), vendidoCents: soma(vendas, (c) => c.valorCents),
      potencialCents: soma(abertas.filter((o) => o.validade !== "vencida"), (o) => o.comercialCents), ticketCents: media(vendas.map((c) => c.valorCents)),
      pendentes: abertas.filter((o) => o.proximoContato).length, atrasadas: abertas.filter((o) => o.atrasada).length, motivos: motivosDePerda(coorte),
    };
  }).filter((g) => g.oportunidades.length || g.vendidoCents || g.pendentes).sort((a, b) => b.oportunidades.length - a.oportunidades.length);
}

/** Possíveis cadastros repetidos (mesmo WhatsApp, mesma categoria, as duas negociações abertas). Só aponta; não apaga nada. */
export function possiveisDuplicadas(s: State, ops: Oportunidade[]): Oportunidade[][] {
  const m = new Map<string, Oportunidade[]>();
  for (const o of ops) if (aberta(o.etapa)) { const k = `${dig(o.lead.whatsapp)}|${o.lead.categoria}`; m.set(k, [...(m.get(k) ?? []), o]); }
  return [...m.values()].filter((l) => l.length > 1);
}
