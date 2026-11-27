"use client";
import { IconeVeiculo } from "@/components/IconeVeiculo";
import { modalidadeDoVeiculo } from "@/domain/modalidades";
import { Fragment, useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, Chips, Secao, Simulado } from "@/components/ui";
import {
  NOME_EXAME, adicionarPreLista, bloqueioCategoria, saldoAluno, agendarAula, aulasDoAluno, cancelarAula, compativel, desmarcarExame, estadoSlot, examesDoAluno, horariosDaGrade, marcarExame,
  aulaComecou, marcarAvisado, podeAgendarAula, registrarPresenca, definirResultadoExame, requisitosExame, sugerirHorarios, teoricoAprovado, conferirAula, avisoInstrutor, type Sugestao,
} from "@/domain/agenda";
import { abertoRecebivel, carteira, podeAgendar } from "@/domain/finance";
import { HOJE, agoraTexto } from "@/domain/relogio";
import { todasCidades } from "@/domain/cadastro";
import type { Aluno, Cidade, StatusAula, StatusExame, TipoExame } from "@/domain/types";
import { rotuloCategoria, rotuloModalidade } from "@/lib/categorias";
import { addDays, brl, primeiroNome } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { Anotacoes } from "./Anotacoes";
import { AGORA, CampoLocalProva, diaLabel, diasAFrente, nomeCurto, nomeVeiculo } from "@/components/fase4/shared";

const SEM = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** Abre uma página simples para imprimir (ou salvar em PDF pelo navegador). */
function janelaImpressao(titulo: string, corpo: string) {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#111}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px 8px;font-size:13px;text-align:left}th{background:#eee}h1{font-size:18px}p{font-size:14px;line-height:1.6}</style></head><body>${corpo}<script>window.onload=function(){window.print()}<\/script></body></html>`);
  w.document.close();
}
function imprimir(titulo: string, linhas: string[][], cab: string[]) {
  janelaImpressao(titulo, `<h1>${esc(titulo)}</h1><table><thead><tr>${cab.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${linhas.map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
}
function declaracaoExame(nome: string, exame: string, dia: string, hora: string, local: string) {
  janelaImpressao("Declaração de exame", `<h1>Declaração</h1><p>Declaramos, para os devidos fins, que <strong>${esc(nome)}</strong> possui <strong>${esc(exame)}</strong> marcado para <strong>${esc(dia)}</strong> às <strong>${esc(hora)}</strong>${local ? `, em ${esc(local)}` : ""}.</p><p style="margin-top:60px">______________________________<br>Assinatura / carimbo da autoescola</p><p style="font-size:11px;color:#666">Modelo simples gerado pelo sistema.</p>`);
}
function declaracao(nome: string, aulasFeitas: string[]) {
  janelaImpressao("Declaração de aulas", `<h1>Declaração</h1><p>Declaramos, para os devidos fins, que <strong>${esc(nome)}</strong> compareceu às seguintes aulas práticas:</p><ul>${aulasFeitas.map((x) => `<li>${esc(x)}</li>`).join("") || "<li>Nenhuma aula realizada até o momento.</li>"}</ul><p style="margin-top:60px">______________________________<br>Assinatura / carimbo da autoescola</p><p style="font-size:11px;color:#666">Modelo simples gerado pelo sistema.</p>`);
}
const TOM_AULA: Record<StatusAula, "info" | "ok" | "alta" | "baixa"> = { agendada: "info", realizada: "ok", falta: "alta", cancelada: "baixa" };
const TOM_EXAME: Record<StatusExame, "info" | "ok" | "alta" | "media" | "baixa"> = { marcado: "info", aprovado: "ok", reprovado: "alta", ausente: "media", desmarcado: "baixa" };

// ---------------------------------------------------------------- Prática
export function TabPratica({ aluno, abrirAgenda, modalidade }: { aluno: Aluno; abrirAgenda: boolean; /** tipo de aula escolhido na ficha: abre já nos veículos dele */ modalidade?: string }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [aberto, setAberto] = useState(abrirAgenda);
  const [modo, setModo] = useState<"sugestoes" | "manual">(modalidade ? "manual" : "sugestoes");
  const [dia, setDia] = useState(diasAFrente(state, 2)[1] ?? HOJE);
  const [veiculoId, setVeiculoId] = useState(() => (modalidade ? state.frota.veiculos.find((v) => v.ativo && modalidadeDoVeiculo(v) === modalidade && !bloqueioCategoria(state, aluno.id, v))?.id ?? "" : ""));
  const [instrutor, setInstrutor] = useState("");
  const [hora, setHora] = useState("");
  const [erroPrazo, setErroPrazo] = useState<{ id: string; msg: string } | null>(null);
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [just, setJust] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [filtroAulas, setFiltroAulas] = useState<"futuras" | "todas">("todas");
  const [porCategoria, setPorCategoria] = useState(false);

  const instrutores = state.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor");
  const aulas = aulasDoAluno(state, aluno.id);
  const sd = saldoAluno(state, aluno.id, HOJE);
  const ordenadas = [...aulas].sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora));
  const numeradas = ordenadas.map((a, i) => ({ a, n: i + 1, v: state.frota.veiculos.find((x) => x.id === a.veiculoId) }));
  const visiveis = numeradas.filter(({ a }) => filtroAulas === "todas" || a.data >= HOJE);
  const grupos = porCategoria ? [...new Set(visiveis.map(({ v }) => v?.categoria ?? ""))].map((cat) => ({ cat, itens: visiveis.filter(({ v }) => (v?.categoria ?? "") === cat) })) : [{ cat: "", itens: visiveis }];
  const fin = podeAgendar(state, aluno.id, HOJE);
  const regra = podeAgendarAula(state, aluno.id);
  const bloqueio = !fin.ok ? fin.motivo : !regra.ok ? regra.motivo : sd.livres < 1 ? "Sem aulas liberadas em nenhuma categoria (verifique os pagamentos)." : null;
  const veiculos = state.frota.veiculos.filter((v) => v.ativo && !bloqueioCategoria(state, aluno.id, v) && (!modalidade || modalidadeDoVeiculo(v) === modalidade)); // só os compatíveis com o que o aluno tem
  const incompativeis = state.frota.veiculos.filter((v) => v.ativo).map((v) => ({ v, motivo: bloqueioCategoria(state, aluno.id, v)?.msg })).filter((x) => x.motivo);
  const vinc = state.frota.vinculos.find((x) => x.veiculoId === veiculoId)?.instrutorId ?? "";
  const ins = instrutor || vinc;
  const [confirmou, setConfirmou] = useState("");
  const chave = `${ins}|${veiculoId}|${dia}|${hora}`;
  const aviso = veiculoId && ins && hora ? avisoInstrutor(state, ins, veiculoId, dia, hora) : null;
  const motivos = veiculoId && ins && hora ? conferirAula(state, { alunoId: aluno.id, instrutorId: ins, veiculoId, data: dia, hora, hoje: HOJE, usuarioId: u.id, confirmarOutraCidade: !!aviso && confirmou === chave }) : [];
  const motivo = motivos[0] ?? null;
  const sugestoes: Sugestao[] = aberto && !bloqueio && modo === "sugestoes" ? sugerirHorarios(state, { alunoId: aluno.id, hoje: HOJE, usuarioId: u.id, max: 6 }) : [];

  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });
  const agendar = (d: { veiculoId: string; instrutorId: string; data: string; hora: string }) => {
    const r = run((s) => agendarAula(s, { alunoId: aluno.id, ...d, hoje: HOJE, usuarioId: u.id, confirmarOutraCidade: !!aviso && confirmou === chave }));
    out(r, `Aula agendada: ${diaLabel(d.data)} às ${d.hora}.`);
    if (r.ok) { setHora(""); setAberto(false); }
  };
  const cancelar = (id: string, autorizado?: string) => {
    const r = run((s) => cancelarAula(s, id, { agora: AGORA, justificativa: just, porId: u.id, autorizadoPorId: autorizado }));
    if (!r.ok && /Prazo para desmarcar/.test(r.erro)) setErroPrazo({ id, msg: r.erro });
    else { setErroPrazo(null); out(r, "Aula desmarcada: o crédito foi devolvido."); if (r.ok) { setCancelando(null); setJust(""); } }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">{sd.porCategoria.length === 0 ? <p className="text-sm text-slate-500">Sem aulas práticas contratadas.</p> : sd.porCategoria.map((c) => <div key={`${c.categoria}${c.cambio ?? ""}`} className="rounded-xl border border-slate-200 px-3 py-2 text-sm"><p className="flex items-center gap-2 text-xs text-slate-600"><IconeVeiculo categoria={c.categoria} className="h-5 w-8 text-orange-700" /> {rotuloModalidade(c.categoria, c.cambio)}</p><p><strong className="text-lg">{c.livres}</strong> <span className="text-xs text-slate-500">livres · {c.utilizadas} usadas · {c.bloqueadas} bloq. · {c.marcadas} marc.</span></p></div>)}</div>
        <button className={btnCls} disabled={!!bloqueio} onClick={() => setAberto(!aberto)}>{aberto ? "Fechar agenda" : <><Icone nome="calendar" className="h-4 w-4 shrink-0" /> Agendar aula</>}</button>
      </div>
      {bloqueio && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">⏳ {bloqueio}</p>}
      <Aviso msg={msg.t} ok={msg.ok} />

      {aberto && !bloqueio && (
        <Card title="Agendar aula prática">
          <div className="space-y-4">
            <Chips small label="Como agendar" value={modo} onChange={setModo} options={[{ id: "sugestoes", label: <><Icone nome="zap" className="h-4 w-4 shrink-0" /> Sugestões (mais rápido)</> }, { id: "manual", label: <><Icone nome="hand" className="h-4 w-4 shrink-0" /> Escolher dia, veículo e horário</> }]} />
            {modo === "sugestoes" && (
              <div>
                {sugestoes.length === 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Nenhum horário viável nos próximos 14 dias. Tente escolher manualmente.</p>}
                <ul className="divide-y divide-slate-100">
                  {sugestoes.map((x) => (
                    <li key={`${x.data}${x.hora}${x.veiculoId}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <span><strong>{diaLabel(x.data)} · {x.hora}</strong> <span className="text-xs text-slate-500">{nomeVeiculo(state.frota.veiculos.find((v) => v.id === x.veiculoId)!)} · {primeiroNome(nomeFunc(state, x.instrutorId))} · {x.cidade}</span></span>
                      <button className={btnCls} onClick={() => agendar({ veiculoId: x.veiculoId, instrutorId: x.instrutorId, data: x.data, hora: x.hora })}>Agendar</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {modo === "manual" && (<>
              <Secao n={1} titulo="Qual dia?"><Chips small label="Dia" value={dia} onChange={(d) => { setDia(d); setHora(""); }} options={diasAFrente(state, 7).map((d) => ({ id: d, label: diaLabel(d) }))} /></Secao>
              <Secao n={2} titulo="Qual veículo?"><Chips small label="Veículo" value={veiculoId || null} onChange={(v) => { setVeiculoId(v); setInstrutor(""); setHora(""); }} options={veiculos.map((v) => ({ id: v.id, label: nomeCurto(v) }))} /></Secao>
              {incompativeis.length > 0 && <details className="text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Por que {incompativeis.length} veículo(s) não aparecem?</summary><ul className="mt-1 space-y-1">{incompativeis.map(({ v, motivo }) => <li key={v.id}><strong>{nomeCurto(v)}:</strong> {motivo}</li>)}</ul></details>}
              {veiculoId && <Secao n={3} titulo="Com qual instrutor?"><Chips small label="Instrutor" value={ins || null} onChange={setInstrutor} options={instrutores.map((i) => ({ id: i.id, label: `${primeiroNome(i.nome)}${i.id === vinc ? " (do veículo)" : ""}` }))} /></Secao>}
              {veiculoId && ins && (
                <Secao n={4} titulo="Que horário?">
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                    {horariosDaGrade(state, veiculoId, "padrao").map((h) => {
                      const e = estadoSlot(state, veiculoId, dia, h);
                      const livre = e.tipo === "livre";
                      return <button key={h} type="button" disabled={!livre} aria-pressed={h === hora} onClick={() => setHora(h)} title={livre ? "Livre" : e.tipo} className={`rounded-lg border px-2 py-1.5 text-xs font-medium ${!livre ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through" : h === hora ? "border-orange-600 bg-orange-700 text-white" : "border-slate-300 bg-white hover:border-orange-400"}`}>{h}</button>;
                    })}
                  </div>
                  <p className="text-xs text-slate-500">Riscado = veículo ocupado, em viagem ou fora da cidade.</p>
                </Secao>
              )}
              {motivos.length > 0 && <ul role="alert" className="space-y-1 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{motivos.map((m) => <li key={m} className="flex items-start gap-1.5"><Icone nome="ban" className="mt-0.5 h-4 w-4 shrink-0" /> {m}</li>)}</ul>}
              {aviso && <label className="flex items-start gap-2 text-sm text-amber-900"><input type="checkbox" className="mt-1" checked={confirmou === chave} onChange={(e) => setConfirmou(e.target.checked ? chave : "")} /> {aviso.replace(" Deseja prosseguir?", "")} Confirmo que é com este instrutor.</label>}
              <button className={btnCls} disabled={!hora || !!motivo} onClick={() => agendar({ veiculoId, instrutorId: ins, data: dia, hora })}>Confirmar agendamento</button>
            </>)}
          </div>
        </Card>
      )}

      <Card title="Grade prática">
        <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
          <span className="font-semibold">Opções de impressão:</span>
          <label className="flex items-center gap-1.5"><input type="radio" name="filtro-aulas" className="accent-orange-600" checked={filtroAulas === "futuras"} onChange={() => setFiltroAulas("futuras")} /> Somente aulas futuras</label>
          <label className="flex items-center gap-1.5"><input type="radio" name="filtro-aulas" className="accent-orange-600" checked={filtroAulas === "todas"} onChange={() => setFiltroAulas("todas")} /> Todas as aulas</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-orange-600" checked={porCategoria} onChange={(e) => setPorCategoria(e.target.checked)} /> Separar por categoria</label>
        </div>
        {visiveis.length === 0 && <p className="rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Nenhuma aula {filtroAulas === "futuras" ? "futura " : ""}agendada.</p>}
        {grupos.map((g) => (
          <div key={g.cat || "todas"} className="mb-3 overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.06]">
            {porCategoria && <p className="bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-600">{rotuloCategoria(g.cat)}</p>}
            <table className="w-full min-w-[44rem] text-sm">
              <thead className="bg-slate-50"><tr>{["Qtd", "Cat", "Sem", "Data", "Hora", "Instrutor", "Veículo", "Presença", "Desmarcar"].map((h) => <th key={h} className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {g.itens.map(({ a, n, v }) => (
                  <tr key={a.id} className={a.status === "cancelada" ? "text-slate-400 line-through" : ""}>
                    <td className="px-2 py-2 tabular-nums">{n}</td>
                    <td className="px-2 py-2 font-semibold">{v?.categoria ?? "—"}</td>
                    <td className="px-2 py-2 text-xs uppercase">{SEM[new Date(`${a.data}T12:00:00Z`).getUTCDay()]}</td>
                    <td className="px-2 py-2">{data(a.data)}</td>
                    <td className="px-2 py-2">{a.hora}</td>
                    <td className="px-2 py-2">{nomeFunc(state, a.instrutorId)}</td>
                    <td className="px-2 py-2 text-xs">{v ? `${v.marca} – ${v.modelo} – ${v.placa}` : "—"}</td>
                    <td className="px-2 py-2">
                      {a.status === "agendada" && !aulaComecou(a, agoraTexto()) ? <Badge tom="info">agendada</Badge> : a.status === "agendada"
                        ? <span className="flex gap-1"><button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => out(run((s) => registrarPresenca(s, a.id, "realizada", agoraTexto())), "Presença registrada.")}>Compareceu</button><button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => out(run((s) => registrarPresenca(s, a.id, "falta", agoraTexto())), "Falta registrada.")}>Faltou</button></span>
                        : <Badge tom={TOM_AULA[a.status]}>{a.status === "realizada" ? "compareceu" : a.status}</Badge>}
                    </td>
                    <td className="px-2 py-2">{a.status === "agendada" && <button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => { setCancelando(cancelando === a.id ? null : a.id); setErroPrazo(null); }}>Desmarcar</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {aulas.filter((x) => cancelando === x.id).map((a) => (
          <div key={a.id} className="mb-2 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <input className={`${inputCls} !w-72`} placeholder="Motivo da desmarcação (obrigatório)" maxLength={120} value={just} onChange={(e) => setJust(e.target.value)} />
            <button className={btnCls} disabled={just.trim().length < 5} onClick={() => cancelar(a.id)}>Confirmar desmarcação</button>
          </div>
        ))}
        {erroPrazo && (
          <div className="mb-2 space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <p>{erroPrazo.msg}</p>
            {u.gerencia ? <button className={btnCls} onClick={() => cancelar(erroPrazo.id, u.id)}>Autorizar e cancelar</button> : <p className="text-xs">Peça a um gerente ou gestor para autorizar.</p>}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={btn2Cls} onClick={() => imprimir(`Grade prática — ${aluno.nome}`, visiveis.map(({ a, n, v }) => [String(n), v?.categoria ?? "", SEM[new Date(`${a.data}T12:00:00Z`).getUTCDay()], data(a.data), a.hora, nomeFunc(state, a.instrutorId), v ? `${v.marca} - ${v.modelo} - ${v.placa}` : "", a.status]), ["Qtd", "Cat", "Sem", "Data", "Hora", "Instrutor", "Veículo", "Situação"])}>Imprimir / PDF</button>
          <button className={btn2Cls} onClick={() => declaracao(aluno.nome, aulas.filter((x) => x.status === "realizada").map((a) => `${data(a.data)} às ${a.hora}`))}>Declaração</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Desmarcar com menos horas que o prazo das Regras exige autorização. Cancelar devolve o crédito (política ainda pendente).</p>
      </Card>

      <Anotacoes aluno={aluno} />
    </div>
  );
}

// ---------------------------------------------------------------- Exames
const TIPOS_FORM: TipoExame[] = ["medico", "teorico", "pratico", "toxicologico"];
export function TabExames({ aluno, abrirForm }: { aluno: Aluno; abrirForm: boolean }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [aberto, setAberto] = useState(abrirForm);
  const [tipo, setTipo] = useState<TipoExame>(teoricoAprovado(state, aluno.id) ? "pratico" : "teorico");
  const [f, setF] = useState({ data: addDays(HOJE, 14), hora: "08:00", cidade: (todasCidades(state).find((c) => aluno.endereco?.cidade?.includes(c)) ?? todasCidades(state)[0] ?? "") as Cidade, local: "", protocolo: "", veiculoId: "" });
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [hist, setHist] = useState<string | null>(null);
  const exames = examesDoAluno(state, aluno.id);
  const cr = carteira(state, aluno.id);
  const linha = (s: "exame_teorico" | "exame_pratico") => cr.find((l) => l.servico === s);
  const veiculos = state.frota.veiculos.filter((v) => v.ativo && v.tipo !== "simulador" && compativel(state, aluno.id, v));
  const pre = tipo === "teorico" || tipo === "pratico" ? requisitosExame(state, aluno.id, tipo, HOJE) : null;

  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });
  const marcar = () => {
    const r = run((s) => marcarExame(s, { alunoId: aluno.id, tipo, data: f.data, hora: f.hora, cidade: f.cidade, local: f.local, protocolo: f.protocolo, veiculoId: tipo === "pratico" ? f.veiculoId : undefined, hoje: HOJE, usuarioId: u.id }));
    out(r, tipo === "teorico" || tipo === "pratico" ? "Exame marcado oficialmente: crédito consumido." : "Exame marcado oficialmente.");
    if (r.ok) { setAberto(false); setF({ ...f, local: "", protocolo: "" }); }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 text-sm">
        {(["exame_teorico", "exame_pratico"] as const).map((s) => <div key={s} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-slate-500">Crédito de exame {s === "exame_teorico" ? "teórico" : "prático"}</p><p className="text-2xl font-semibold tracking-tight text-slate-900">{linha(s)?.disponivel ?? 0}<span className="text-xs font-normal text-slate-500"> disponível de {linha(s)?.contratado ?? 0}</span></p></div>)}
      </div>
      {aluno.toxicologicoVenc && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Toxicológico: coleta {aluno.toxicologicoColeta ? data(aluno.toxicologicoColeta) : "—"} · válido até <strong>{data(aluno.toxicologicoVenc)}</strong></p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">Pré-lista não consome crédito: só a marcação oficial com protocolo.</p>
        <button className={btnCls} onClick={() => setAberto(!aberto)}>{aberto ? "Fechar" : <><Icone nome="square-pen" className="h-4 w-4 shrink-0" /> Marcar exame</>}</button>
      </div>
      <Aviso msg={msg.t} ok={msg.ok} />

      {aberto && (
        <Card title="Marcação oficial de exame">
          <div className="space-y-4">
            <Secao titulo="Qual exame?"><Chips label="Tipo" value={tipo} onChange={setTipo} options={TIPOS_FORM.map((t) => ({ id: t, label: NOME_EXAME[t].replace("Exame ", "") }))} /></Secao>
            {pre && <div className="rounded-lg bg-slate-50 p-3 text-sm"><p className="mb-1 text-xs font-medium text-slate-600">Conferência de requisitos</p><ul className="space-y-0.5">{pre.itens.map((i) => <li key={i.rotulo}>{i.ok ? <Icone nome="check-circle" className="inline h-4 w-4 text-emerald-700" /> : <Icone nome="x-circle" className="inline h-4 w-4 text-red-500" />} {i.rotulo}</li>)}</ul></div>}
            <Secao titulo="Data e hora"><div className="flex flex-wrap items-center gap-2"><Chips small label="Data rápida" value={[7, 14, 21, 30].map((n) => addDays(HOJE, n)).find((d) => d === f.data) ?? null} onChange={(v) => setF({ ...f, data: v })} options={[7, 14, 21, 30].map((n) => ({ id: addDays(HOJE, n), label: `Em ${n} dias` }))} /><input type="date" className={`${inputCls} !w-40`} min={u.pode("retroativo") ? undefined : HOJE} aria-label="Data do exame" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /><input type="time" className={`${inputCls} !w-28`} aria-label="Horário do exame" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></div></Secao>
            {tipo === "teorico" || tipo === "pratico"
              ? <Secao titulo="Local da prova"><CampoLocalProva tipo={tipo} cidade={f.cidade} value={f.local} onPick={(l, c) => setF({ ...f, local: l, cidade: c })} onText={(v) => setF({ ...f, local: v })} inputClass={inputCls} />{!f.cidade && <p className="mt-1 text-xs text-slate-500">Escolha um dos locais acima para definir a cidade.</p>}</Secao>
              : <Secao titulo="Cidade"><Chips small label="Cidade" value={f.cidade} onChange={(c) => setF({ ...f, cidade: c })} options={todasCidades(state).map((c) => ({ id: c, label: c }))} /></Secao>}
            {tipo === "pratico" && <Secao titulo="Veículo do exame"><Chips small label="Veículo do exame" value={f.veiculoId || null} onChange={(v) => setF({ ...f, veiculoId: v })} options={veiculos.map((v) => ({ id: v.id, label: nomeCurto(v) }))} /></Secao>}
            <div className="grid gap-2 sm:grid-cols-2">{tipo !== "teorico" && tipo !== "pratico" && <input className={inputCls} placeholder="Local" maxLength={60} value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} />}<input className={inputCls} placeholder="Protocolo do Detran" maxLength={30} value={f.protocolo} onChange={(e) => setF({ ...f, protocolo: e.target.value })} /></div>
            <div className="flex flex-wrap gap-2">
              <button className={btnCls} onClick={marcar}>Registrar marcação oficial</button>
              {(tipo === "teorico" || tipo === "pratico") && <button className={btn2Cls} onClick={() => out(run((s) => adicionarPreLista(s, { alunoId: aluno.id, tipo, hoje: HOJE, usuarioId: u.id })), "Adicionado à pré-lista (sem consumir crédito).")}><Icone nome="clipboard-list" className="h-4 w-4 shrink-0" /> Só pré-lista</button>}
            </div>
          </div>
        </Card>
      )}

      <Card title={`Exame(s) (${exames.length})`}>
        <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.06]">
          <table className="w-full min-w-[52rem] text-sm">
            <thead className="bg-slate-50"><tr>{["Descrição", "Data", "Hora", "Veículo", "Resultado", "Histórico", "Avisado", "Imprimir"].map((h) => <th key={h} className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {exames.length === 0 && <tr><td colSpan={8} className="px-2 py-4 text-center text-slate-400">Nenhum exame marcado.</td></tr>}
              {exames.map((e) => (<Fragment key={e.id}>
                <tr className={e.status === "desmarcado" ? "text-slate-400 line-through" : ""}>
                  <td className="px-2 py-2"><span className="font-medium">{NOME_EXAME[e.tipo]}</span><span className="block text-[11px] text-slate-500">{e.cidade}{e.local ? ` · ${e.local}` : ""}{e.protocolo ? ` · protocolo ${e.protocolo}` : ""}</span></td>
                  <td className="px-2 py-2 whitespace-nowrap">{data(e.data)}</td>
                  <td className="px-2 py-2">{e.hora}</td>
                  <td className="px-2 py-2 text-xs">{e.veiculoId ? nomeCurto(state.frota.veiculos.find((v) => v.id === e.veiculoId)!) : "—"}</td>
                  <td className="px-2 py-2">
                    {e.status === "marcado"
                      ? <span className="flex flex-wrap gap-1"><button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => out(run((s) => definirResultadoExame(s, e.id, "aprovado", { usuarioId: u.id, agora: agoraTexto() })), "Resultado registrado: aprovado.")}>Aprovado</button><button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => out(run((s) => definirResultadoExame(s, e.id, "reprovado", { usuarioId: u.id, agora: agoraTexto() })), "Resultado registrado: reprovado.")}>Reprovado</button><button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => out(run((s) => definirResultadoExame(s, e.id, "ausente", { usuarioId: u.id, agora: agoraTexto() })), "Resultado registrado: ausente.")}>Ausente</button><button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => out(run((s) => desmarcarExame(s, e.id)), "Exame desmarcado.")}>Desmarcar</button></span>
                      : <span className="flex flex-wrap items-center gap-1"><Badge tom={TOM_EXAME[e.status]}>{e.status}</Badge>{e.novaTentativaPendente && <Badge tom="alta">nova tentativa pendente</Badge>}</span>}
                  </td>
                  <td className="px-2 py-2"><button type="button" aria-label="Ver histórico do exame" className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700 hover:bg-orange-200" onClick={() => setHist(hist === e.id ? null : e.id)}>H</button></td>
                  <td className="px-2 py-2"><input type="checkbox" className="h-4 w-4 accent-orange-600" aria-label="Aluno avisado" checked={!!e.avisado} disabled={e.status === "desmarcado"} onChange={(ev) => out(run((s) => marcarAvisado(s, e.id, ev.target.checked)), ev.target.checked ? "Marcado como avisado." : "Aviso desmarcado.")} /></td>
                  <td className="px-2 py-2"><button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => declaracaoExame(aluno.nome, NOME_EXAME[e.tipo], data(e.data), e.hora, e.local)}>Declaração</button></td>
                </tr>
                {hist === e.id && <tr><td colSpan={8} className="bg-slate-50 px-3 py-2 text-xs text-slate-600"><p className="font-semibold">Histórico</p><ul className="mt-1 space-y-0.5"><li>{data(e.data)} · exame marcado{e.protocolo ? ` (protocolo ${e.protocolo})` : ""} por {nomeFunc(state, e.criadoPorId)}</li>{(e.historico ?? []).map((h, i) => <li key={i}>{data(h.em)} · {h.texto}</li>)}</ul></td></tr>}
              </Fragment>))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex justify-center"><button className={btnCls} onClick={() => { setAberto(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Cadastrar exame</button></div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- WhatsApp (envio manual)
export function TabWhatsapp({ aluno }: { aluno: Aluno }) {
  const { state } = useStore();
  const nome = primeiroNome(aluno.nome);
  const venc = state.fin.recebiveis.filter((r) => r.alunoId === aluno.id && !r.substituidoPor && abertoRecebivel(r) > 0 && r.vencimento < HOJE).sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  const aula = aulasDoAluno(state, aluno.id).find((a) => a.status === "agendada" && a.data >= HOJE);
  const exame = examesDoAluno(state, aluno.id).find((e) => e.status === "marcado");
  const modelos = [
    { id: "bv", titulo: "Boas-vindas", texto: `Olá, ${nome}! Seja bem-vindo(a) à autoescola. Seu ID de aluno é ${aluno.codigo}. Qualquer dúvida, é só chamar.` },
    venc && { id: "pg", titulo: "Parcela vencida", texto: `Olá, ${nome}. Identificamos a parcela “${venc.descricao}” de ${brl(abertoRecebivel(venc))}, vencida em ${data(venc.vencimento)}. Podemos ajudar a regularizar?` },
    aula && { id: "au", titulo: "Lembrete de aula", texto: `Olá, ${nome}! Sua aula prática está marcada para ${diaLabel(aula.data)} às ${aula.hora} (${aula.cidade}) com ${nomeFunc(state, aula.instrutorId)}.` },
    exame && { id: "ex", titulo: "Lembrete de exame", texto: `Olá, ${nome}! Seu ${NOME_EXAME[exame.tipo].toLowerCase()} está marcado para ${data(exame.data)} às ${exame.hora}, em ${exame.cidade} (${exame.local}). Leve um documento com foto.` },
  ].filter(Boolean) as { id: string; titulo: string; texto: string }[];
  const fone = aluno.telefone.replace(/\D/g, "");

  return (
    <div className="space-y-3">
      <Simulado>Envio MANUAL: o botão abre o WhatsApp com a mensagem pronta; nada é enviado automaticamente. A integração oficial fica para o futuro.</Simulado>
      {modelos.map((m) => (
        <Card key={m.id} title={m.titulo}>
          <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm">{m.texto}</p>
          <a className={`${btnCls} mt-3 inline-block`} href={`https://wa.me/55${fone}?text=${encodeURIComponent(m.texto)}`} target="_blank" rel="noreferrer"><Icone nome="message" className="h-4 w-4 shrink-0" /> Abrir WhatsApp</a>
        </Card>
      ))}
    </div>
  );
}
