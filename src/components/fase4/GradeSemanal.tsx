"use client";
import { IconeVeiculo } from "@/components/IconeVeiculo";
import { nomeModalidade } from "@/domain/modalidades";
import { ChevronLeft, ChevronRight, MapPin, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui";
import { MOTIVOS_DESMARCAR, alternativasAula, alunosParaVeiculo, conferirAula, conferirMover, estadoSemAulaId, podeRetroativo, agendarAula, alternarBloqueio, alternarBloqueioInstrutor, aulaComecou, avisoInstrutor, bloquearDia, cancelarAula, celulaGrade, cidadesDoInstrutor, desfazerPresenca, horariosDaGrade, moverAula, moverAulas, registrarPresenca, type Celula } from "@/domain/agenda";
import { tiposBloqueio } from "@/domain/cadastro";
import { addMonths } from "@/domain/finance";
import { estadiasDoVeiculo, localizacaoVeiculo } from "@/domain/frota";
import { HOJE, agoraTexto } from "@/domain/relogio";
import type { Aula, Resultado, Veiculo } from "@/domain/types";
import { rotuloModalidade } from "@/lib/categorias";
import { addDays } from "@/lib/money";
import { diaSemana, hhmmDe, minDoDia } from "@/lib/tempo";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { AGORA, nomeVeiculo } from "./shared";
import { ImpedimentosModal, type GrupoAlternativas } from "./ImpedimentosModal";

type Modo = "marcar" | "bloquear" | "detalhes";

const segundaDe = (data: string) => { const d = diaSemana(data); return addDays(data, d === 0 ? -6 : 1 - d); };
/** Segundas-feiras das semanas que tocam o mês ("1ª semana", "2ª semana"...). */
function semanasDoMes(mes: string): string[] {
  const ultimo = addDays(addMonths(`${mes}-01`, 1), -1);
  const r: string[] = [];
  for (let s = segundaDe(`${mes}-01`); s <= ultimo; s = addDays(s, 7)) r.push(s);
  return r;
}
const rotuloMes = (mes: string) => new Date(`${mes}-01T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const NOME_DIA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const dm = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);
const quandoTxt = (dt: string) => `${dm(dt.slice(0, 10))} ${dt.slice(11, 16)}`;

// livre = verde; aula marcada = azul (em andamento); realizada = verde cheio; falta = vermelho; exame = violeta;
// deslocamento e viagem = âmbar; bloqueio = cinza riscado. O laranja fica para a escolha e para a ação.
const RISCADO = "bg-[repeating-linear-gradient(135deg,var(--color-slate-200)_0_4px,var(--color-slate-100)_4px_8px)] font-semibold text-slate-700";
const ESTILO: Record<Celula["tipo"], string> = {
  livre: "bg-emerald-50/60 text-emerald-700 hover:bg-orange-100 hover:text-orange-800", aula: "bg-sky-100 font-semibold text-sky-900 hover:bg-sky-200", exame: "bg-violet-100 font-semibold text-violet-900 hover:bg-violet-200",
  viagem: "bg-amber-100 text-amber-900", bloqueado: RISCADO, passado: "bg-slate-50 text-slate-300",
  instrutor_ocupado: "bg-slate-100 text-slate-700", instrutor_em: "bg-amber-50 font-medium text-amber-900", instrutor_nao_atende: "italic text-slate-500",
  instrutor_viagem: "bg-amber-50 text-amber-900", instrutor_deslocamento: "bg-amber-50 text-amber-900", instrutor_bloqueado: RISCADO,
  aluno_sem_categoria: "bg-slate-50 italic text-slate-500", aluno_sem_saldo: "bg-amber-50 italic text-amber-800",
  aluno_ocupado: "bg-slate-100 font-medium text-slate-700",
};
const estiloDaCelula = (c: Celula) => (c.tipo === "aula" && c.aula.status === "realizada" ? "bg-emerald-200 font-semibold text-emerald-900" : c.tipo === "aula" && c.aula.status === "falta" ? "bg-red-100 font-semibold text-red-800" : ESTILO[c.tipo]);
const LEGENDA: [string, string][] = [["Livre", "bg-emerald-50 ring-emerald-300"], ["Aula marcada", "bg-sky-100 ring-sky-300"], ["Realizada", "bg-emerald-200 ring-emerald-500"], ["Falta", "bg-red-100 ring-red-400"], ["Exame", "bg-violet-100 ring-violet-400"], ["Viagem ou deslocamento", "bg-amber-100 ring-amber-400"], ["Bloqueado", `${RISCADO} ring-slate-400`]];

function texto(c: Celula, modo: Modo, nomeAluno: (id: string) => string): string {
  switch (c.tipo) {
    case "livre": return modo === "bloquear" ? "⛔" : "✔";
    case "aula": return nomeAluno(c.aula.alunoId).split(" ").slice(0, 2).join(" ");
    case "exame": return "Exame";
    case "viagem": return "Viagem";
    case "bloqueado": return c.motivo ? c.motivo.toUpperCase() : "🔒 Bloqueado";
    case "passado": return "·";
    case "instrutor_ocupado": return "Instrutor ocupado";
    case "instrutor_em": return `AULA EM ${c.cidade.toUpperCase()}`;
    case "instrutor_nao_atende": return `Não atende em ${c.cidade}`;
    case "instrutor_viagem": return "Instrutor ocupado";
    case "instrutor_deslocamento": return `Deslocamento (${c.cidade})`;
    case "instrutor_bloqueado": return c.motivo ? c.motivo.toUpperCase() : "Instrutor bloqueado";
    case "aluno_sem_categoria": return `Sem cat. ${c.categoria}`;
    case "aluno_sem_saldo": return `Sem saldo ${c.categoria}`;
    case "aluno_ocupado": return "Aluno ocupado";
  }
}
function explicar(c: Celula, s: { veiculo: (id: string) => string }): string {
  switch (c.tipo) {
    case "livre": return "Horário livre.";
    case "aula": return "Aula marcada.";
    case "exame": return "Veículo reservado para exame prático.";
    case "viagem": return "O veículo está em viagem neste horário.";
    case "bloqueado": return `Horário bloqueado${c.motivo ? `: ${c.motivo}` : ""}.`;
    case "passado": return "Horário que já passou.";
    case "instrutor_ocupado": return "O instrutor escolhido já tem aula neste horário, na mesma cidade.";
    case "instrutor_em": return `O instrutor escolhido estará em ${c.cidade} neste horário.`;
    case "instrutor_nao_atende": return `O instrutor escolhido não atende em ${c.cidade}.`;
    case "instrutor_viagem": return `O instrutor escolhido está ocupado com uma viagem${c.motivo ? ` (${c.motivo})` : ""}.`;
    case "instrutor_deslocamento": return `O instrutor tem aula em ${c.cidade} perto desse horário e não daria tempo de chegar.`;
    case "instrutor_bloqueado": return `O instrutor está bloqueado neste horário${c.motivo ? `: ${c.motivo}` : ""}.`;
    case "aluno_sem_categoria": return `${rotuloModalidade(c.categoria, c.cambio)} não está cadastrado para o aluno escolhido: não dá para marcar aula neste veículo.`;
    case "aluno_sem_saldo": return `O aluno escolhido não tem aulas de ${rotuloModalidade(c.categoria, c.cambio)} liberadas (todas usadas ou aguardando pagamento).`;
    case "aluno_ocupado": return `O aluno escolhido já tem aula neste horário no veículo ${s.veiculo(c.aula.veiculoId)}.`;
  }
}

/** Minitela na frente da grade (como a do sistema atual). */
function Minitela({ titulo, subtitulo, onFechar, children }: { titulo: string; subtitulo?: string; onFechar: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[65] flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-[8vh] backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }} role="dialog" aria-modal aria-label={titulo}>
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3">
          <div><p className="text-base font-semibold text-slate-900">{titulo}</p>{subtitulo && <p className="text-xs text-slate-500">{subtitulo}</p>}</div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"><X className="h-5 w-5" /></button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

const rotulo = (t: string) => <span className="mb-1 block text-[11px] font-semibold text-slate-500">{t}</span>;

/** Grade semanal de um veículo (como a do sistema atual): marcar, arrastar para remarcar, presença rápida e bloqueios por tipo. */
/** Começou pelo horário: lista só quem tem aula deste tipo de veículo; quem está impedido aparece com o motivo. */
function EscolherAluno({ veiculoId, quando, onEscolher, onFechar }: { veiculoId: string; quando: string; onEscolher: (alunoId: string) => void; onFechar: () => void }) {
  const { state } = useStore();
  const [q, setQ] = useState("");
  const { podem, impedidos } = alunosParaVeiculo(state, veiculoId, HOJE);
  const filtra = <T extends { nome: string }>(l: T[]) => l.filter((x) => x.nome.toLowerCase().includes(q.trim().toLowerCase()));
  const v = state.frota.veiculos.find((x) => x.id === veiculoId)!;
  const tipo = nomeModalidade(v.categoria, v.automatico ? "automatico" : "manual");
  return (
    <Minitela titulo={`Quem vai fazer a aula? ${quando}`} onFechar={onFechar}>
      <div className="space-y-3 p-4">
        <p className="text-sm text-slate-700">{v.modelo} {v.placa.slice(-4)}: <strong>{tipo}</strong></p>
        <input autoFocus className={inputCls} aria-label="Pesquisar aluno pelo nome" placeholder="Nome do aluno…" value={q} onChange={(e) => setQ(e.target.value)} />
        {filtra(podem).length === 0 && <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">Nenhum aluno com aula de {tipo} liberada{q ? " com esse nome" : ""}.</p>}
        <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto">{filtra(podem).map((a) => <li key={a.id}><button type="button" className="flex w-full justify-between gap-3 px-2 py-2.5 text-left text-sm hover:bg-orange-50" onClick={() => onEscolher(a.id)}><strong>{a.nome}</strong><span className="shrink-0 text-xs text-slate-600">{a.livres} aula(s) disponível(is)</span></button></li>)}</ul>
        {filtra(impedidos).length > 0 && <details className="text-xs text-slate-600"><summary className="cursor-pointer font-semibold">{filtra(impedidos).length} aluno(s) com esse tipo de aula, mas impedidos agora</summary><ul className="mt-1 space-y-1">{filtra(impedidos).map((a) => <li key={a.id}><strong>{a.nome}:</strong> {a.motivo}</li>)}</ul></details>}
      </div>
    </Minitela>
  );
}

export function GradeSemanal({ veiculo, alunoId }: { veiculo: Veiculo; alunoId: string }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();

  // abre na primeira semana que ainda tem dia útil pela frente (não numa semana que já passou)
  const proximoDia = (() => { for (let i = 0; i < 8; i++) { const d = addDays(HOJE, i); if (diaSemana(d) !== 0 || state.config.mostrarDomingo) return d; } return HOJE; })();
  const [mes, setMes] = useState(proximoDia.slice(0, 7));
  const semanas = semanasDoMes(mes);
  const [semanaSel, setSemanaSel] = useState(segundaDe(proximoDia));
  const semana = semanas.includes(semanaSel) ? semanaSel : semanas[0];
  const [modo, setModo] = useState<Modo>("marcar");
  const [instrEscolhido, setInstrEscolhido] = useState("");
  const [toast, setToast] = useState<{ t: string; ok: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selAula, setSelAula] = useState<Aula | null>(null);
  const [info, setInfo] = useState<{ quando: string; c: Celula } | null>(null);
  const [livre, setLivre] = useState("");
  const [erroPrazo, setErroPrazo] = useState<{ msg: string; motivo: string } | null>(null);
  const [impedimentos, setImpedimentos] = useState<{ titulo: string; lista: string[]; grupos: GrupoAlternativas[] } | null>(null);
  const [confirmar, setConfirmar] = useState<{ msg: string; acao: () => void } | null>(null);
  const tipos = tiposBloqueio(state);
  const [tipoId, setTipoId] = useState("");
  const [alvo, setAlvo] = useState<"veiculo" | "instrutor">("veiculo");
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [novaHora, setNovaHora] = useState("");
  const [todas, setTodas] = useState(false);
  const [escolherAluno, setEscolherAluno] = useState<{ data: string; hora: string; quando: string } | null>(null);

  const dias = Array.from({ length: state.config.mostrarDomingo ? 7 : 6 }, (_, i) => addDays(semana, i));
  const horas = horariosDaGrade(state, veiculo.id, "padrao");
  const instrutores = state.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor");
  const cidadeSemana = localizacaoVeiculo(state, veiculo.id, semana, "12:00").cidade;
  const daqui = (id: string) => cidadesDoInstrutor(state, id).includes(cidadeSemana);
  const vinc = state.frota.vinculos.find((x) => x.veiculoId === veiculo.id)?.instrutorId ?? "";
  const padrao = instrutores.find((x) => x.id === vinc && daqui(x.id))?.id ?? instrutores.find((x) => daqui(x.id))?.id ?? instrutores[0]?.id ?? "";
  const instrutor = instrutores.some((x) => x.id === instrEscolhido) ? instrEscolhido : padrao;
  const nomeIns = (id: string) => state.funcionarios.find((f) => f.id === id)?.nome.split(" ")[0] ?? "—";
  const nomeAluno = (id: string) => state.alunos.find((a) => a.id === id)?.nome ?? "—";
  const nomeV = (id: string) => { const v = state.frota.veiculos.find((x) => x.id === id); return v ? `${v.modelo} ${v.placa}` : "—"; };
  const dur = state.frota.grades.find((g) => g.veiculoId === veiculo.id)?.duracaoMin ?? 50;
  const retro = podeRetroativo(state, u.id); // pode lançar/alterar aulas de datas que já passaram
  const semanaPassada = dias.every((d) => d < HOJE) && !retro;
  const aulaArrastada = arrastando ? state.agenda.aulas.find((a) => a.id === arrastando) : undefined;
  const tiposDoAlvo = tipos.filter((t) => t.alcance === "ambos" || t.alcance === alvo);
  const tipo = tiposDoAlvo.find((t) => t.id === tipoId) ?? tiposDoAlvo[0];
  const fimSemana = addDays(semana, 7);
  const estadias = estadiasDoVeiculo(state, veiculo.id).filter((e) => e.de.slice(0, 10) < fimSemana && (!e.ate || e.ate.slice(0, 10) >= semana));

  const avisar = (ok: boolean, t: string) => {
    setToast({ t, ok });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 6000);
  };
  const fechar = () => { setSelAula(null); setInfo(null); setLivre(""); setErroPrazo(null); setNovaHora(""); setTodas(false); };
  const comConfirmacao = (aviso: string | null, acao: (confirmado: boolean) => void) => { if (aviso) setConfirmar({ msg: aviso, acao: () => acao(true) }); else acao(false); };

  const marcar = (data: string, hora: string, quando: string, escolhido = alunoId) => {
    // confere a agenda toda (aluno, instrutor em qualquer veículo, veículo, bloqueios, viagens) e mostra todos os impedimentos
    const lista = conferirAula(state, { alunoId: escolhido, instrutorId: instrutor, veiculoId: veiculo.id, data, hora, hoje: HOJE, usuarioId: u.id, confirmarOutraCidade: true });
    if (lista.length) { setImpedimentos({ titulo: `Não dá para marcar ${quando}`, lista, grupos: gruposMarcar({ alunoId: escolhido, instrutorId: instrutor, veiculoId: veiculo.id, data, hora, hoje: HOJE, usuarioId: u.id }) }); return; }
    marcarConfirmado(data, hora, quando, escolhido);
  };
  /** Saídas de um clique quando a marcação não deu: outro instrutor, outro horário ou outro carro. */
  const gruposMarcar = (d: { alunoId: string; instrutorId: string; veiculoId: string; data: string; hora: string; hoje: string; usuarioId: string }): GrupoAlternativas[] => {
    const alt = alternativasAula(state, d, { agora: agoraTexto() });
    const marcarCom = (x: Partial<typeof d>, texto: string) => () => {
      const r = run((s) => agendarAula(s, { ...d, ...x, confirmarOutraCidade: true }));
      avisar(r.ok, r.ok ? texto : r.erro);
      if (r.ok) setImpedimentos(null);
    };
    return [
      { titulo: "Outro instrutor, mesmo dia e horário", vazio: "Nenhum outro instrutor está livre neste horário.", itens: alt.instrutores.map((i) => ({ chave: i.id, rotulo: nomeIns(i.id), nota: i.mora ? "mora em outra cidade" : undefined, onClick: marcarCom({ instrutorId: i.id }, `Aula marcada com ${nomeIns(i.id)}: ${NOME_DIA[diaSemana(d.data)]} ${dm(d.data)} · ${d.hora}.`) })) },
      { titulo: `Outros horários (${nomeIns(d.instrutorId)}, mesmo carro)`, vazio: "Não achei horário livre nos próximos 14 dias.", itens: alt.horarios.map((h) => ({ chave: h.data + h.hora, rotulo: `${NOME_DIA[diaSemana(h.data)].slice(0, 3)} ${dm(h.data)} · ${h.hora}`, onClick: marcarCom({ data: h.data, hora: h.hora }, `Aula marcada: ${NOME_DIA[diaSemana(h.data)]} ${dm(h.data)} · ${h.hora}.`) })) },
      { titulo: "Outro carro, mesmo dia e horário", vazio: "Nenhum outro carro está livre neste horário.", itens: alt.veiculos.map((v) => { const vv = state.frota.veiculos.find((x) => x.id === v.id); return { chave: v.id, rotulo: vv ? `${vv.modelo} ${vv.placa.slice(-4)}` : v.id, nota: nomeIns(v.instrutorId), onClick: marcarCom({ veiculoId: v.id, instrutorId: v.instrutorId }, `Aula marcada no ${vv?.modelo ?? "outro carro"} com ${nomeIns(v.instrutorId)}.`) }; }) },
    ];
  };
  const marcarConfirmado = (data: string, hora: string, quando: string, escolhido: string) => comConfirmacao(avisoInstrutor(state, instrutor, veiculo.id, data, hora), (confirmado) => {
    const r = run((s) => agendarAula(s, { alunoId: escolhido, instrutorId: instrutor, veiculoId: veiculo.id, data, hora, hoje: HOJE, usuarioId: u.id, confirmarOutraCidade: confirmado }));
    avisar(r.ok, r.ok ? `Aula marcada: ${nomeAluno(escolhido)} · ${quando} · ${nomeIns(instrutor)}.` : r.erro);
  });

  const gruposMover = (a: Aula, data: string, hora: string): GrupoAlternativas[] => {
    const base = estadoSemAulaId(state, a.id);
    if (!base) return [];
    const d = { alunoId: a.alunoId, instrutorId: a.instrutorId, veiculoId: veiculo.id, data, hora, hoje: HOJE, usuarioId: u.id };
    const alt = alternativasAula(base, d, { agora: agoraTexto() });
    const moverPara = (x: { data?: string; hora?: string; instrutorId?: string; veiculoId?: string }, texto: string) => () => {
      const r = run((s) => moverAula(s, a.id, { data: x.data ?? data, hora: x.hora ?? hora, instrutorId: x.instrutorId, veiculoId: x.veiculoId ?? veiculo.id, agora: agoraTexto(), hoje: HOJE, porId: u.id, confirmarOutraCidade: true }));
      avisar(r.ok, r.ok ? texto : r.erro);
      if (r.ok) setImpedimentos(null);
    };
    return [
      { titulo: "Outro instrutor, no horário que você escolheu", vazio: "Nenhum outro instrutor está livre neste horário.", itens: alt.instrutores.map((i) => ({ chave: i.id, rotulo: nomeIns(i.id), nota: i.mora ? "mora em outra cidade" : undefined, onClick: moverPara({ instrutorId: i.id }, `Aula passou para ${dm(data)} às ${hora} com ${nomeIns(i.id)}.`) })) },
      { titulo: "Outros horários livres", vazio: "Não achei horário livre nos próximos 14 dias.", itens: alt.horarios.map((h) => ({ chave: h.data + h.hora, rotulo: `${NOME_DIA[diaSemana(h.data)].slice(0, 3)} ${dm(h.data)} · ${h.hora}`, onClick: moverPara({ data: h.data, hora: h.hora }, `Aula passou para ${dm(h.data)} às ${h.hora}.`) })) },
    ];
  };
  const mover = (aulaId: string, data: string, hora: string) => {
    const a = state.agenda.aulas.find((x) => x.id === aulaId);
    if (!a) return;
    const lista = conferirMover(state, aulaId, { data, hora, veiculoId: veiculo.id, hoje: HOJE, porId: u.id });
    if (lista.length) { setImpedimentos({ titulo: `Não dá para mudar a aula de ${nomeAluno(a.alunoId).split(" ")[0]} para ${dm(data)} às ${hora}`, lista, grupos: gruposMover(a, data, hora) }); return; }
    comConfirmacao(avisoInstrutor(state, a.instrutorId, veiculo.id, data, hora), (confirmado) => {
      const r = run((s) => moverAula(s, aulaId, { data, hora, veiculoId: veiculo.id, agora: agoraTexto(), hoje: HOJE, porId: u.id, confirmarOutraCidade: confirmado }));
      avisar(r.ok, r.ok ? `Aula de ${nomeAluno(a.alunoId)} passou para ${NOME_DIA[diaSemana(data)]} ${dm(data)} às ${hora}.` : r.erro);
    });
  };

  const clicar = (data: string, hora: string, c: Celula) => {
    const quando = `${NOME_DIA[diaSemana(data)]} ${dm(data)} · ${hora}`;
    setToast(null);
    fechar();
    if (modo === "detalhes") { if (c.tipo === "aula") setSelAula(c.aula); setInfo({ quando, c }); return; }
    if (modo === "bloquear") {
      let r: Resultado;
      if (alvo === "instrutor") {
        if (c.tipo !== "livre" && c.tipo !== "instrutor_bloqueado") { setInfo({ quando, c }); return; }
        r = run((s) => alternarBloqueioInstrutor(s, { instrutorId: instrutor, data, hora, duracaoMin: dur, usuarioId: u.id, motivo: tipo?.nome, tipoId: tipo?.id }));
        avisar(r.ok, r.ok ? (c.tipo === "livre" ? `${nomeIns(instrutor)} bloqueado: ${quando}${tipo ? ` (${tipo.nome})` : ""}.` : `${nomeIns(instrutor)} liberado: ${quando}.`) : r.erro);
        return;
      }
      if (c.tipo !== "livre" && c.tipo !== "bloqueado") { setInfo({ quando, c }); return; }
      r = run((s) => alternarBloqueio(s, { veiculoId: veiculo.id, data, hora, usuarioId: u.id, motivo: tipo?.nome, tipoId: tipo?.id }));
      avisar(r.ok, r.ok ? (c.tipo === "livre" ? `Horário bloqueado: ${quando}${tipo ? ` (${tipo.nome})` : ""}.` : `Horário liberado: ${quando}.`) : r.erro);
      return;
    }
    if (c.tipo === "livre") {
      if (!alunoId) { setEscolherAluno({ data, hora, quando }); return; } // começando pelo horário: mostra quem pode usar este veículo
      marcar(data, hora, quando);
      return;
    }
    if (c.tipo === "aula") { setSelAula(c.aula); setInfo({ quando, c }); return; }
    setInfo({ quando, c });
  };

  const bloquearODia = (data: string) => {
    if (modo !== "bloquear" || alvo !== "veiculo") return;
    const r = run((s) => bloquearDia(s, { veiculoId: veiculo.id, data, usuarioId: u.id, motivo: tipo?.nome, tipoId: tipo?.id }));
    avisar(r.ok, r.ok ? `${NOME_DIA[diaSemana(data)]} ${dm(data)}: dia bloqueado/liberado${tipo ? ` (${tipo.nome})` : ""}.` : r.erro);
  };

  const desmarcar = (motivo: string, autorizado?: string) => {
    if (!selAula) return;
    const r = run((s) => cancelarAula(s, selAula.id, { agora: AGORA, justificativa: motivo, porId: u.id, autorizadoPorId: autorizado }));
    if (!r.ok && /Prazo para desmarcar/.test(r.erro)) { setErroPrazo({ msg: r.erro, motivo }); return; }
    avisar(r.ok, r.ok ? `Aula desmarcada (${motivo}). O crédito foi devolvido.` : r.erro);
    if (r.ok) fechar(); else setErroPrazo(null);
  };
  const presenca = (aulaId: string, st: "realizada" | "falta" | "desfazer") => {
    const r = run((s) => (st === "desfazer" ? desfazerPresenca(s, aulaId, { porId: u.id, hoje: HOJE }) : registrarPresenca(s, aulaId, st, agoraTexto())));
    avisar(r.ok, r.ok ? (st === "realizada" ? "Presença registrada." : st === "falta" ? "Falta registrada." : "Presença desfeita.") : r.erro);
    return r.ok;
  };

  // aulas do mesmo aluno, no mesmo veículo e horário, daqui para frente (para mudar todas de uma vez)
  const mesmas = selAula ? state.agenda.aulas.filter((a) => a.alunoId === selAula.alunoId && a.veiculoId === selAula.veiculoId && a.hora === selAula.hora && a.status === "agendada" && a.data >= selAula.data) : [];
  const mudarHorario = () => {
    if (!selAula || !novaHora) return;
    const ids = todas ? mesmas.map((a) => a.id) : [selAula.id];
    const r = run((s) => moverAulas(s, ids, novaHora, { agora: agoraTexto(), hoje: HOJE, porId: u.id, confirmarOutraCidade: true }));
    avisar(r.ok, r.ok ? `${ids.length} aula(s) passaram para as ${novaHora}.` : r.erro);
    if (r.ok) fechar();
  };

  const veic = selAula ? state.frota.veiculos.find((v) => v.id === selAula.veiculoId) : undefined;
  const agora = agoraTexto();
  const selCls = `${inputCls} !py-1.5 text-sm`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm text-slate-600"><IconeVeiculo tipo={veiculo.tipo} categoria={veiculo.categoria} className="h-6 w-9 text-orange-700" /> {nomeVeiculo(veiculo)} · semana em <strong>{cidadeSemana}</strong></p>
        <div className="flex items-center gap-1">
          <button type="button" className={`${btn2Cls} !px-2`} aria-label="Mês anterior" onClick={() => { const m = addMonths(`${mes}-01`, -1).slice(0, 7); setMes(m); setSemanaSel(semanasDoMes(m)[0]); fechar(); }}><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-32 text-center text-sm font-medium capitalize">{rotuloMes(mes)}</span>
          <button type="button" className={`${btn2Cls} !px-2`} aria-label="Próximo mês" onClick={() => { const m = addMonths(`${mes}-01`, 1).slice(0, 7); setMes(m); setSemanaSel(semanasDoMes(m)[0]); fechar(); }}><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>

      {estadias.map((e) => (
        <p key={e.de} className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Este veículo fica em <strong>{e.cidade}</strong> de {quandoTxt(e.de)} {e.ate ? `até ${quandoTxt(e.ate)}` : "(sem volta programada)"}{e.atividade ? ` · ${e.atividade}` : ""}. Nesse período as aulas dele são em {e.cidade}.</span>
        </p>
      ))}

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">{rotulo("Semana")}
          <select className={selCls} value={semana} onChange={(e) => { setSemanaSel(e.target.value); fechar(); }}>
            {semanas.map((s, i) => <option key={s} value={s}>{i + 1}ª semana · {dm(s)} a {dm(addDays(s, 5))}</option>)}
          </select>
        </label>
        <label className="block">{rotulo("Instrutor")}
          <select className={selCls} value={instrutor} onChange={(e) => setInstrEscolhido(e.target.value)}>
            {instrutores.map((x) => <option key={x.id} value={x.id}>{x.nome.split(" ").slice(0, 2).join(" ")}{daqui(x.id) ? "" : ` · de ${cidadesDoInstrutor(state, x.id).join("/") || "outra cidade"}`}</option>)}
          </select>
        </label>
        <label className="block">{rotulo("Ao clicar")}
          <select className={selCls} value={modo} onChange={(e) => { setModo(e.target.value as Modo); fechar(); }}>
            <option value="marcar">Marcar / desmarcar</option>
            {u.gerencia && <option value="bloquear">Bloquear / liberar</option>}
            <option value="detalhes">Ver detalhes</option>
          </select>
        </label>
        {modo === "bloquear" ? (
          <div className="grid grid-cols-2 gap-2">
            <label className="block">{rotulo("Bloquear")}
              <select className={selCls} value={alvo} onChange={(e) => setAlvo(e.target.value as "veiculo" | "instrutor")}><option value="veiculo">Veículo</option><option value="instrutor">Instrutor</option></select>
            </label>
            <label className="block">{rotulo("Tipo")}
              <select className={selCls} value={tipo?.id ?? ""} onChange={(e) => setTipoId(e.target.value)}>
                {tiposDoAlvo.length === 0 && <option value="">Sem tipo</option>}
                {tiposDoAlvo.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </label>
          </div>
        ) : <div className="hidden lg:block" />}
      </div>

      {instrutor && !daqui(instrutor) && modo === "marcar" && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{nomeIns(instrutor)} é de {cidadesDoInstrutor(state, instrutor).join(", ") || "outra cidade"}. Ao marcar aqui em {cidadeSemana}, o sistema pede confirmação.</p>}
      {modo === "marcar" && (alunoId
        ? <p className="rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-900">Marcando para <strong>{nomeAluno(alunoId)}</strong>: clique num horário livre (✔). Para remarcar, <strong>arraste</strong> o nome do aluno para outro horário livre.</p>
        : <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Clique num horário livre para ver os alunos que têm aula deste tipo de veículo, ou escolha o aluno na barra acima.</p>)}
      {modo === "bloquear" && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">Clique num horário para bloquear como <strong>{tipo?.nome ?? "bloqueado"}</strong> ({alvo === "veiculo" ? "este veículo" : nomeIns(instrutor)}). Clique de novo para liberar.{alvo === "veiculo" ? " Clique no nome do dia para bloquear o dia inteiro." : ""}</p>}
      {semanaPassada && <p className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-600">Esta semana já passou: só consulta. Lançar ou alterar em data passada exige a permissão “Lançar em datas passadas”.</p>}
      {retro && dias.some((d) => d < HOJE) && <p className="rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">Dias que já passaram: você pode lançar e alterar aulas (retroativo). Fica registrado quem fez.</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] table-fixed border-collapse text-center text-xs">
          <colgroup><col className="w-[104px]" />{dias.map((d) => <col key={d} />)}</colgroup>
          <thead>
            <tr className="bg-apoio-900 text-white">
              <th className="sticky left-0 z-10 bg-apoio-900 px-2 py-3 text-left text-[11px] font-semibold text-slate-300">Horário</th>
              {dias.map((d) => (
                <th key={d} className={`px-1 py-2 font-semibold ${d === HOJE ? "bg-orange-700 text-white" : "text-white"}`}>
                  <button type="button" disabled={modo !== "bloquear" || alvo !== "veiculo" || d < HOJE} onClick={() => bloquearODia(d)} className={`w-full rounded-md ${modo === "bloquear" && alvo === "veiculo" && d >= HOJE ? "hover:bg-red-100 hover:text-red-700" : "cursor-default"}`} title={modo === "bloquear" ? "Bloquear/liberar o dia inteiro" : undefined}>
                    <span className="block text-sm">{NOME_DIA[diaSemana(d)]}</span><span className={`block text-xs font-medium ${d === HOJE ? "text-orange-50" : "text-slate-300"}`}>{dm(d)}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {horas.map((h) => (
              <tr key={h} className="border-t border-slate-100">
                <th className="sticky left-0 z-10 border-r border-slate-200 bg-slate-100 px-2 py-1 text-left text-xs font-semibold tabular-nums text-slate-800">{h} <span className="font-normal text-slate-500">– {hhmmDe(minDoDia(h) + dur)}</span></th>
                {dias.map((d) => {
                  // ao arrastar, a aula só troca de horário (não gasta crédito): "sem saldo" não impede soltar
                  const c = celulaGrade(state, { veiculoId: veiculo.id, instrutorId: aulaArrastada?.instrutorId ?? instrutor, data: d, hora: h, hoje: HOJE, alunoId: aulaArrastada ? undefined : alunoId || undefined, aceitarOutraCidade: true, permitirPassado: retro });
                  const ativo = selAula && c.tipo === "aula" && c.aula.id === selAula.id;
                  const txt = texto(c, modo, nomeAluno);
                  const soltar = modo === "marcar" && c.tipo === "livre" && !!arrastando;
                  const arrastavel = modo === "marcar" && c.tipo === "aula" && c.aula.status === "agendada";
                  const pres = c.tipo === "aula" && c.aula.status !== "cancelada" ? c.aula : null;
                  return (
                    <td key={d} className="h-10 border-l border-slate-100 p-0.5"
                      onDragOver={soltar ? (e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } : undefined}
                      onDrop={soltar ? (e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain") || arrastando; setArrastando(null); if (id) mover(id, d, h); } : undefined}>
                      <div className={`relative flex h-9 items-center rounded-lg ${estiloDaCelula(c)} ${ativo ? "ring-2 ring-orange-500" : ""} ${soltar ? "ring-1 ring-dashed ring-emerald-400" : ""}`}>
                        {pres && (
                          <input type="checkbox" className="ml-1 h-3.5 w-3.5 shrink-0 accent-emerald-600 disabled:opacity-30" aria-label={`Presença de ${nomeAluno(pres.alunoId)} em ${dm(d)} ${h}`}
                            title={aulaComecou(pres, agora) ? (pres.status === "realizada" ? "Presente (clique para desfazer)" : "Marcar presença") : "Libera quando chegar o horário da aula"}
                            disabled={!aulaComecou(pres, agora) || pres.status === "falta"} checked={pres.status === "realizada"}
                            onChange={(e) => presenca(pres.id, e.target.checked ? "realizada" : "desfazer")} />
                        )}
                        <button type="button" disabled={c.tipo === "passado"} onClick={() => clicar(d, h, c)} data-retro={d < HOJE ? "1" : undefined} title={txt} aria-label={`${NOME_DIA[diaSemana(d)]} ${dm(d)} ${h}: ${txt}`}
                          draggable={arrastavel} onDragStart={arrastavel ? (e) => { e.dataTransfer.setData("text/plain", c.aula.id); e.dataTransfer.effectAllowed = "move"; setArrastando(c.aula.id); } : undefined} onDragEnd={() => setArrastando(null)}
                          className={`h-full min-w-0 flex-1 truncate px-1 leading-tight ${arrastavel ? "cursor-grab active:cursor-grabbing" : ""} ${modo === "bloquear" && c.tipo === "livre" ? "hover:bg-red-50" : ""} ${pres?.status === "falta" ? "line-through" : ""}`}>
                          {txt}
                        </button>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul aria-label="Legenda da grade" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
        {LEGENDA.map(([nome, cls]) => <li key={nome} className="flex items-center gap-1.5"><span aria-hidden className={`h-3.5 w-3.5 rounded ring-1 ring-inset ${cls}`} />{nome}</li>)}
      </ul>
      <p className="text-xs text-slate-500">✔ é horário livre. Arraste o nome do aluno para remarcar; a caixinha marca presença quando chega o horário.</p>

      {toast && <Aviso msg={toast.t} ok={toast.ok} />}

      {escolherAluno && <EscolherAluno veiculoId={veiculo.id} quando={escolherAluno.quando} onFechar={() => setEscolherAluno(null)} onEscolher={(id) => { const e = escolherAluno; setEscolherAluno(null); marcar(e.data, e.hora, e.quando, id); }} />}

      {impedimentos && (
        <ImpedimentosModal titulo={impedimentos.titulo} lista={impedimentos.lista} grupos={impedimentos.grupos} onFechar={() => setImpedimentos(null)} />
      )}

      {confirmar && (
        <Minitela titulo="Confirmar instrutor" onFechar={() => setConfirmar(null)}>
          <div className="space-y-4 p-4">
            <p className="text-sm text-slate-800">{confirmar.msg}</p>
            <div className="flex justify-end gap-2">
              <button className={btn2Cls} onClick={() => setConfirmar(null)}>Cancelar</button>
              <button className={btnCls} autoFocus onClick={() => { const a = confirmar.acao; setConfirmar(null); a(); }}>Prosseguir</button>
            </div>
          </div>
        </Minitela>
      )}

      {selAula && info && (
        <Minitela titulo={nomeAluno(selAula.alunoId)} subtitulo={`${info.quando} · ${veic ? nomeVeiculo(veic) : ""} · instrutor ${state.funcionarios.find((f) => f.id === selAula.instrutorId)?.nome ?? "—"} · ${selAula.cidade}`} onFechar={fechar}>
          {modo !== "marcar" || selAula.status !== "agendada" ? (
            <div className="space-y-2 p-4 text-sm">
              <p>Situação da aula: <Badge tom="info">{selAula.status}</Badge></p>
              {(selAula.status === "realizada" || selAula.status === "falta") && <button className={`${btn2Cls} !py-1`} onClick={() => { if (presenca(selAula.id, "desfazer")) fechar(); }}>Desfazer presença/falta</button>}
              {selAula.remarcacoes?.length ? <p className="text-xs text-slate-500">Remarcada {selAula.remarcacoes.length}× (antes: {selAula.remarcacoes.map((x) => quandoTxt(x.de)).join(", ")})</p> : null}
              {modo === "detalhes" && <p className="text-xs text-slate-500">Para desmarcar ou mudar o horário, troque “Ao clicar” para “Marcar / desmarcar”.</p>}
            </div>
          ) : (<>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2 text-xs">
              <span className="text-slate-500">Presença:</span>
              <button className={`${btn2Cls} !py-1`} disabled={!aulaComecou(selAula, agora)} onClick={() => { if (presenca(selAula.id, "realizada")) fechar(); }}>✓ Realizada</button>
              <button className={`${btn2Cls} !py-1`} disabled={!aulaComecou(selAula, agora)} onClick={() => { if (presenca(selAula.id, "falta")) fechar(); }}>Faltou</button>
              {!aulaComecou(selAula, agora) && <span className="text-slate-400">libera no horário da aula</span>}
            </div>
            <div className="space-y-2 border-b border-slate-100 px-4 py-3">
              <p className="text-xs font-semibold text-slate-500">Mudar horário</p>
              <div className="flex flex-wrap items-center gap-2">
                <select className={`${selCls} !w-36`} value={novaHora} onChange={(e) => setNovaHora(e.target.value)} aria-label="Novo horário">
                  <option value="">Novo horário…</option>
                  {horas.filter((h) => h !== selAula.hora).map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
                <button className={btnCls} disabled={!novaHora} onClick={mudarHorario}>Mudar</button>
              </div>
              {mesmas.length > 1 && <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Mudar também as próximas {mesmas.length - 1} aula(s) dele às {selAula.hora} neste veículo</label>}
              <p className="text-[11px] text-slate-400">Também dá para arrastar o nome do aluno na grade.</p>
            </div>
            {erroPrazo && (
              <div className="space-y-2 border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <p>{erroPrazo.msg}</p>
                {u.gerencia ? <button className={btnCls} onClick={() => desmarcar(erroPrazo.motivo, u.id)}>Autorizar e desmarcar ({erroPrazo.motivo})</button> : <p className="text-xs">Peça a um gerente ou gestor para autorizar.</p>}
              </div>
            )}
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-100 text-xs text-slate-600"><th className="px-4 py-2 text-left font-semibold">Motivo</th><th className="px-4 py-2 text-right font-semibold">Desmarcar</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-2"><input className={inputCls} placeholder="Digite um novo motivo" maxLength={80} value={livre} onChange={(e) => setLivre(e.target.value)} aria-label="Novo motivo" /></td>
                  <td className="px-4 py-2 text-right"><button className={btnCls} disabled={livre.trim().length < 5} onClick={() => desmarcar(livre.trim())}>Desmarcar</button></td>
                </tr>
                {MOTIVOS_DESMARCAR.map((m) => (
                  <tr key={m} className="hover:bg-slate-50">
                    <td className="px-4 py-2 text-slate-700">{m}</td>
                    <td className="px-4 py-2 text-right"><button className={`${btn2Cls} !py-1`} onClick={() => desmarcar(m)} aria-label={`Desmarcar: ${m}`}>Desmarcar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>)}
        </Minitela>
      )}

      {info && !selAula && (
        <Minitela titulo={info.quando} onFechar={fechar}><p className="p-4 text-sm text-slate-700">{explicar(info.c, { veiculo: nomeV })}</p></Minitela>
      )}
    </div>
  );
}
