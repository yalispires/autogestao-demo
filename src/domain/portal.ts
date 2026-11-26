// Fase 5 — ações do portal do instrutor: presença, abastecimento, manutenção e indicação de alunos.
// Funções puras sobre o State. Cada ação confere se quem faz é mesmo o dono do registro.
import { addLead } from "./engine";
import { criarPendencia } from "./pendencias";
import { NOME_EXAME, registrarPresenca, registrarResultado } from "./agenda";
import { addDays } from "../lib/money";
import { tsDe } from "../lib/tempo";
import type { Abastecimento, Exame, Manutencao, Resultado, State, TipoManutencao } from "./types";

const erro = (m: string): Resultado => ({ ok: false, erro: m });
const instrutorAtivo = (s: State, id: string) => s.funcionarios.find((f) => f.id === id && f.ativo && f.cargo === "instrutor");
const gerencia = (s: State, id: string) => { const f = s.funcionarios.find((x) => x.id === id && x.ativo); return !!f && (f.cargo === "gerente" || f.cargo === "gestor"); };

export const TIPOS_MANUTENCAO: { id: TipoManutencao; label: string }[] = [
  { id: "revisao", label: "Revisão" }, { id: "pneu", label: "Pneu" }, { id: "freio", label: "Freio" }, { id: "oleo", label: "Óleo" },
  { id: "eletrica", label: "Parte elétrica" }, { id: "lataria", label: "Lataria / vidro" }, { id: "outro", label: "Outro" },
];

/** O instrutor marca a presença/falta de uma aula SUA, no dia ou depois (nunca antes do dia da aula). */
export function registrarPresencaInstrutor(s: State, d: { aulaId: string; status: "realizada" | "falta"; instrutorId: string; hoje: string }): Resultado {
  const a = s.agenda.aulas.find((x) => x.id === d.aulaId);
  if (!a) return erro("Aula não encontrada.");
  if (a.instrutorId !== d.instrutorId) return erro("Só o instrutor da aula registra a presença.");
  if (a.status !== "agendada") return erro("Esta aula já teve a presença registrada ou foi cancelada.");
  if (a.data > d.hoje) return erro("A aula ainda não aconteceu: registre a presença no dia ou depois.");
  return registrarPresenca(s, d.aulaId, d.status);
}

export function registrarAbastecimento(s: State, d: { instrutorId: string; veiculoId: string; data: string; litros: number; valorCents: number; km: number; obs?: string; hoje: string }): Resultado {
  if (!instrutorAtivo(s, d.instrutorId)) return erro("Instrutor inválido.");
  const v = s.frota.veiculos.find((x) => x.id === d.veiculoId && x.ativo);
  if (!v) return erro("Escolha um veículo ativo.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data) || d.data > d.hoje) return erro("A data do abastecimento não pode ser futura.");
  // o instrutor lança no dia ou no dia seguinte; mais antigo que isso, só com o gestor
  if (d.data < addDays(d.hoje, -1)) return erro("O abastecimento é lançado no dia ou no dia seguinte. Data mais antiga: fale com o gestor.");
  if (!(d.litros > 0 && d.litros <= 300)) return erro("Informe os litros (entre 1 e 300).");
  if (!Number.isInteger(d.valorCents) || d.valorCents <= 0) return erro("Informe o valor pago.");
  if (!Number.isInteger(d.km) || d.km < 0) return erro("Informe o KM do painel.");
  if (d.km < v.kmAtual) return erro(`O KM informado (${d.km}) é menor que o último registrado (${v.kmAtual}).`);
  const id = `AB${s.seq + 1}`;
  const reg: Abastecimento = { id, veiculoId: d.veiculoId, instrutorId: d.instrutorId, data: d.data, litros: d.litros, valorCents: d.valorCents, km: d.km, ...(d.obs?.trim() ? { obs: d.obs.trim() } : {}) };
  return {
    ok: true, id,
    state: {
      ...s, seq: s.seq + 1,
      frota: {
        ...s.frota,
        abastecimentos: [...(s.frota.abastecimentos ?? []), reg],
        veiculos: s.frota.veiculos.map((x) => (x.id === d.veiculoId ? { ...x, kmAtual: d.km } : x)),
        kms: [...s.frota.kms, { veiculoId: d.veiculoId, data: d.data, km: d.km, porId: d.instrutorId }],
      },
    },
  };
}

export function registrarManutencao(s: State, d: { instrutorId: string; veiculoId: string; tipo: TipoManutencao; descricao: string; hoje: string }): Resultado {
  if (!instrutorAtivo(s, d.instrutorId)) return erro("Instrutor inválido.");
  if (!s.frota.veiculos.some((x) => x.id === d.veiculoId && x.ativo)) return erro("Escolha um veículo ativo.");
  if (!TIPOS_MANUTENCAO.some((t) => t.id === d.tipo)) return erro("Escolha o tipo do problema.");
  if (d.descricao.trim().length < 5) return erro("Descreva o problema (pelo menos 5 letras).");
  const id = `MN${s.seq + 1}`;
  const reg: Manutencao = { id, veiculoId: d.veiculoId, instrutorId: d.instrutorId, data: d.hoje, tipo: d.tipo, descricao: d.descricao.trim(), status: "aberta" };
  return { ok: true, id, state: { ...s, seq: s.seq + 1, frota: { ...s.frota, manutencoes: [...(s.frota.manutencoes ?? []), reg] } } };
}

/** Gerente/gestor acompanha a solicitação: em andamento ou resolvida (com observação). */
export function atualizarManutencao(s: State, id: string, d: { status: "em_andamento" | "resolvida"; nota?: string; usuarioId: string; hoje: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Só gerente/gestor atualiza a manutenção.");
  const m = (s.frota.manutencoes ?? []).find((x) => x.id === id);
  if (!m) return erro("Solicitação não encontrada.");
  if (m.status === "resolvida") return erro("Esta solicitação já foi resolvida.");
  return {
    ok: true,
    state: { ...s, frota: { ...s.frota, manutencoes: (s.frota.manutencoes ?? []).map((x) => (x.id === id ? { ...x, status: d.status, ...(d.status === "resolvida" ? { resolvidaEm: d.hoje, resolvidaPorId: d.usuarioId } : {}), ...(d.nota?.trim() ? { nota: d.nota.trim() } : {}) } : x)) } },
  };
}

/** Proposta comercial: o instrutor indica uma pessoa interessada. Entra como interessado (origem Instrutor) e vira pendência para o atendimento. */
export function indicarInteressado(s: State, d: { instrutorId: string; nome: string; whatsapp: string; categoria: string; obs?: string; hoje: string }): Resultado {
  const instr = instrutorAtivo(s, d.instrutorId);
  if (!instr) return erro("Instrutor inválido.");
  const atendente = s.funcionarios.find((f) => f.ativo && f.cargo === "atendente") ?? s.funcionarios.find((f) => f.ativo && (f.cargo === "gerente" || f.cargo === "gestor"));
  if (!atendente) return erro("Não há atendente cadastrado para receber a indicação.");
  const r = addLead(s, { nome: d.nome, whatsapp: d.whatsapp, categoria: d.categoria, unidade: instr.unidade, origem: "Instrutor", indicadoPor: `${instr.nome} (instrutor)`, responsavelId: atendente.id, obs: d.obs?.trim() ?? "", hoje: d.hoje });
  if (!r.ok) return r;
  const p = criarPendencia(r.state, { titulo: `Indicação do instrutor ${instr.nome.split(" ")[0]}: ${d.nome.trim()}`, descricao: `WhatsApp ${d.whatsapp} · categoria ${d.categoria}${d.obs?.trim() ? ` · ${d.obs.trim()}` : ""}`, unidade: instr.unidade, responsavelId: atendente.id, prazo: d.hoje, prioridade: "media", hoje: d.hoje, usuarioId: d.instrutorId });
  return p.ok ? { ok: true, id: r.id, state: p.state } : p;
}

// ---------------- Agenda do instrutor: tudo o que acontece no dia dele ----------------
export interface Compromisso { hora: string; tipo: "aula" | "viagem" | "atividade" | "fora" | "bloqueio" | "exame"; titulo: string; detalhe?: string; aulaId?: string; exameId?: string; viagemId?: string; programaId?: string; perna?: "ida" | "volta";
  /** Situação do item (aula: agendada/realizada/falta; exame: marcado/aprovado/reprovado). */
  status?: string; /** Início previsto "AAAA-MM-DD HH:MM" (para liberar presença/resultado/conclusão no horário). */ inicio?: string }

/** Aulas, viagens (ida e volta), provas/atividades no destino, períodos fora da cidade e bloqueios do instrutor, de `de` até `ate`. */
export function compromissosInstrutor(s: State, instrutorId: string, de: string, ate: string): { data: string; itens: Compromisso[] }[] {
  const veic = (id: string) => { const v = s.frota.veiculos.find((x) => x.id === id); return v ? `${v.modelo} ${v.placa.slice(-4)}` : "veículo"; };
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const r: { data: string; itens: Compromisso[] }[] = [];
  for (let d = de; d <= ate; d = addDays(d, 1)) {
    const itens: Compromisso[] = [];
    for (const a of s.agenda.aulas) {
      if (a.instrutorId !== instrutorId || a.status === "cancelada" || a.data !== d) continue;
      itens.push({ hora: a.hora, tipo: "aula", status: a.status, inicio: `${a.data} ${a.hora}`, titulo: s.alunos.find((x) => x.id === a.alunoId)?.nome ?? "—", detalhe: `${veic(a.veiculoId)} · ${a.cidade} · ${a.duracaoMin} min`, aulaId: a.id });
    }
    for (const g of s.frota.viagens) {
      if (g.status !== "planejada") continue;
      const leva = g.motoristaIdaId === instrutorId;
      if (leva && g.saida.slice(0, 10) === d) {
        const papel = g.perna === "volta" ? "Volta" : g.perna === "ida" ? "Ida" : "Viagem";
        itens.push({ hora: g.saida.slice(11, 16), tipo: "viagem", titulo: `${papel}: ${g.origem} → ${g.destino}`, status: g.status, inicio: g.saida, programaId: g.programaId, perna: g.perna, detalhe: `${veic(g.veiculoId)} · você dirige · chega por volta das ${g.chegada.slice(11, 16)}${g.chegada.slice(0, 10) !== d ? ` de ${dm(g.chegada.slice(0, 10))}` : ""}`, viagemId: g.id });
      } else if (!g.perna && g.motoristaVoltaId === instrutorId && g.saida.slice(0, 10) === d) {
        itens.push({ hora: g.saida.slice(11, 16), tipo: "viagem", titulo: `Buscar na volta: ${g.destino} → ${g.origem}`, detalhe: veic(g.veiculoId), viagemId: g.id });
      }
      if (g.perna === "ida" && g.instrutoresFora?.includes(instrutorId)) {
        const volta = s.frota.viagens.find((x) => x.programaId === g.programaId && x.perna === "volta" && x.status === "planejada");
        const fim = volta ? volta.saida : g.chegada;
        if (g.chegada.slice(0, 10) === d && g.atividade) itens.push({ hora: g.chegada.slice(11, 16), tipo: "atividade", titulo: `${g.atividade} em ${g.destino}`, detalhe: volta ? `Fica lá até a volta, às ${volta.saida.slice(11, 16)}${volta.saida.slice(0, 10) !== d ? ` de ${dm(volta.saida.slice(0, 10))}` : ""}` : "Sem volta programada" });
        if (d > g.chegada.slice(0, 10) && d <= fim.slice(0, 10) && tsDe(`${d} 00:00`) < tsDe(fim)) itens.push({ hora: "00:00", tipo: "fora", titulo: `Em ${g.destino}${g.atividade ? ` · ${g.atividade}` : ""}`, detalhe: volta ? `Volta ${dm(volta.saida.slice(0, 10))} às ${volta.saida.slice(11, 16)}` : "Sem volta programada" });
      }
    }
    for (const e of examesDoInstrutor(s, instrutorId, d, d)) {
      itens.push({ hora: e.hora, tipo: "exame", exameId: e.id, status: e.status, inicio: `${e.data} ${e.hora}`, titulo: `${NOME_EXAME[e.tipo]} · ${s.alunos.find((x) => x.id === e.alunoId)?.nome ?? "—"}`, detalhe: `${e.local} · ${e.cidade}` });
    }
    for (const b of s.agenda.bloqueiosInstrutor ?? []) {
      if (b.instrutorId === instrutorId && b.data === d) itens.push({ hora: b.hora, tipo: "bloqueio", titulo: b.motivo ? `Bloqueado: ${b.motivo}` : "Horário bloqueado", detalhe: "Sem aulas neste horário" });
    }
    if (itens.length) r.push({ data: d, itens: itens.sort((a, b) => a.hora.localeCompare(b.hora)) });
  }
  return r;
}

// ---------------- Exames do instrutor (ele lança aprovado/reprovado no próprio login) ----------------
/** Exames teórico/prático que o instrutor acompanha: marcados com ele, ou prova do dia para onde ele foi em viagem. */
export function examesDoInstrutor(s: State, instrutorId: string, de: string, ate: string): Exame[] {
  const emViagemDeProva = (e: Exame) => s.frota.viagens.some((g) => g.status !== "cancelada" && g.perna === "ida" && g.motivo === "prova" && g.instrutoresFora?.includes(instrutorId) && g.destino === e.cidade && g.chegada.slice(0, 10) <= e.data && (s.frota.viagens.find((x) => x.programaId === g.programaId && x.perna === "volta")?.saida.slice(0, 10) ?? g.chegada.slice(0, 10)) >= e.data);
  return s.agenda.exames
    .filter((e) => (e.tipo === "teorico" || e.tipo === "pratico") && e.status !== "desmarcado" && e.data >= de && e.data <= ate && (e.instrutorId === instrutorId || (!e.instrutorId && emViagemDeProva(e))))
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
}

/** O instrutor lança aprovado, reprovado ou ausente do exame que ele acompanha, a partir do dia e horário do exame. */
export function registrarResultadoInstrutor(s: State, d: { exameId: string; resultado: "aprovado" | "reprovado" | "ausente"; instrutorId: string; agora: string }): Resultado {
  if (!instrutorAtivo(s, d.instrutorId)) return erro("Só instrutor lança o resultado por aqui.");
  const e = s.agenda.exames.find((x) => x.id === d.exameId);
  if (!e) return erro("Exame não encontrado.");
  if (!examesDoInstrutor(s, d.instrutorId, e.data, e.data).some((x) => x.id === e.id)) return erro("Este exame não é do seu acompanhamento.");
  if (e.status !== "marcado") return erro("Este exame já tem resultado ou foi desmarcado.");
  if (tsDe(`${e.data} ${e.hora}`) > tsDe(d.agora)) return erro(`O exame é em ${e.data.slice(8, 10)}/${e.data.slice(5, 7)} às ${e.hora}: lance o resultado a partir desse horário.`);
  const r = registrarResultado(s, d.exameId, d.resultado);
  if (!r.ok) return r;
  const nome = instrutorAtivo(s, d.instrutorId)!.nome.split(" ")[0];
  return { ok: true, state: { ...r.state, agenda: { ...r.state.agenda, exames: r.state.agenda.exames.map((x) => (x.id === d.exameId ? { ...x, historico: (x.historico ?? []).map((h, i, arr) => (i === arr.length - 1 ? { ...h, texto: `${h.texto} (lançado pelo instrutor ${nome})` } : h)) } : x)) } } };
}
