// Agenda por VEÍCULO (como no sistema atual), com regras configuráveis, sugestão de horários, exames e pré-lista.
// Regras marcadas como ILUSTRATIVAS dependem de decisões pendentes (cap. 17) e de validação normativa por Detran.
import { temPermissao } from "./permissoes";
import { precisaConferir, temCambio } from "./modalidades";
import { barraDataPassada } from "./permissoes";
import { HOJE, agoraTexto } from "./relogio";
import { rotuloCategoria, rotuloModalidade } from "../lib/categorias";
import { cambioDo, creditoServe } from "./cambio";
import { addMin, diaSemana, hhmmDe, HORA_RE, minDoDia, ts, tsDe } from "../lib/tempo";
import { addMonths, carteira, consumirCredito, contratoVencido, podeAgendar, recebidoDaVenda } from "./finance";
import { dentroDaGrade, duracaoViagemMin, instrutorFora, instrutorOcupadoPorViagem, localizacaoVeiculo, motoristaEmViagem, veiculoNaCidade } from "./frota";
import { matriculaEmAberto } from "./types";
import { type Aula, type Cambio, type Cidade, type Exame, type Regras, type Resultado, type ServicoCredito, type State, type StatusAula, type TipoExame, type Veiculo, type Credito } from "./types";

export const DURACAO_AULA_MIN = 50;
/** Motivos prontos para desmarcar com um clique (mesmos do sistema atual); também dá para digitar um novo. */
export const MOTIVOS_DESMARCAR = [
  "A pedido do aluno", "A pedido do instrutor", "Conserto do veículo", "Desmarcar para exame", "Erro de biometria do aluno",
  "Erro de biometria do instrutor", "Erro na marcação da aula", "Estava chovendo", "Parcela em atraso", "Remanejamento de aula",
  "Saúde do aluno", "Saúde do instrutor",
];
export const DURACAO_EXAME_PRATICO_MIN = 60;
const ok = (state: State, id?: string): Resultado => ({ ok: true, state, id });
const erro = (e: string): Resultado => ({ ok: false, erro: e });
const nid = (s: State, p: string): [State, string] => [{ ...s, seq: s.seq + 1 }, `${p}${s.seq + 1}`];
/** Lançar ou alterar aula em data que já passou: só com a permissão "Lançar em datas passadas" (própria ou de quem autoriza). */
export function podeRetroativo(s: State, usuarioId: string, autorizadoPorId?: string): boolean {
  // Pela permissão "Aulas em datas passadas" (gestor/gerente por padrão; atendente pela chave de Regras ou por ajuste do gestor) ou com autorização.
  return temPermissao(s, usuarioId, "retroativo") || !!(autorizadoPorId && temPermissao(s, autorizadoPorId, "retroativo"));
}
const MSG_RETRO = "Aula em data que já passou: só quem tem a permissão “Lançar em datas passadas” (o gestor, ou quem ele liberar).";
/** Horário de hoje que já ficou para trás. Sem `agora` informado, vale o relógio, só quando `hoje` é mesmo o dia de hoje. */
export function horarioPassou(data: string, hora: string, hoje: string, agora?: string): boolean {
  const a = agora ?? (hoje === HOJE ? agoraTexto() : undefined);
  return !!a && data === hoje && `${data} ${hora}` < a;
}
const MSG_HORA = "Esse horário de hoje já passou: só quem tem a permissão “Lançar em datas passadas” (o gestor, ou quem ele liberar).";
const gerencia = (s: State, id: string) => { const f = s.funcionarios.find((x) => x.id === id && x.ativo); return !!f && (f.cargo === "gestor" || f.cargo === "gerente"); };

/** Padrão: 50 min de aula + 10 de intervalo (07:00, 08:00...). Corrido: 50 em 50 (07:00, 07:50, 08:40...). */
export function horariosDoDia(modo: "padrao" | "corrido", inicio = "07:00", fim = "18:00", duracao = DURACAO_AULA_MIN, intervalo = 10): string[] {
  const passo = modo === "padrao" ? duracao + intervalo : duracao;
  const r: string[] = [];
  for (let t = minDoDia(inicio); t + duracao <= minDoDia(fim); t += passo) r.push(hhmmDe(t));
  return r;
}
export const horariosDaGrade = (s: State, veiculoId: string, modo: "padrao" | "corrido") => {
  const g = s.frota.grades.find((x) => x.veiculoId === veiculoId);
  return g ? horariosDoDia(modo, g.horaInicio, g.horaFim, g.duracaoMin, g.intervaloMin) : [];
};

const sobrepoe = (d1: string, h1: string, m1: number, d2: string, h2: string, m2: number) => ts(d1, h1) < ts(d2, h2) + m2 && ts(d2, h2) < ts(d1, h1) + m1;
const ativas = (s: State) => s.agenda.aulas.filter((a) => a.status !== "cancelada");

// ---------------- Regras do aluno ----------------
export const teoricoAprovado = (s: State, alunoId: string) => s.agenda.exames.some((e) => e.alunoId === alunoId && e.tipo === "teorico" && e.status === "aprovado");
const aprovado = (s: State, alunoId: string, tipo: TipoExame) => s.agenda.exames.some((e) => e.alunoId === alunoId && e.tipo === tipo && e.status === "aprovado");
export const exigeTeoricoParaAula = (s: State, alunoId: string) => s.matriculas.some((m) => m.alunoId === alunoId && matriculaEmAberto(m) && m.tipoProcesso === "Primeira habilitação");
/** Só tem processo esperando o pagamento: nada de aula ou exame até concluir. */
export const aguardandoPagamento = (s: State, alunoId: string) => { const abertas = s.matriculas.filter((m) => m.alunoId === alunoId && matriculaEmAberto(m)); return abertas.length > 0 && abertas.every((m) => m.status === "aguardando_pagamento"); };
const MSG_AGUARDANDO = "Matrícula aguardando pagamento: conclua no Caixa do aluno (ou dê a baixa da entrada) para marcar.";
export const exigeExamesMedicos = exigeTeoricoParaAula;

export function podeAgendarAula(s: State, alunoId: string): { ok: boolean; motivo?: string } {
  if (aguardandoPagamento(s, alunoId)) return { ok: false, motivo: MSG_AGUARDANDO };
  if (s.config.exigirTeoricoParaAula !== false && exigeTeoricoParaAula(s, alunoId) && !teoricoAprovado(s, alunoId)) return { ok: false, motivo: "As aulas práticas só são liberadas após a aprovação no exame teórico." };
  return { ok: true };
}

/** Categorias cadastradas do aluno (AB = A e B) e as que ele tem aulas contratadas. null = nenhuma informação (sem restrição). */
export function categoriasDoAluno(s: State, alunoId: string): string[] | null {
  const set = new Set<string>();
  for (const m of s.matriculas.filter((x) => x.alunoId === alunoId && matriculaEmAberto(x))) {
    const c = m.categoria.toUpperCase();
    if (c === "AB") { set.add("A"); set.add("B"); } else set.add(c);
  }
  for (const c of s.fin.creditos) if (c.alunoId === alunoId && c.servico === "aula_pratica" && c.categoria) set.add(c.categoria);
  return set.size > 0 ? [...set] : null;
}
export const compativel = (s: State, alunoId: string, v: Veiculo) => { const c = categoriasDoAluno(s, alunoId); return v.categoria === "SIMULADOR" || !c || c.includes(v.categoria); };

/** Saldo de aulas do aluno em UM tipo de aula (categoria e, se informado, câmbio). Crédito a conferir não entra. */
export function saldoCategoria(s: State, alunoId: string, cat: string, cambio?: Cambio) {
  const l = carteira(s, alunoId).filter((x) => x.servico === "aula_pratica" && x.categoria === cat && (!temCambio(cat) || (cambio ? x.cambio === cambio : !!x.cambio)));
  const soma = (k: "contratado" | "disponivel" | "utilizado" | "bloqueado") => l.reduce((a, x) => a + x[k], 0);
  return { existe: l.length > 0, contratadas: soma("contratado"), livres: soma("disponivel"), utilizadas: soma("utilizado"), bloqueadas: soma("bloqueado") };
}

/** A categoria do veículo não está cadastrada para o aluno, ou não há aulas liberadas nela? */
export function bloqueioCategoria(s: State, alunoId: string, v: Veiculo): { tipo: "categoria" | "saldo"; msg: string } | null {
  const cb = cambioDo(v);
  const rot = rotuloModalidade(v.categoria, cb);
  const aConferir = carteira(s, alunoId).some((x) => x.servico === "aula_pratica" && precisaConferir(x) && (!x.categoria || x.categoria === v.categoria));
  const cats = categoriasDoAluno(s, alunoId);
  if (v.categoria !== "SIMULADOR" && cats && !cats.includes(v.categoria)) return { tipo: "categoria", msg: `Categoria ${rotuloCategoria(v.categoria)} não cadastrada para este aluno (cadastrado: ${cats.map(rotuloCategoria).join(", ")}).` };
  const sd = saldoCategoria(s, alunoId, v.categoria, cb);
  if (!sd.existe) return { tipo: "categoria", msg: aConferir ? `O aluno tem aulas antigas sem câmbio definido. A gerência precisa conferir na ficha (Itens contratados) antes de marcar em ${rot}.` : `O aluno não tem aulas de ${rot} contratadas.` };
  if (sd.livres === 0) return { tipo: "saldo", msg: `Sem aulas de ${rot} liberadas (${sd.utilizadas} usadas, ${sd.bloqueadas} bloqueadas aguardando pagamento).` };
  return null;
}

/** Começando pelo veículo: quem tem aula deste tipo para usar. Quem tem o tipo mas está impedido aparece com o motivo. */
export function alunosParaVeiculo(s: State, veiculoId: string, hoje: string) {
  const v = s.frota.veiculos.find((x) => x.id === veiculoId);
  const podem: { id: string; nome: string; livres: number }[] = [], impedidos: { id: string; nome: string; motivo: string }[] = [];
  if (!v) return { podem, impedidos };
  const comCredito = new Set(s.fin.creditos.filter((c) => c.servico === "aula_pratica" && creditoServe(c, v)).map((c) => c.alunoId));
  for (const a of s.alunos) {
    if (!comCredito.has(a.id)) continue;
    const livres = carteira(s, a.id).filter((l) => l.servico === "aula_pratica" && creditoServe(l, v)).reduce((x, l) => x + l.disponivel, 0);
    const regra = podeAgendarAula(s, a.id), fin = podeAgendar(s, a.id, hoje), tipo = bloqueioCategoria(s, a.id, v);
    const motivo = tipo?.msg ?? (!fin.ok ? fin.motivo : !regra.ok ? regra.motivo : undefined);
    if (motivo) impedidos.push({ id: a.id, nome: a.nome, motivo }); else podem.push({ id: a.id, nome: a.nome, livres });
  }
  return { podem: podem.sort((a, b) => a.nome.localeCompare(b.nome)), impedidos: impedidos.sort((a, b) => a.nome.localeCompare(b.nome)) };
}

/** O aluno tem crédito de exame prático que vale neste veículo (categoria e câmbio contratados)? */
export const veiculoAutorizadoParaExame = (s: State, alunoId: string, v: Veiculo) =>
  s.fin.creditos.some((c) => c.alunoId === alunoId && c.servico === "exame_pratico" && creditoServe(c, v));

export interface DadosAula {
  alunoId: string; instrutorId: string; veiculoId: string; data: string; hora: string; hoje: string; usuarioId: string;
  /** A atendente confirmou marcar com instrutor de outra cidade (ou que estará viajando). */
  confirmarOutraCidade?: boolean;
  /** Gerente/gestor que autorizou lançar aula em data que já passou. */
  autorizadoPorId?: string;
  /** Troca só de instrutor: a aula já estava marcada. */
  jaMarcada?: boolean;
  /** "AAAA-MM-DD HH:MM" de agora; sem ele vale o relógio. */
  agora?: string;
}

/** Aviso para confirmar antes de marcar: o instrutor é de outra cidade ou estará em outra cidade (viagem). null = pode marcar direto. */
export function avisoInstrutor(s: State, instrutorId: string, veiculoId: string, data: string, hora: string): string | null {
  const ins = s.funcionarios.find((f) => f.id === instrutorId);
  if (!ins) return null;
  const cidade = localizacaoVeiculo(s, veiculoId, data, hora).cidade;
  const nome = ins.nome.split(" ")[0];
  const fora = instrutorFora(s, instrutorId, data, hora);
  if (fora) return null; // viajando: ou está na cidade da aula (livre) ou fica ocupado (a regra da aula recusa)
  const atende = cidadesDoInstrutor(s, instrutorId);
  if (atende.includes(cidade)) return null;
  return `${nome} é de ${atende.join(", ") || "outra cidade"} e a aula é em ${cidade}. Deseja prosseguir?`;
}

/** Confere TODA a agenda para a aula e devolve todos os impedimentos (lista vazia = pode marcar). Não altera nada. */
export function conferirAula(s: State, d: DadosAula): string[] {
  const aluno = s.alunos.find((a) => a.id === d.alunoId);
  if (!aluno) return ["Aluno não encontrado."];
  const ins = s.funcionarios.find((f) => f.id === d.instrutorId);
  if (!ins || !ins.ativo || ins.cargo !== "instrutor") return ["Escolha um instrutor ativo."];
  const v = s.frota.veiculos.find((x) => x.id === d.veiculoId);
  if (!v || !v.ativo) return ["Escolha um veículo ativo."];
  if (!HORA_RE.test(d.hora)) return ["Horário inválido."];
  const m: string[] = [];
  const nome = ins.nome.split(" ")[0];
  if (d.data < d.hoje && !podeRetroativo(s, d.usuarioId, d.autorizadoPorId)) m.push("Data no passado: só quem tem a permissão “Lançar em datas passadas” (o gestor, ou quem ele liberar).");
  if (!d.jaMarcada && horarioPassou(d.data, d.hora, d.hoje, d.agora) && !podeRetroativo(s, d.usuarioId, d.autorizadoPorId)) m.push(MSG_HORA);
  if (diaSemana(d.data) === 0 && !s.config.mostrarDomingo) m.push("Domingo não está habilitado na agenda (ajuste em Regras).");
  // ---- aluno
  const regra = podeAgendarAula(s, d.alunoId);
  if (!regra.ok) m.push(regra.motivo!);
  const fin = podeAgendar(s, d.alunoId, d.hoje);
  if (!fin.ok && !d.jaMarcada) m.push(fin.motivo!); // a trava vale para marcar de novo, não para trocar o instrutor
  const bc = bloqueioCategoria(s, d.alunoId, v);
  if (bc) m.push(bc.msg);
  // ---- veículo
  const g = s.frota.grades.find((x) => x.veiculoId === v.id);
  if (!g || g.bloqueada) { m.push("A grade deste veículo está bloqueada."); return m; }
  const dur = g.duracaoMin;
  const fim = addMin(d.data, d.hora, dur);
  if (!dentroDaGrade(s, v.id, d.hora, dur)) m.push(`Fora da grade do veículo (${g.horaInicio} às ${g.horaFim}).`);
  const bl = s.agenda.bloqueios.find((b) => b.veiculoId === v.id && sobrepoe(b.data, b.hora, dur, d.data, d.hora, dur));
  if (bl) m.push(`Este horário está bloqueado para este veículo${bl.motivo ? ` (${bl.motivo})` : ""}.`);
  const loc = localizacaoVeiculo(s, v.id, d.data, d.hora);
  const naCidade = veiculoNaCidade(s, v.id, loc.cidade, d.data, d.hora, dur);
  if (naCidade) m.push(naCidade);
  if (ativas(s).some((a) => a.veiculoId === v.id && sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur))) m.push("O veículo já está ocupado neste horário.");
  if (s.agenda.exames.some((e) => e.status === "marcado" && e.tipo === "pratico" && e.veiculoId === v.id && sobrepoe(e.data, e.hora, DURACAO_EXAME_PRATICO_MIN, d.data, d.hora, dur))) m.push("O veículo está reservado para um exame prático neste horário.");
  // ---- instrutor (em qualquer veículo)
  const ocup = instrutorOcupadoPorViagem(s, ins.id, d.data, d.hora, dur);
  if (ocup) m.push(`Instrutor ocupado: ${nome} está em viagem (${ocup.atividade ?? "acompanhando o veículo"}) em ${ocup.destino} neste horário.`);
  const fora = instrutorFora(s, ins.id, d.data, d.hora);
  if (!ocup && fora && fora.cidade !== loc.cidade) m.push(`Instrutor ocupado: ${nome} estará em ${fora.cidade} neste horário (viagem${fora.viagem.atividade ? `: ${fora.viagem.atividade}` : ""}), e a aula é em ${loc.cidade}.`);
  const aviso = avisoInstrutor(s, ins.id, v.id, d.data, d.hora);
  if (aviso && !d.confirmarOutraCidade) m.push(aviso.replace("Deseja prosseguir?", "Confirme para marcar com ele."));
  const bi = (s.agenda.bloqueiosInstrutor ?? []).find((b) => b.instrutorId === ins.id && sobrepoe(b.data, b.hora, b.duracaoMin, d.data, d.hora, dur));
  if (bi) m.push(`${nome} está bloqueado neste horário${bi.motivo ? ` (${bi.motivo})` : ""}.`);
  if (motoristaEmViagem(s, d.instrutorId, `${d.data} ${d.hora}`, `${fim.data} ${fim.hora}`)) m.push(`Instrutor ocupado: ${nome} está em viagem (levando um veículo) neste horário.`);
  const noExame = s.agenda.exames.find((e) => e.status === "marcado" && e.instrutorId === d.instrutorId && sobrepoe(e.data, e.hora, DURACAO_EXAME_PRATICO_MIN, d.data, d.hora, dur));
  if (noExame) m.push(`Instrutor ocupado: ${nome} acompanha um exame às ${noExame.hora}.`);
  const sobre = ativas(s).filter((a) => a.instrutorId === d.instrutorId && sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur));
  if (sobre.length > 0) { // simultâneas só se a categoria permitir (ex.: moto)
    const limite = s.config.simultaneasPorCategoria[v.categoria] ?? 1;
    const mesma = sobre.every((a) => s.frota.veiculos.find((x) => x.id === a.veiculoId)?.categoria === v.categoria);
    if (!mesma || sobre.length + 1 > limite) m.push(limite > 1 && mesma ? `O instrutor já atingiu o limite de ${limite} aulas simultâneas de categoria ${v.categoria}.` : "O instrutor já tem aula neste horário.");
  }
  for (const a of ativas(s)) { // instrutor precisa de tempo para ir de uma cidade à outra
    if (a.instrutorId !== d.instrutorId || a.data !== d.data || a.cidade === loc.cidade) continue;
    const preciso = duracaoViagemMin(s, a.cidade, loc.cidade);
    if (preciso === null) { m.push(`Informe a distância entre ${a.cidade} e ${loc.cidade} em Cadastros para validar o deslocamento do instrutor.`); continue; }
    if (folgaMin(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur) < preciso) m.push(`O instrutor tem aula em ${a.cidade} às ${a.hora}: precisa de ${preciso} min de deslocamento até ${loc.cidade}.`);
  }
  // ---- aluno na agenda toda (outras aulas e exames no mesmo horário)
  if (ativas(s).some((a) => a.alunoId === d.alunoId && sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur))) m.push("O aluno já tem aula neste horário.");
  const ex = s.agenda.exames.find((e) => e.alunoId === d.alunoId && e.status === "marcado" && sobrepoe(e.data, e.hora, DURACAO_EXAME_PRATICO_MIN, d.data, d.hora, dur));
  if (ex) m.push(`O aluno tem ${NOME_EXAME[ex.tipo].toLowerCase()} às ${ex.hora} neste horário.`);
  const doDia = [...ativas(s).filter((a) => a.alunoId === d.alunoId && a.data === d.data).map((a) => [minDoDia(a.hora), minDoDia(a.hora) + a.duracaoMin] as [number, number]), [minDoDia(d.hora), minDoDia(d.hora) + dur] as [number, number]].sort((a, b) => a[0] - b[0]);
  if (doDia.length > s.config.maxAulasDia) m.push(`Limite de ${s.config.maxAulasDia} aula(s) por dia para este aluno.`);
  let cadeia = 1;
  for (let i = 1; i < doDia.length; i++) { cadeia = doDia[i][0] - doDia[i - 1][1] <= g.intervaloMin ? cadeia + 1 : 1; if (cadeia > s.config.maxConsecutivas) { m.push(`Limite de ${s.config.maxConsecutivas} aula(s) seguida(s) para este aluno.`); break; } }
  const maxCat = s.config.maxAulasPorCategoria[v.categoria] ?? 0;
  if (maxCat > 0 && ativas(s).filter((a) => a.alunoId === d.alunoId && s.frota.veiculos.find((x) => x.id === a.veiculoId)?.categoria === v.categoria).length >= maxCat) m.push(`O aluno já atingiu o máximo de ${maxCat} aulas de categoria ${v.categoria}.`);
  return m;
}

/** O estado como ficaria sem esta aula (crédito devolvido): base para conferir uma remarcação. */
export const estadoSemAulaId = (s: State, aulaId: string): State | null => { const a = s.agenda.aulas.find((x) => x.id === aulaId); return a ? estadoSemAula(s, a) : null; };

export interface AlternativasAula { instrutores: { id: string; mora: boolean }[]; horarios: { data: string; hora: string }[]; veiculos: { id: string; instrutorId: string }[] }
/** Alternativas de um clique para uma aula que não deu certo: outro instrutor no mesmo horário, outros horários (mesmo carro e instrutor) e outros carros no mesmo horário. */
export function alternativasAula(s: State, d: DadosAula, o: { agora?: string; dias?: number; max?: number } = {}): AlternativasAula {
  const max = o.max ?? 8;
  const livre = (x: DadosAula) => conferirAula(s, { ...x, confirmarOutraCidade: true }).length === 0;
  const instrutores = s.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor" && f.id !== d.instrutorId && livre({ ...d, instrutorId: f.id })).map((f) => ({ id: f.id, mora: avisoInstrutor(s, f.id, d.veiculoId, d.data, d.hora) !== null }));
  const horas = horariosDaGrade(s, d.veiculoId, "padrao");
  const horarios: { data: string; hora: string }[] = [];
  for (let i = 0; i <= (o.dias ?? 14) && horarios.length < max; i++) {
    const data = addMin(d.data < d.hoje ? d.hoje : d.data, "00:00", i * 1440).data;
    for (const hora of horas) {
      if ((data === d.data && hora === d.hora) || (o.agora && `${data} ${hora}` <= o.agora)) continue;
      if (horarios.length < max && livre({ ...d, data, hora })) horarios.push({ data, hora });
    }
  }
  const vinc = (id: string) => s.frota.vinculos.find((x) => x.veiculoId === id)?.instrutorId;
  const veiculos: { id: string; instrutorId: string }[] = [];
  for (const v of s.frota.veiculos) {
    if (!v.ativo || v.id === d.veiculoId) continue;
    const cand = [vinc(v.id), d.instrutorId].filter((x): x is string => !!x).find((ins) => livre({ ...d, veiculoId: v.id, instrutorId: ins }));
    if (cand) veiculos.push({ id: v.id, instrutorId: cand });
  }
  return { instrutores, horarios, veiculos };
}

/** Todas as regras da aula, sem alterar nada. Devolve o primeiro impedimento ou null. */
export const validarAula = (s: State, d: DadosAula): string | null => conferirAula(s, d)[0] ?? null;

export function agendarAula(s: State, d: DadosAula): Resultado {
  const e = validarAula(s, d);
  if (e) return erro(e);
  const v = s.frota.veiculos.find((x) => x.id === d.veiculoId)!;
  const cr = consumirCredito(s, { alunoId: d.alunoId, servico: "aula_pratica", categoria: v.categoria, cambio: cambioDo(v), qtd: 1, hoje: d.hoje }); // crédito da categoria e do câmbio, atraso e contrato
  if (!cr.ok) return cr;
  const [st, id] = nid(cr.state, "AU");
  const [vendaId, conversaoId] = (cr.id ?? "").split("|");
  const aula: Aula = { ...(vendaId ? { credito: { vendaId, ...(conversaoId ? { conversaoId } : {}) } } : {}), id, alunoId: d.alunoId, instrutorId: d.instrutorId, veiculoId: v.id, cidade: localizacaoVeiculo(s, v.id, d.data, d.hora).cidade, data: d.data, hora: d.hora, duracaoMin: s.frota.grades.find((g) => g.veiculoId === v.id)!.duracaoMin, status: "agendada", criadaPorId: d.usuarioId, ...(d.data < d.hoje || (!d.jaMarcada && horarioPassou(d.data, d.hora, d.hoje, d.agora)) ? { retroativo: { porId: d.usuarioId, ...(d.autorizadoPorId ? { autorizadoPorId: d.autorizadoPorId } : {}) } } : {}) };
  return ok({ ...st, agenda: { ...st.agenda, aulas: [...st.agenda.aulas, aula] } }, id);
}

export const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/**
 * Até quando dá para desmarcar uma aula. É o horário da aula menos o prazo (ex.: 12 h). Se esse limite cair num dia em que a empresa
 * não funciona, ele recua para o fechamento do último dia de funcionamento (ex.: aula de segunda 07:00 → sexta 18:00).
 */
export function prazoLimite(s: State, a: { data: string; hora: string }): { limite: string; ajustado: boolean } {
  const bruto = addMin(a.data, a.hora, -s.config.prazoDesmarcarHoras * 60);
  const dias = s.config.diasFuncionamento;
  if (!dias || dias.length === 0 || dias.includes(diaSemana(bruto.data))) return { limite: `${bruto.data} ${bruto.hora}`, ajustado: false };
  let d = bruto.data;
  for (let i = 0; i < 8; i++) {
    d = addMin(d, "12:00", -24 * 60).data;
    if (dias.includes(diaSemana(d))) return { limite: `${d} ${s.config.horaFechamento ?? "18:00"}`, ajustado: true };
  }
  return { limite: `${bruto.data} ${bruto.hora}`, ajustado: false };
}
const dmHm = (limite: string) => `${limite.slice(8, 10)}/${limite.slice(5, 7)} às ${limite.slice(11, 16)}`;
const textoLimite = (s: State, a: { data: string; hora: string }) => { const p = prazoLimite(s, a); return `${p.ajustado ? "contando só os dias de funcionamento, " : ""}o limite era ${dmHm(p.limite)}`; };
/** Ainda dá para desmarcar sem autorização? (limite = quando acaba o prazo) */
export function noPrazoDeDesmarcar(s: State, a: { data: string; hora: string }, agora: string): { dentro: boolean; limite: string; ajustado: boolean } {
  const p = prazoLimite(s, a);
  return { dentro: tsDe(p.limite) >= ts(agora.slice(0, 10), agora.slice(11, 16)), ...p };
}

/** A linha de crédito que a aula reservou. Aula antiga, sem o vínculo: a primeira compatível já usada. */
function linhaReservada(creditos: Credito[], a: Aula, v?: Veiculo): Credito | undefined {
  const usadas = creditos.filter((c) => c.alunoId === a.alunoId && c.servico === "aula_pratica" && c.utilizado > 0 && (!v || creditoServe(c, v)));
  return usadas.find((c) => a.credito && c.vendaId === a.credito.vendaId && c.conversaoId === a.credito.conversaoId) ?? usadas[0];
}

/** Desmarcar depois do limite exige autorização de gerente/gestor. Devolve o crédito (política provisória — decisão 7). */
export function cancelarAula(s: State, aulaId: string, o: { agora: string; justificativa: string; porId: string; autorizadoPorId?: string }): Resultado {
  const a = s.agenda.aulas.find((x) => x.id === aulaId);
  if (!a || a.status !== "agendada") return erro("Só aulas agendadas podem ser canceladas.");
  if (o.justificativa.trim().length < 5) return erro("Informe a justificativa do cancelamento.");
  const horas = (ts(a.data, a.hora) - ts(o.agora.slice(0, 10), o.agora.slice(11, 16))) / 60;
  const retro = a.data < o.agora.slice(0, 10);
  if (retro && !podeRetroativo(s, o.porId, o.autorizadoPorId)) return erro(MSG_RETRO);
  if (!retro && !noPrazoDeDesmarcar(s, a, o.agora).dentro && !(o.autorizadoPorId && gerencia(s, o.autorizadoPorId))) {
    return erro(`Prazo para desmarcar: ${s.config.prazoDesmarcarHoras} h (${textoLimite(s, a)}). Faltam ${Math.max(0, Math.floor(horas))} h — peça autorização de gerente/gestor.`);
  }
  const creditos = s.fin.creditos.map((c) => ({ ...c }));
  const vei = s.frota.veiculos.find((v) => v.id === a.veiculoId);
  const linha = linhaReservada(creditos, a, vei);
  if (linha) linha.utilizado -= 1;
  return ok({ ...s, fin: { ...s.fin, creditos }, agenda: { ...s.agenda, aulas: s.agenda.aulas.map((x) => x.id === aulaId ? { ...x, status: "cancelada" as StatusAula, cancelamento: { em: o.agora.slice(0, 10), porId: o.porId, justificativa: o.justificativa.trim() } } : x) } });
}

export function registrarPresenca(s: State, aulaId: string, status: "realizada" | "falta", agora?: string): Resultado {
  const a = s.agenda.aulas.find((x) => x.id === aulaId);
  if (!a || a.status !== "agendada") return erro("Só aulas agendadas recebem presença/falta.");
  if (agora && !aulaComecou(a, agora)) return erro("A presença só pode ser marcada depois que a aula começar.");
  return ok({ ...s, agenda: { ...s.agenda, aulas: s.agenda.aulas.map((x) => x.id === aulaId ? { ...x, status } : x) } });
}

/** Volta a aula para "agendada" (ex.: presença marcada por engano na grade). */
export function desfazerPresenca(s: State, aulaId: string, o: { porId: string; hoje: string; autorizadoPorId?: string }): Resultado {
  const a = s.agenda.aulas.find((x) => x.id === aulaId);
  if (!a || (a.status !== "realizada" && a.status !== "falta")) return erro("Esta aula não tem presença registrada.");
  if (a.data < o.hoje && !podeRetroativo(s, o.porId, o.autorizadoPorId)) return erro(MSG_RETRO);
  return ok({ ...s, agenda: { ...s.agenda, aulas: s.agenda.aulas.map((x) => (x.id === aulaId ? { ...x, status: "agendada" as StatusAula } : x)) } });
}

/** Presença liberada só depois que a aula começou. */
export const aulaComecou = (a: Aula, agora: string) => ts(a.data, a.hora) <= ts(agora.slice(0, 10), agora.slice(11, 16));

// ---------------- Remarcar (arrastar na grade) ----------------
export interface DadosMover { data: string; hora: string; veiculoId?: string; instrutorId?: string; agora: string; hoje: string; porId: string; autorizadoPorId?: string; confirmarOutraCidade?: boolean }

/** O estado como ficaria sem esta aula (crédito devolvido): base para remarcar e para conferir o novo horário. */
function estadoSemAula(s: State, a: Aula): State {
  const creditos = s.fin.creditos.map((c) => ({ ...c }));
  const vei = s.frota.veiculos.find((v) => v.id === a.veiculoId);
  const linha = linhaReservada(creditos, a, vei);
  if (linha) linha.utilizado -= 1;
  return { ...s, fin: { ...s.fin, creditos }, agenda: { ...s.agenda, aulas: s.agenda.aulas.filter((x) => x.id !== a.id) } };
}

/** Todos os impedimentos para mudar a aula para outro horário/veículo/instrutor (lista vazia = pode). */
export function conferirMover(s: State, aulaId: string, d: Pick<DadosMover, "data" | "hora" | "veiculoId" | "instrutorId" | "hoje" | "porId" | "autorizadoPorId">): string[] {
  const a = s.agenda.aulas.find((x) => x.id === aulaId);
  if (!a || a.status !== "agendada") return ["Só aulas agendadas podem mudar de horário."];
  const soInstrutor = a.data === d.data && a.hora === d.hora && (d.veiculoId ?? a.veiculoId) === a.veiculoId;
  return conferirAula(estadoSemAula(s, a), { alunoId: a.alunoId, instrutorId: d.instrutorId ?? a.instrutorId, veiculoId: d.veiculoId ?? a.veiculoId, data: d.data, hora: d.hora, hoje: d.hoje, usuarioId: d.porId, autorizadoPorId: d.autorizadoPorId, confirmarOutraCidade: true, jaMarcada: soInstrutor });
}

/** Muda a aula de horário (e, se quiser, de veículo/instrutor) sem perder o histórico. Segue o mesmo prazo de desmarcar. */
export function moverAula(s: State, aulaId: string, d: DadosMover): Resultado {
  const a = s.agenda.aulas.find((x) => x.id === aulaId);
  if (!a || a.status !== "agendada") return erro("Só aulas agendadas podem mudar de horário.");
  const veiculoId = d.veiculoId ?? a.veiculoId;
  if (a.data === d.data && a.hora === d.hora && veiculoId === a.veiculoId && (d.instrutorId ?? a.instrutorId) === a.instrutorId) return erro("A aula já está neste horário.");
  const horas = (ts(a.data, a.hora) - ts(d.agora.slice(0, 10), d.agora.slice(11, 16))) / 60;
  const retro = a.data < d.agora.slice(0, 10);
  if (retro && !podeRetroativo(s, d.porId, d.autorizadoPorId)) return erro(MSG_RETRO);
  const soInstrutor = a.data === d.data && a.hora === d.hora && veiculoId === a.veiculoId; // trocar só o instrutor não muda o horário do aluno
  if (!retro && !soInstrutor && !noPrazoDeDesmarcar(s, a, d.agora).dentro && !gerencia(s, d.porId) && !(d.autorizadoPorId && gerencia(s, d.autorizadoPorId))) {
    return erro(`Prazo para remarcar: ${s.config.prazoDesmarcarHoras} h antes da aula (${textoLimite(s, a)}). Faltam ${Math.max(0, Math.floor(horas))} h — peça autorização de gerente/gestor.`);
  }
  // tira a aula (devolvendo o crédito) e marca de novo no horário novo
  const sem = estadoSemAula(s, a);
  const r = agendarAula(sem, { alunoId: a.alunoId, instrutorId: d.instrutorId ?? a.instrutorId, veiculoId, data: d.data, hora: d.hora, hoje: d.hoje, usuarioId: d.porId, autorizadoPorId: d.autorizadoPorId, confirmarOutraCidade: d.confirmarOutraCidade, jaMarcada: soInstrutor });
  if (!r.ok) return r;
  const nova = r.state.agenda.aulas.find((x) => x.id === r.id)!;
  const movida: Aula = { ...nova, id: a.id, criadaPorId: a.criadaPorId, remarcacoes: [...(a.remarcacoes ?? []), { em: d.hoje, porId: d.porId, de: `${a.data} ${a.hora}` }] };
  return ok({ ...r.state, agenda: { ...r.state.agenda, aulas: r.state.agenda.aulas.map((x) => (x.id === r.id ? movida : x)) } }, a.id);
}

/** Muda várias aulas para outro horário de uma vez (ex.: todas as das 07:00 passam para 08:00). Tudo ou nada. */
export function moverAulas(s: State, aulaIds: string[], novaHora: string, d: Omit<DadosMover, "data" | "hora">): Resultado {
  let st = s;
  for (const id of aulaIds) {
    const a = st.agenda.aulas.find((x) => x.id === id);
    if (!a) return erro("Aula não encontrada.");
    const r = moverAula(st, id, { ...d, data: a.data, hora: novaHora });
    if (!r.ok) return erro(`${a.data.slice(8, 10)}/${a.data.slice(5, 7)}: ${r.erro}`);
    st = r.state;
  }
  return ok(st);
}

// ---------------- Marcação inteligente ----------------
export interface PedidoPlano {
  alunoId: string; veiculoId: string; instrutorId: string;
  /** Dias da semana (0 = domingo … 6 = sábado). */
  diasSemana: number[];
  de: string; ate: string; // janela de horário
  porDia: number; qtd: number; inicio: string; hoje: string; usuarioId: string; confirmarOutraCidade?: boolean;
  /** Quantos dias olhar para frente (padrão 60). */
  janelaDias?: number;
  /** "AAAA-MM-DD HH:MM": horários de hoje que já passaram ficam de fora. */
  agora?: string;
}
export interface Plano { aulas: { data: string; hora: string }[]; pulados: { data: string; motivo: string }[]; state: State }

/** Monta as aulas automaticamente (dias da semana + faixa de horário + aulas por dia). Não grava: devolve o estado final para confirmar. */
export function planejarAulas(s: State, p: PedidoPlano): Plano {
  const g = s.frota.grades.find((x) => x.veiculoId === p.veiculoId);
  const r: Plano = { aulas: [], pulados: [], state: s };
  if (!g || p.qtd < 1 || p.diasSemana.length === 0) return r;
  const horas = horariosDoDia("padrao", g.horaInicio, g.horaFim, g.duracaoMin, g.intervaloMin).filter((h) => minDoDia(h) >= minDoDia(p.de) && minDoDia(h) + g.duracaoMin <= minDoDia(p.ate));
  const porDia = Math.max(1, p.porDia);
  let st = s;
  const comeco = p.inicio > p.hoje ? p.inicio : p.hoje;
  for (let i = 0; i < (p.janelaDias ?? 60) && r.aulas.length < p.qtd; i++) {
    const data = addMin(comeco, "00:00", i * 1440).data;
    if (!p.diasSemana.includes(diaSemana(data))) continue;
    const quer = Math.min(porDia, p.qtd - r.aulas.length);
    const horasDia = p.agora ? horas.filter((h) => `${data} ${h}` > p.agora!) : horas;
    let motivo = "";
    let feito = false;
    for (let k = 0; k + quer <= horasDia.length && !feito; k++) {
      let t = st; const marcadas: string[] = []; let falhou = "";
      for (let j = 0; j < quer; j++) {
        const x = agendarAula(t, { alunoId: p.alunoId, instrutorId: p.instrutorId, veiculoId: p.veiculoId, data, hora: horasDia[k + j], hoje: p.hoje, usuarioId: p.usuarioId, confirmarOutraCidade: p.confirmarOutraCidade });
        if (!x.ok) { falhou = x.erro; break; }
        t = x.state; marcadas.push(horasDia[k + j]);
      }
      if (!falhou) { st = t; feito = true; marcadas.forEach((h) => r.aulas.push({ data, hora: h })); }
      else if (!motivo) motivo = falhou;
    }
    if (!feito) r.pulados.push({ data, motivo: horasDia.length === 0 ? (horas.length === 0 ? "Nenhum horário da grade nessa faixa." : "Os horários desse dia já passaram.") : motivo || "Sem horário livre." });
  }
  r.state = st;
  return r;
}

// ---------------- Quadro do dia e sugestões ----------------
export type EstadoSlot =
  | { tipo: "livre" } | { tipo: "aula"; aula: Aula } | { tipo: "exame"; exame: Exame } | { tipo: "viagem"; viagemId: string } | { tipo: "bloqueado"; motivo?: string } | { tipo: "fora" };

/** O que acontece com o veículo em um horário (para pintar o quadro da agenda). */
export function estadoSlot(s: State, veiculoId: string, data: string, hora: string): EstadoSlot {
  const g = s.frota.grades.find((x) => x.veiculoId === veiculoId);
  if (!g) return { tipo: "bloqueado" };
  const a = ativas(s).find((x) => x.veiculoId === veiculoId && sobrepoe(x.data, x.hora, x.duracaoMin, data, hora, g.duracaoMin));
  if (a) return { tipo: "aula", aula: a };
  const e = s.agenda.exames.find((x) => x.status === "marcado" && x.veiculoId === veiculoId && sobrepoe(x.data, x.hora, DURACAO_EXAME_PRATICO_MIN, data, hora, g.duracaoMin));
  if (e) return { tipo: "exame", exame: e };
  if (g.bloqueada) return { tipo: "bloqueado" };
  const bl = s.agenda.bloqueios.find((b) => b.veiculoId === veiculoId && sobrepoe(b.data, b.hora, g.duracaoMin, data, hora, g.duracaoMin));
  if (bl) return { tipo: "bloqueado", motivo: bl.motivo };
  const loc = localizacaoVeiculo(s, veiculoId, data, hora);
  if (loc.emTransito) return { tipo: "viagem", viagemId: loc.viagemId! };
  const f = addMin(data, hora, g.duracaoMin - 1); // a viagem pode começar no meio do horário (ex.: sai 07:30)
  const fim = localizacaoVeiculo(s, veiculoId, f.data, f.hora);
  if (fim.emTransito) return { tipo: "viagem", viagemId: fim.viagemId! };
  return { tipo: "livre" };
}

export interface Sugestao { data: string; hora: string; veiculoId: string; instrutorId: string; cidade: Cidade }
export interface PedidoSugestao { alunoId: string; qtd?: number; cidade?: Cidade; categoria?: string; instrutorPreferidoId?: string; hoje: string; dias?: number; modo?: "padrao" | "corrido"; max?: number; usuarioId: string }

/** Agendamento rápido: sugere horários viáveis (veículo certo, na cidade, instrutor livre, regras do aluno). Aulas seguidas = back-to-back. */
export function sugerirHorarios(s: State, p: PedidoSugestao): Sugestao[] {
  const qtd = Math.max(1, p.qtd ?? 1), dias = p.dias ?? 14, max = p.max ?? 12, modo = p.modo ?? "padrao";
  const instrutores = s.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor");
  const r: Sugestao[] = [];
  for (let i = 0; i < dias; i++) {
    const data = addMin(p.hoje, "00:00", i * 1440).data;
    for (const v of s.frota.veiculos) {
      if (!v.ativo || (p.categoria && v.categoria !== p.categoria) || !compativel(s, p.alunoId, v)) continue;
      const g = s.frota.grades.find((x) => x.veiculoId === v.id);
      if (!g || g.bloqueada) continue;
      const vinc = s.frota.vinculos.find((x) => x.veiculoId === v.id)?.instrutorId;
      const ordem = [p.instrutorPreferidoId, vinc, ...instrutores.map((x) => x.id)].filter((x, k, arr): x is string => !!x && arr.indexOf(x) === k);
      for (const hora of horariosDoDia(modo, g.horaInicio, g.horaFim, g.duracaoMin, g.intervaloMin)) {
        if (p.cidade && localizacaoVeiculo(s, v.id, data, hora).cidade !== p.cidade) continue;
        for (const ins of ordem) {
          let t: State = s, okTudo = true;
          for (let k = 0; k < qtd && okTudo; k++) {
            const h = addMin(data, hora, k * g.duracaoMin);
            const x = agendarAula(t, { alunoId: p.alunoId, instrutorId: ins, veiculoId: v.id, data: h.data, hora: h.hora, hoje: p.hoje, usuarioId: p.usuarioId });
            if (x.ok) t = x.state; else okTudo = false;
          }
          if (okTudo) { r.push({ data, hora, veiculoId: v.id, instrutorId: ins, cidade: localizacaoVeiculo(s, v.id, data, hora).cidade }); break; }
        }
      }
    }
  }
  return r.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)).slice(0, max);
}

// ---------------- Exames ----------------
const CREDITO: Partial<Record<TipoExame, ServicoCredito>> = { teorico: "exame_teorico", pratico: "exame_pratico" };
export const NOME_EXAME: Record<TipoExame, string> = { medico: "Exame médico e psicológico", psicologico: "Exame psicológico (legado)", teorico: "Exame teórico", pratico: "Exame prático", toxicologico: "Exame toxicológico" };

export interface DadosExame {
  alunoId: string; tipo: TipoExame; categoria?: string; data: string; hora: string; cidade: string; local: string;
  veiculoId?: string; protocolo: string; hoje: string; usuarioId: string; instrutorId?: string; agora?: string;
}

/** Confere TODOS os impedimentos da marcação de exame (lista vazia = pode marcar). Não altera nada. */
export function conferirExame(s: State, d: DadosExame): string[] {
  if (!s.alunos.some((a) => a.id === d.alunoId)) return ["Aluno não encontrado."];
  if (!HORA_RE.test(d.hora)) return ["Horário inválido."];
  const m: string[] = [];
  const passado = barraDataPassada(s, d.usuarioId, d.data, d.hoje);
  if (passado) m.push(passado);
  else if (horarioPassou(d.data, d.hora, d.hoje, d.agora) && !podeRetroativo(s, d.usuarioId)) m.push(MSG_HORA);
  if ((d.tipo === "teorico" || d.tipo === "pratico") && aguardandoPagamento(s, d.alunoId)) m.push(MSG_AGUARDANDO);
  if (!d.cidade.trim() || !d.local.trim()) m.push("Informe cidade e local do exame.");
  if (s.config.exigirProcessoNoExame && !d.protocolo.trim()) m.push("Informe o protocolo/nº do processo: a marcação oficial precisa estar registrada no sistema do Detran.");
  if (s.agenda.exames.some((e) => e.alunoId === d.alunoId && e.tipo === d.tipo && e.status === "marcado")) m.push("Já existe exame deste tipo marcado para o aluno.");
  if (aprovado(s, d.alunoId, d.tipo) && d.tipo !== "toxicologico") m.push(`O aluno já foi aprovado no ${NOME_EXAME[d.tipo].toLowerCase()}.`);
  if (d.tipo === "teorico" && s.config.exigirMedicoParaTeorico !== false && exigeExamesMedicos(s, d.alunoId) && !aprovado(s, d.alunoId, "medico")) m.push("O exame teórico exige o exame médico e psicológico com resultado apto.");
  const dur = DURACAO_EXAME_PRATICO_MIN;
  const aulaDele = ativas(s).find((a) => a.alunoId === d.alunoId && sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur));
  if (aulaDele) m.push(`O aluno tem aula às ${aulaDele.hora} neste horário.`);
  const outroExame = s.agenda.exames.find((e) => e.alunoId === d.alunoId && e.status === "marcado" && e.tipo !== d.tipo && sobrepoe(e.data, e.hora, dur, d.data, d.hora, dur));
  if (outroExame) m.push(`O aluno tem ${NOME_EXAME[outroExame.tipo].toLowerCase()} às ${outroExame.hora} neste horário.`);
  if (d.tipo === "pratico") {
    if (exigeTeoricoParaAula(s, d.alunoId) && !teoricoAprovado(s, d.alunoId)) m.push("Exame prático exige aprovação prévia no teórico."); // adição e mudança não fazem teórica
    const min = s.config.aulasMinimasParaExamePratico;
    if (min > 0 && s.agenda.aulas.filter((a) => a.alunoId === d.alunoId && a.status === "realizada").length < min) m.push(`Exame prático exige ao menos ${min} aula(s) prática(s) realizada(s).`);
    const v = s.frota.veiculos.find((x) => x.id === d.veiculoId);
    if (!v || !v.ativo) m.push("Escolha o veículo do exame prático.");
    else {
      if (!compativel(s, d.alunoId, v)) m.push(`O veículo é categoria ${v.categoria}, diferente da matrícula do aluno.`);
      if (!s.cadastro.cidades.some((c) => c.nome === d.cidade)) m.push("Escolha uma cidade cadastrada para a banca.");
      const noLocal = veiculoNaCidade(s, v.id, d.cidade, d.data, d.hora, dur);
      if (noLocal) m.push(`${noLocal} Planeje uma viagem do veículo para a cidade do exame.`);
      if (ativas(s).some((a) => a.veiculoId === v.id && sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur))) m.push("O veículo tem aula marcada neste horário.");
      if (s.frota.grades.find((x) => x.veiculoId === v.id)?.bloqueada) m.push("A grade deste veículo está bloqueada.");
      if (s.agenda.bloqueios.some((b) => b.veiculoId === v.id && sobrepoe(b.data, b.hora, dur, d.data, d.hora, dur))) m.push("Este horário está bloqueado para o veículo do exame.");
      if (s.agenda.exames.some((e) => e.status === "marcado" && e.tipo === "pratico" && e.veiculoId === v.id && sobrepoe(e.data, e.hora, dur, d.data, d.hora, dur))) m.push("O veículo já está reservado para outro exame neste horário.");
    }
  }
  if (d.instrutorId && (d.tipo === "teorico" || d.tipo === "pratico")) {
    const ocupadoEmAula = ativas(s).find((a) => a.instrutorId === d.instrutorId && sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur));
    if (ocupadoEmAula) m.push(`O instrutor do exame tem aula às ${ocupadoEmAula.hora}.`);
    const outroDele = s.agenda.exames.find((e) => e.status === "marcado" && e.instrutorId === d.instrutorId && e.alunoId !== d.alunoId && e.data === d.data && e.hora !== d.hora && sobrepoe(e.data, e.hora, dur, d.data, d.hora, dur));
    if (outroDele) m.push(`O instrutor já acompanha outro exame às ${outroDele.hora}.`);
    if ((s.agenda.bloqueiosInstrutor ?? []).some((b) => b.instrutorId === d.instrutorId && sobrepoe(b.data, b.hora, b.duracaoMin, d.data, d.hora, dur))) m.push("O instrutor do exame está bloqueado neste horário.");
  }
  const serv = CREDITO[d.tipo];
  if (serv) {
    const ve = d.tipo === "pratico" ? s.frota.veiculos.find((x) => x.id === d.veiculoId) : undefined;
    const cr = consumirCredito(s, { alunoId: d.alunoId, servico: serv, ...(ve ? { categoria: ve.categoria, cambio: cambioDo(ve) } : {}), qtd: 1, hoje: d.hoje, marcacaoOficial: true });
    if (!cr.ok) m.push(cr.erro);
  }
  return m;
}

/** Alternativas de um clique para uma marcação de exame que não deu: outros horários (dia e depois) e outros veículos (prático). */
export function alternativasExame(s: State, d: DadosExame, o: { agora?: string; dias?: number; max?: number } = {}): { horarios: { data: string; hora: string }[]; veiculos: { id: string }[] } {
  const horarios: { data: string; hora: string }[] = [];
  const max = o.max ?? 8;
  for (let i = 0; i <= (o.dias ?? 14) && horarios.length < max; i++) {
    const data = addMin(d.data < d.hoje ? d.hoje : d.data, "00:00", i * 1440).data;
    if (diaSemana(data) === 0 && !s.config.mostrarDomingo) continue;
    for (let h = 7; h <= 17 && horarios.length < max; h++) {
      const hora = hhmmDe(h * 60);
      if ((data === d.data && hora === d.hora) || (o.agora && `${data} ${hora}` <= o.agora)) continue;
      if (conferirExame(s, { ...d, data, hora }).length === 0) horarios.push({ data, hora });
    }
  }
  const veiculos = d.tipo === "pratico" ? s.frota.veiculos.filter((v) => v.ativo && v.id !== d.veiculoId && v.tipo !== "simulador" && conferirExame(s, { ...d, veiculoId: v.id }).length === 0).map((v) => ({ id: v.id })) : [];
  return { horarios, veiculos };
}

/** Marcação OFICIAL. Teórico/prático consomem crédito; médico, psicológico e toxicológico não. */
export function marcarExame(s: State, d: DadosExame): Resultado {
  const imp = conferirExame(s, d);
  if (imp.length) return erro(imp[0]);
  let st = s;
  const serv = CREDITO[d.tipo];
  const veEx = d.tipo === "pratico" ? s.frota.veiculos.find((x) => x.id === d.veiculoId) : undefined;
  if (serv) { const cr = consumirCredito(st, { alunoId: d.alunoId, servico: serv, ...(veEx ? { categoria: veEx.categoria, cambio: cambioDo(veEx) } : {}), qtd: 1, hoje: d.hoje, marcacaoOficial: true }); if (!cr.ok) return cr; st = cr.state; }
  const [st2, id] = nid(st, "EX");
  const categoria = d.categoria ?? s.matriculas.find((m) => m.alunoId === d.alunoId && matriculaEmAberto(m))?.categoria;
  const ex: Exame = { id, alunoId: d.alunoId, tipo: d.tipo, categoria, data: d.data, hora: d.hora, cidade: d.cidade.trim(), local: d.local.trim(), veiculoId: d.tipo === "pratico" ? d.veiculoId : undefined, protocolo: d.protocolo.trim(), status: "marcado", criadoPorId: d.usuarioId, ...(d.instrutorId && (d.tipo === "teorico" || d.tipo === "pratico") ? { instrutorId: d.instrutorId } : {}) };
  const alunos = d.tipo === "toxicologico" ? st2.alunos.map((a) => a.id === d.alunoId ? { ...a, toxicologicoColeta: d.data } : a) : st2.alunos; // coleta registrada na marcação
  const prelista = st2.prelista.map((p) => (p.alunoId === d.alunoId && p.tipo === d.tipo && p.status === "aguardando" ? { ...p, status: "marcado" as const } : p));
  return ok({ ...st2, alunos, prelista, agenda: { ...st2.agenda, exames: [...st2.agenda.exames, ex] } }, id);
}

/** Aprovado no toxicológico: validade automática de 2 anos e 6 meses. Reprovado/ausente gera nova tentativa pendente. */
export function registrarResultado(s: State, exameId: string, resultado: "aprovado" | "reprovado" | "ausente"): Resultado {
  const e = s.agenda.exames.find((x) => x.id === exameId);
  if (!e || e.status !== "marcado") return erro("Só exames marcados recebem resultado.");
  const alunos = e.tipo === "toxicologico" && resultado === "aprovado" ? s.alunos.map((a) => a.id === e.alunoId ? { ...a, toxicologicoColeta: e.data, toxicologicoVenc: addMonths(e.data, 30) } : a) : s.alunos;
  return ok({ ...s, alunos, agenda: { ...s.agenda, exames: s.agenda.exames.map((x) => x.id === exameId ? { ...x, status: resultado, novaTentativaPendente: resultado !== "aprovado", historico: [...(x.historico ?? []), { em: HOJE, texto: `Resultado: ${resultado}` }] } : x) } });
}

export type ResultadoExame = "marcado" | "aprovado" | "reprovado" | "ausente";

/** Lança, corrige ou desfaz o resultado de um exame (equipe). Resultado só a partir do dia e horário do exame; "marcado" volta para agendado.
 *  Corrigir (ex.: de Apto para Inapto) desfaz o anterior e lança o novo, registrando tudo no histórico. */
export function definirResultadoExame(s: State, exameId: string, resultado: ResultadoExame, o: { usuarioId: string; agora: string }): Resultado {
  const f = s.funcionarios.find((x) => x.id === o.usuarioId && x.ativo);
  if (!f || f.cargo === "instrutor") return erro("Sem permissão para lançar resultado por aqui.");
  const e = s.agenda.exames.find((x) => x.id === exameId);
  if (!e || e.status === "desmarcado") return erro("Exame não encontrado.");
  if (e.status === resultado) return ok(s);
  if (resultado !== "marcado" && ts(e.data, e.hora) > ts(o.agora.slice(0, 10), o.agora.slice(11, 16))) return erro(`O exame é em ${e.data.slice(8, 10)}/${e.data.slice(5, 7)} às ${e.hora}: lance o resultado a partir desse horário.`);
  if (resultado === "marcado" && s.agenda.exames.some((x) => x.id !== exameId && x.alunoId === e.alunoId && x.tipo === e.tipo && x.status === "marcado")) return erro("O aluno já tem outro exame deste tipo marcado. Desmarque-o antes de voltar este.");
  let st = s;
  if (e.status !== "marcado") {
    const alunos = e.tipo === "toxicologico" && e.status === "aprovado" ? s.alunos.map((a) => (a.id === e.alunoId ? { ...a, toxicologicoVenc: undefined } : a)) : s.alunos;
    st = { ...s, alunos, agenda: { ...s.agenda, exames: s.agenda.exames.map((x) => (x.id === exameId ? { ...x, status: "marcado" as const, novaTentativaPendente: false, historico: [...(x.historico ?? []), { em: HOJE, texto: `Resultado desfeito (era ${e.status})` }] } : x)) } };
  }
  return resultado === "marcado" ? ok(st) : registrarResultado(st, exameId, resultado);
}

/** Instrutor do exame: o escolhido no cadastro ou, na prova em viagem, quem levou o veículo à cidade da prova naquele dia. */
export function instrutorDoExame(s: State, e: Exame): string | undefined {
  if (e.instrutorId) return e.instrutorId;
  for (const g of s.frota.viagens) {
    if (g.status === "cancelada" || g.perna !== "ida" || g.motivo !== "prova" || g.destino !== e.cidade) continue;
    const volta = s.frota.viagens.find((x) => x.programaId === g.programaId && x.perna === "volta");
    if (g.chegada.slice(0, 10) <= e.data && (volta?.saida.slice(0, 10) ?? g.chegada.slice(0, 10)) >= e.data) return g.motoristaIdaId;
  }
  return undefined;
}

export interface FiltroExames {
  de: string; ate: string; tipo?: TipoExame | ""; unidade?: string; resultado?: ResultadoExame | ""; avisado?: "" | "sim" | "nao";
  /** Só no prático: categoria do veículo e quem/qual veículo (lista vazia ou ausente = todos). */
  categoria?: string; instrutores?: string[]; veiculos?: string[];
}
/** Exames do período (sem os desmarcados), filtrados por tipo, unidade do aluno, resultado e aviso. Ordem: data, horário e nome. */
export function examesFiltrados(s: State, f: FiltroExames): Exame[] {
  const aluno = (id: string) => s.alunos.find((a) => a.id === id);
  return s.agenda.exames
    .filter((e) => e.status !== "desmarcado" && e.data >= f.de && e.data <= f.ate && (!f.tipo || e.tipo === f.tipo) && (!f.resultado || e.status === f.resultado)
      && (!f.unidade || aluno(e.alunoId)?.unidade === f.unidade) && (!f.avisado || (f.avisado === "sim" ? !!e.avisado : !e.avisado))
      && (!f.categoria || (s.frota.veiculos.find((v) => v.id === e.veiculoId)?.categoria ?? e.categoria) === f.categoria)
      && (!f.instrutores?.length || f.instrutores.includes(instrutorDoExame(s, e) ?? ""))
      && (!f.veiculos?.length || f.veiculos.includes(e.veiculoId ?? "")))
    .sort((a, b) => (a.data + a.hora + (aluno(a.alunoId)?.nome ?? "")).localeCompare(b.data + b.hora + (aluno(b.alunoId)?.nome ?? "")));
}
export interface ResumoExames { total: number; agendados: number; aptos: number; inaptos: number; ausentes: number; novaAvaliacao: number; /** aptos ÷ (aptos + inaptos), em %; null sem avaliados. Ausente não entra. */ aproveitamento: number | null }
export function resumoExames(lista: Exame[]): ResumoExames {
  const n = (st: string) => lista.filter((e) => e.status === st).length;
  const aptos = n("aprovado"), inaptos = n("reprovado");
  return { total: lista.length, agendados: n("marcado"), aptos, inaptos, ausentes: n("ausente"), novaAvaliacao: lista.filter((e) => e.novaTentativaPendente).length, aproveitamento: aptos + inaptos > 0 ? Math.round((aptos / (aptos + inaptos)) * 1000) / 10 : null };
}

/** Marca se o aluno já foi avisado da data do exame. */
export function marcarAvisado(s: State, exameId: string, avisado: boolean): Resultado {
  const e = s.agenda.exames.find((x) => x.id === exameId);
  if (!e) return erro("Exame não encontrado.");
  return ok({ ...s, agenda: { ...s.agenda, exames: s.agenda.exames.map((x) => x.id === exameId ? { ...x, avisado, historico: [...(x.historico ?? []), { em: HOJE, texto: avisado ? "Aluno avisado" : "Aviso desmarcado" }] } : x) } });
}

/** Desmarcar devolve o crédito (política provisória) e zera a coleta do toxicológico. */
export function desmarcarExame(s: State, exameId: string): Resultado {
  const e = s.agenda.exames.find((x) => x.id === exameId);
  if (!e || e.status !== "marcado") return erro("Só exames marcados podem ser desmarcados.");
  const serv = CREDITO[e.tipo];
  const creditos = s.fin.creditos.map((c) => ({ ...c }));
  const veEx = e.veiculoId ? s.frota.veiculos.find((x) => x.id === e.veiculoId) : undefined;
  if (serv) { const l = creditos.find((c) => c.alunoId === e.alunoId && c.servico === serv && c.utilizado > 0 && (!veEx || creditoServe(c, veEx))); if (l) l.utilizado -= 1; }
  const alunos = e.tipo === "toxicologico" ? s.alunos.map((a) => a.id === e.alunoId ? { ...a, toxicologicoColeta: undefined, toxicologicoVenc: undefined } : a) : s.alunos;
  return ok({ ...s, alunos, fin: { ...s.fin, creditos }, agenda: { ...s.agenda, exames: s.agenda.exames.map((x) => x.id === exameId ? { ...x, status: "desmarcado" as const, historico: [...(x.historico ?? []), { em: HOJE, texto: "Exame desmarcado" }] } : x) } });
}

// ---------------- Pré-lista e requisitos ----------------
export interface Requisito { ok: boolean; rotulo: string; detalhe?: string }
/** Conferência para a pré-lista: o que já está certo e o que falta. NÃO consome crédito. */
export function requisitosExame(s: State, alunoId: string, tipo: "teorico" | "pratico", hoje: string): { ok: boolean; itens: Requisito[] } {
  const itens: Requisito[] = [];
  const m = s.matriculas.find((x) => x.alunoId === alunoId && x.status === "ativa");
  itens.push({ ok: !!m, rotulo: "Matrícula ativa", detalhe: m ? `Categoria ${m.categoria}` : "Sem matrícula ativa" });
  const ct = s.fin.contratos.find((c) => c.alunoId === alunoId);
  itens.push({ ok: !ct || (ct.assinatura === "assinado" && !contratoVencido(ct, hoje)), rotulo: "Contrato assinado e vigente", detalhe: !ct ? "Sem contrato" : ct.assinatura !== "assinado" ? "Aguardando assinatura" : contratoVencido(ct, hoje) ? "Contrato vencido" : undefined });
  const fin = podeAgendar(s, alunoId, hoje);
  itens.push({ ok: !s.fin.recebiveis.some((r) => r.alunoId === alunoId) || fin.ok || !/atraso/i.test(fin.motivo ?? ""), rotulo: "Sem parcela em atraso", detalhe: /atraso/i.test(fin.motivo ?? "") ? fin.motivo : undefined });
  const venda = s.vendas.find((v) => v.id === m?.vendaId);
  if (venda && venda.taxasCents > 0) itens.push({ ok: recebidoDaVenda(s, venda.id) >= venda.taxasCents, rotulo: "Taxa do Detran paga pelo aluno" });
  if (tipo === "teorico" && s.config.exigirMedicoParaTeorico !== false && exigeExamesMedicos(s, alunoId)) {
    itens.push({ ok: aprovado(s, alunoId, "medico"), rotulo: "Exame médico e psicológico: apto" });
  }
  if (tipo === "pratico") {
    if (exigeTeoricoParaAula(s, alunoId)) itens.push({ ok: teoricoAprovado(s, alunoId), rotulo: "Exame teórico aprovado" });
    const min = s.config.aulasMinimasParaExamePratico;
    if (min > 0) itens.push({ ok: s.agenda.aulas.filter((a) => a.alunoId === alunoId && a.status === "realizada").length >= min, rotulo: `Ao menos ${min} aula(s) prática(s) realizada(s)` });
  }
  const crs = carteira(s, alunoId).filter((l) => l.servico === (tipo === "teorico" ? "exame_teorico" : "exame_pratico"));
  const disp = crs.reduce((a, l) => a + l.disponivel, 0);
  itens.push({ ok: disp >= 1, rotulo: "Crédito de exame liberado", detalhe: crs.length ? crs.map((l) => `${l.cambio ? `${rotuloModalidade(l.categoria, l.cambio)}: ` : ""}${l.disponivel}`).join(" · ") : "Sem crédito contratado" });
  return { ok: itens.every((i) => i.ok), itens };
}

export function adicionarPreLista(s: State, d: { alunoId: string; tipo: "teorico" | "pratico"; dataPrevista?: string; hoje: string; usuarioId: string }): Resultado {
  if (!s.alunos.some((a) => a.id === d.alunoId)) return erro("Aluno não encontrado.");
  if (s.prelista.some((p) => p.alunoId === d.alunoId && p.tipo === d.tipo && p.status === "aguardando")) return erro("O aluno já está na pré-lista deste exame.");
  if (s.agenda.exames.some((e) => e.alunoId === d.alunoId && e.tipo === d.tipo && e.status === "marcado")) return erro("O aluno já tem este exame marcado.");
  const [st, id] = nid(s, "PL");
  return ok({ ...st, prelista: [...st.prelista, { id, alunoId: d.alunoId, tipo: d.tipo, criadoEm: d.hoje, criadoPorId: d.usuarioId, dataPrevista: d.dataPrevista, status: "aguardando" }] }, id);
}
export function removerPreLista(s: State, preId: string): Resultado {
  const p = s.prelista.find((x) => x.id === preId);
  if (!p || p.status !== "aguardando") return erro("Item não está aguardando.");
  return ok({ ...s, prelista: s.prelista.map((x) => x.id === preId ? { ...x, status: "removido" as const } : x) });
}
/** Converte o item da pré-lista em marcação oficial (só aí o crédito é consumido). */
export function marcarDaPreLista(s: State, preId: string, d: Omit<DadosExame, "alunoId" | "tipo">): Resultado {
  const p = s.prelista.find((x) => x.id === preId);
  if (!p || p.status !== "aguardando") return erro("Item não está aguardando.");
  const r = marcarExame(s, { ...d, alunoId: p.alunoId, tipo: p.tipo });
  if (!r.ok) return r;
  return ok({ ...r.state, prelista: r.state.prelista.map((x) => x.id === preId ? { ...x, status: "marcado" as const } : x) }, r.id);
}

export const aulasDoAluno = (s: State, alunoId: string) => s.agenda.aulas.filter((a) => a.alunoId === alunoId).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
export const examesDoAluno = (s: State, alunoId: string) => s.agenda.exames.filter((e) => e.alunoId === alunoId).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
export const alunoComAtraso = (s: State, alunoId: string, hoje: string) => /atraso/i.test(podeAgendar(s, alunoId, hoje).motivo ?? "");


/** Atualiza as regras da empresa (só gestor/gerente) e registra a mudança. */
export function atualizarRegras(s: State, patch: Partial<Omit<Regras, "alteracoes">>, d: { usuarioId: string; hoje: string; texto: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Alterar as regras exige gerente/gestor.");
  const n = { ...s.config, ...patch };
  const num = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;
  if (!num(n.prazoDesmarcarHoras, 0, 168)) return erro("Prazo de desmarcar: de 0 a 168 horas.");
  if (n.diasFuncionamento && (n.diasFuncionamento.length === 0 || n.diasFuncionamento.some((x) => !num(x, 0, 6)))) return erro("Marque ao menos um dia de funcionamento.");
  if (n.horaFechamento !== undefined && !HORA_RE.test(n.horaFechamento)) return erro("Horário de fechamento inválido (use HH:MM).");
  if (n.maxDesmarcacoesAlunoMes !== undefined && !num(n.maxDesmarcacoesAlunoMes, 0, 31)) return erro("Desmarcações por mês: de 0 a 31.");
  if (!num(n.maxAulasDia, 1, 8)) return erro("Máximo de aulas por dia: de 1 a 8.");
  if (!num(n.maxConsecutivas, 1, n.maxAulasDia)) return erro("Aulas seguidas: de 1 até o máximo por dia.");
  if (!num(n.aulasMinimasParaExamePratico, 0, 100)) return erro("Mínimo de aulas para o prático: de 0 a 100.");
  if (Object.values(n.simultaneasPorCategoria).some((v) => !num(v, 1, 6))) return erro("Aulas simultâneas: de 1 a 6.");
  if (Object.values(n.maxAulasPorCategoria).some((v) => !num(v, 0, 200))) return erro("Máximo de aulas por categoria: de 0 a 200.");
  return ok({ ...s, config: { ...n, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: d.texto }] } });
}

// ---------------- Instrutor por cidade, grade semanal e preferências ----------------
/** Cidades onde o instrutor atende (padrão: a cidade da sua unidade). Evita marcar instrutor na cidade errada. */
export function cidadesDoInstrutor(s: State, instrutorId: string): Cidade[] {
  const f = s.funcionarios.find((x) => x.id === instrutorId);
  if (!f) return [];
  return f.cidades && f.cidades.length > 0 ? f.cidades : s.cadastro.cidades.filter((c) => f.unidade === `Unidade ${c.nome}`).map((c) => c.nome);
}

/** Folga (min) entre dois intervalos de aula; negativa se houver sobreposição. */
function folgaMin(d1: string, h1: string, m1: number, d2: string, h2: string, m2: number): number {
  const i1 = ts(d1, h1), f1 = i1 + m1, i2 = ts(d2, h2), f2 = i2 + m2;
  return i2 >= f1 ? i2 - f1 : i1 >= f2 ? i1 - f2 : -1;
}

export type Celula =
  | { tipo: "passado" } | { tipo: "livre" } | { tipo: "aula"; aula: Aula } | { tipo: "exame"; exame: Exame }
  | { tipo: "viagem" } | { tipo: "bloqueado"; motivo?: string } | { tipo: "aluno_sem_categoria"; categoria: string; cambio?: Cambio } | { tipo: "aluno_sem_saldo"; categoria: string; cambio?: Cambio }
  | { tipo: "aluno_ocupado"; aula: Aula } | { tipo: "instrutor_bloqueado"; motivo?: string }
  | { tipo: "instrutor_nao_atende"; cidade: Cidade }
  | { tipo: "instrutor_ocupado" } | { tipo: "instrutor_em"; cidade: Cidade } | { tipo: "instrutor_viagem"; motivo?: string } | { tipo: "instrutor_deslocamento"; cidade: Cidade };

/** O que mostrar em cada célula da grade semanal de um veículo para o instrutor escolhido. */
export function celulaGrade(s: State, d: { veiculoId: string; instrutorId: string; data: string; hora: string; hoje: string; alunoId?: string; aceitarOutraCidade?: boolean; permitirPassado?: boolean }): Celula {
  if (d.data < d.hoje && !d.permitirPassado) return { tipo: "passado" };
  const e = estadoSlot(s, d.veiculoId, d.data, d.hora);
  if (e.tipo === "aula") return { tipo: "aula", aula: e.aula };
  if (e.tipo === "exame") return { tipo: "exame", exame: e.exame };
  if (e.tipo === "viagem") return { tipo: "viagem" };
  if (e.tipo === "bloqueado") return { tipo: "bloqueado", motivo: e.motivo };
  if (e.tipo !== "livre") return { tipo: "bloqueado" };
  if (!d.permitirPassado && horarioPassou(d.data, d.hora, d.hoje)) return { tipo: "passado" };
  const dur0 = s.frota.grades.find((x) => x.veiculoId === d.veiculoId)!.duracaoMin;
  if (d.alunoId) { // o aluno já tem aula neste horário em outro veículo
    const oc = ativas(s).find((a) => a.alunoId === d.alunoId && sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur0));
    if (oc) return { tipo: "aluno_ocupado", aula: oc };
  }
  if (d.alunoId) { // o aluno escolhido não pode usar este veículo (categoria não cadastrada ou sem saldo)
    const veic = s.frota.veiculos.find((x) => x.id === d.veiculoId)!;
    const b = bloqueioCategoria(s, d.alunoId, veic);
    if (b) return b.tipo === "categoria" ? { tipo: "aluno_sem_categoria", categoria: veic.categoria, cambio: cambioDo(veic) } : { tipo: "aluno_sem_saldo", categoria: veic.categoria, cambio: cambioDo(veic) };
  }
  const dur = s.frota.grades.find((x) => x.veiculoId === d.veiculoId)!.duracaoMin;
  const v = s.frota.veiculos.find((x) => x.id === d.veiculoId)!;
  const cidade = localizacaoVeiculo(s, d.veiculoId, d.data, d.hora).cidade;
  const bi = (s.agenda.bloqueiosInstrutor ?? []).find((b) => b.instrutorId === d.instrutorId && sobrepoe(b.data, b.hora, b.duracaoMin, d.data, d.hora, dur));
  if (bi) return { tipo: "instrutor_bloqueado", motivo: bi.motivo };
  const oc = instrutorOcupadoPorViagem(s, d.instrutorId, d.data, d.hora, dur);
  if (oc) return { tipo: "instrutor_viagem", motivo: `${oc.atividade ?? "acompanhando o veículo"} em ${oc.destino}` };
  const fora = instrutorFora(s, d.instrutorId, d.data, d.hora);
  if (fora && fora.cidade !== cidade) return { tipo: "instrutor_viagem", motivo: `em ${fora.cidade}${fora.viagem.atividade ? `: ${fora.viagem.atividade}` : ""}` };
  if (!d.aceitarOutraCidade && !fora && !cidadesDoInstrutor(s, d.instrutorId).includes(cidade)) return { tipo: "instrutor_nao_atende", cidade };
  const outras = ativas(s).filter((a) => a.instrutorId === d.instrutorId && a.data === d.data);
  const sob = outras.filter((a) => sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur));
  if (sob.length > 0) {
    const limite = s.config.simultaneasPorCategoria[v.categoria] ?? 1;
    const mesma = sob.every((a) => a.cidade === cidade && s.frota.veiculos.find((x) => x.id === a.veiculoId)?.categoria === v.categoria);
    if (!mesma || sob.length + 1 > limite) return sob[0].cidade === cidade ? { tipo: "instrutor_ocupado" } : { tipo: "instrutor_em", cidade: sob[0].cidade };
  }
  const fim = addMin(d.data, d.hora, dur);
  if (motoristaEmViagem(s, d.instrutorId, `${d.data} ${d.hora}`, `${fim.data} ${fim.hora}`)) return { tipo: "instrutor_viagem" };
  for (const a of outras) {
    if (a.cidade === cidade) continue;
    const pr = duracaoViagemMin(s, a.cidade, cidade);
    if (pr === null || folgaMin(a.data, a.hora, a.duracaoMin, d.data, d.hora, dur) < pr) return { tipo: "instrutor_deslocamento", cidade: a.cidade };
  }
  return { tipo: "livre" };
}

/** Instrutores que podem ser escolhidos para a grade de um veículo naquele dia (os que atendem a cidade onde ele estará). */
export function instrutoresParaGrade(s: State, veiculoId: string, data: string): { id: string; nome: string; ok: boolean; motivo?: string }[] {
  const cidade = localizacaoVeiculo(s, veiculoId, data, "12:00").cidade;
  return s.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor").map((f) => {
    const ok = cidadesDoInstrutor(s, f.id).includes(cidade);
    return { id: f.id, nome: f.nome, ok, motivo: ok ? undefined : `não atende em ${cidade}` };
  });
}

/** Bloqueia ou libera um horário de um veículo (só gerente/gestor; não bloqueia horário com aula/exame marcado). */
export function alternarBloqueio(s: State, d: { veiculoId: string; data: string; hora: string; usuarioId: string; motivo?: string; tipoId?: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Bloquear/liberar horário exige gerente/gestor.");
  const g = s.frota.grades.find((x) => x.veiculoId === d.veiculoId);
  if (!g) return erro("Grade não encontrada.");
  const ja = s.agenda.bloqueios.find((b) => b.veiculoId === d.veiculoId && b.data === d.data && b.hora === d.hora);
  if (ja) return ok({ ...s, agenda: { ...s.agenda, bloqueios: s.agenda.bloqueios.filter((b) => b !== ja) } });
  if (!dentroDaGrade(s, d.veiculoId, d.hora, g.duracaoMin)) return erro("Horário fora da grade do veículo.");
  const e = estadoSlot(s, d.veiculoId, d.data, d.hora);
  if (e.tipo !== "livre") return erro("Só dá para bloquear um horário livre (já há aula, exame ou viagem).");
  const [st, id] = nid(s, "BL");
  return ok({ ...st, agenda: { ...st.agenda, bloqueios: [...st.agenda.bloqueios, { id, veiculoId: d.veiculoId, data: d.data, hora: d.hora, porId: d.usuarioId, motivo: d.motivo, ...(d.tipoId ? { tipoId: d.tipoId } : {}) }] } }, id);
}

/** Bloqueia o dia inteiro do veículo (todos os horários livres). Se o dia já está todo bloqueado, libera. */
export function bloquearDia(s: State, d: { veiculoId: string; data: string; usuarioId: string; motivo?: string; tipoId?: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Bloquear/liberar horário exige gerente/gestor.");
  const horas = horariosDaGrade(s, d.veiculoId, "padrao");
  const doDia = s.agenda.bloqueios.filter((b) => b.veiculoId === d.veiculoId && b.data === d.data);
  const livres = horas.filter((h) => estadoSlot(s, d.veiculoId, d.data, h).tipo === "livre");
  if (livres.length === 0) {
    if (doDia.length === 0) return erro("Não há horário livre para bloquear neste dia.");
    return ok({ ...s, agenda: { ...s.agenda, bloqueios: s.agenda.bloqueios.filter((b) => !doDia.includes(b)) } });
  }
  let st = s;
  for (const h of livres) { const r = alternarBloqueio(st, { ...d, hora: h }); if (!r.ok) return r; st = r.state; }
  return ok(st);
}

/** Bloqueia ou libera um horário do INSTRUTOR (vale para qualquer veículo). */
export function alternarBloqueioInstrutor(s: State, d: { instrutorId: string; data: string; hora: string; duracaoMin: number; usuarioId: string; motivo?: string; tipoId?: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Bloquear/liberar horário exige gerente/gestor.");
  if (!s.funcionarios.some((f) => f.id === d.instrutorId && f.cargo === "instrutor")) return erro("Instrutor não encontrado.");
  const lista = s.agenda.bloqueiosInstrutor ?? [];
  const ja = lista.find((b) => b.instrutorId === d.instrutorId && b.data === d.data && b.hora === d.hora);
  if (ja) return ok({ ...s, agenda: { ...s.agenda, bloqueiosInstrutor: lista.filter((b) => b !== ja) } });
  if (ativas(s).some((a) => a.instrutorId === d.instrutorId && a.status === "agendada" && sobrepoe(a.data, a.hora, a.duracaoMin, d.data, d.hora, d.duracaoMin))) return erro("O instrutor já tem aula neste horário: desmarque antes de bloquear.");
  const [st, id] = nid(s, "BI");
  return ok({ ...st, agenda: { ...st.agenda, bloqueiosInstrutor: [...lista, { id, instrutorId: d.instrutorId, data: d.data, hora: d.hora, duracaoMin: d.duracaoMin, porId: d.usuarioId, motivo: d.motivo, ...(d.tipoId ? { tipoId: d.tipoId } : {}) }] } }, id);
}

/** Veículos que a pessoa escolheu ver na agenda. Sem escolha: gerência vê todos; os demais veem os da cidade da sua unidade. */
export function veiculosVisiveis(s: State, usuarioId: string): Veiculo[] {
  const ativos = s.frota.veiculos.filter((v) => v.ativo);
  const salvo = s.preferencias.veiculosExibidos[usuarioId];
  if (salvo) return ativos.filter((v) => salvo.includes(v.id));
  const f = s.funcionarios.find((x) => x.id === usuarioId);
  if (!f || f.cargo === "gestor" || f.cargo === "gerente") return ativos;
  const daCidade = ativos.filter((v) => f.unidade === `Unidade ${v.cidadeBase}`);
  return daCidade.length > 0 ? daCidade : ativos;
}

export function exibirVeiculo(s: State, usuarioId: string, veiculoId: string, exibir: boolean): Resultado {
  if (!s.frota.veiculos.some((v) => v.id === veiculoId)) return erro("Veículo não encontrado.");
  if (!s.funcionarios.some((f) => f.id === usuarioId && f.ativo)) return erro("Usuário inválido.");
  const atual = new Set(veiculosVisiveis(s, usuarioId).map((v) => v.id));
  if (exibir) atual.add(veiculoId); else atual.delete(veiculoId);
  return ok({ ...s, preferencias: { ...s.preferencias, veiculosExibidos: { ...s.preferencias.veiculosExibidos, [usuarioId]: [...atual] } } });
}

/** Saldo de aulas do aluno, total e POR CATEGORIA (ex.: carro 5 aulas, moto 10 aulas). */
export function saldoAluno(s: State, alunoId: string, hoje: string) {
  const l = carteira(s, alunoId).filter((x) => x.servico === "aula_pratica");
  const soma = (k: "contratado" | "liberado" | "utilizado" | "disponivel" | "bloqueado", ls = l) => ls.reduce((a, x) => a + x[k], 0);
  const fin = podeAgendar(s, alunoId, hoje);
  const regra = podeAgendarAula(s, alunoId);
  const chaves = [...new Set(l.map((x) => `${x.categoria ?? "—"}|${x.cambio ?? ""}`))];
  const porCategoria = chaves.map((chave) => {
    const [cat, cb] = chave.split("|");
    const cambio = (cb || undefined) as Cambio | undefined;
    const ls = l.filter((x) => `${x.categoria ?? "—"}|${x.cambio ?? ""}` === chave);
    const marcadas = s.agenda.aulas.filter((a) => { if (a.alunoId !== alunoId || a.status !== "agendada") return false; const v = s.frota.veiculos.find((x) => x.id === a.veiculoId); return !!v && v.categoria === cat && (!cambio || cambioDo(v) === cambio); }).length;
    return { categoria: cat, cambio, contratadas: soma("contratado", ls), livres: soma("disponivel", ls), utilizadas: soma("utilizado", ls), bloqueadas: soma("bloqueado", ls), marcadas };
  });
  return {
    contratadas: soma("contratado"), livres: soma("disponivel"), utilizadas: soma("utilizado"), bloqueadas: soma("bloqueado"),
    marcadas: s.agenda.aulas.filter((a) => a.alunoId === alunoId && a.status === "agendada").length, porCategoria,
    categorias: categoriasDoAluno(s, alunoId), atraso: alunoComAtraso(s, alunoId, hoje),
    motivoBloqueio: !fin.ok ? fin.motivo : !regra.ok ? regra.motivo : undefined,
  };
}
