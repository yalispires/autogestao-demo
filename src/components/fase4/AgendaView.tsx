"use client";
import { IconeVeiculo, SeloVeiculo } from "@/components/IconeVeiculo";
import { ChevronDown, ChevronUp } from "lucide-react";
import { BotaoEncaixe } from "@/components/dash/Encaixe";
import { DisponibilidadeDoAluno } from "@/components/dash/Disponibilidade";
import { Icone } from "@/components/Icone";
import { useMemo, useState } from "react";
import { Badge, Card, Mais, PageHeader, Abas } from "@/components/ui";
import { avisoInstrutor, bloqueioCategoria, exibirVeiculo, horariosDaGrade, planejarAulas, saldoAluno, saldoCategoria, veiculosVisiveis } from "@/domain/agenda";
import { cambioDo } from "@/domain/cambio";
import { estadiasDoVeiculo, localizacaoVeiculo } from "@/domain/frota";
import { HOJE, agoraTexto } from "@/domain/relogio";
import type { Resultado } from "@/domain/types";
import { rotuloCategoria, rotuloModalidade } from "@/lib/categorias";
import { addDays } from "@/lib/money";
import { hhmmDe, minDoDia } from "@/lib/tempo";
import { Aviso, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { GradeSemanal } from "./GradeSemanal";
import { Asterisco, SeletorAluno, diaLabel, nomeInstrutor, nomeVeiculo } from "./shared";


function Saldo({ alunoId }: { alunoId: string }) {
  const { state } = useStore();
  const s = saldoAluno(state, alunoId, HOJE);
  return (
    <div className="space-y-3">
      {s.porCategoria.length === 0 ? <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Este aluno não tem aulas práticas contratadas.</p> : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {s.porCategoria.map((c) => (
            <div key={`${c.categoria}${c.cambio ?? ""}`} className={`rounded-xl border bg-white p-3 ${c.livres === 0 ? "border-amber-200" : "border-slate-200"}`}>
              <p className="flex items-center gap-2 text-xs font-medium text-slate-600"><IconeVeiculo categoria={c.categoria} className="h-5 w-8 text-orange-700" /> {rotuloModalidade(c.categoria, c.cambio)}</p>
              <p className={`mt-0.5 text-2xl font-semibold ${c.livres === 0 ? "text-amber-800" : "text-emerald-700"}`}>{c.livres} <span className="text-sm font-normal text-slate-500">{c.livres === 1 ? "aula livre" : "aulas livres"}</span></p>
              <p className="text-[11px] text-slate-500">de {c.contratadas} · {c.utilizadas} usadas · {c.bloqueadas} bloqueadas · {c.marcadas} marcadas</p>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-500">{s.categorias ? `Categoria(s) cadastrada(s): ${s.categorias.map(rotuloCategoria).join(", ")}` : "Sem categoria cadastrada"}{s.atraso ? " · " : ""}{s.atraso && <Asterisco />}</p>
      {s.motivoBloqueio && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">⏳ {s.motivoBloqueio}</p>}
    </div>
  );
}

export function AgendaView() {
  const { state, run, intencao } = useStore();
  const u = useUsuarioAtual();
  const [alunoId, setAlunoId] = useState("");
  const [abaLocal, setAba] = useState<"grades" | "rapido" | null>(null);
  const aba = abaLocal ?? (intencao === "agenda:rapido" ? "rapido" : "grades");
  const [aberto, setAberto] = useState<string | null>(null);
  // com o aluno escolhido, os veículos que ele pode usar vêm primeiro
  const visiveis = [...veiculosVisiveis(state, u.id)].sort((a, b) => (alunoId ? Number(!!bloqueioCategoria(state, alunoId, a)) - Number(!!bloqueioCategoria(state, alunoId, b)) : 0));
  const todos = state.frota.veiculos.filter((v) => v.ativo);

  return (
    <div className="space-y-4">
      <PageHeader titulo="Agenda de aulas práticas" subtitulo="Escolha o aluno, abra a grade do veículo e clique no horário." acoes={<BotaoEncaixe />} />

      <Card title="1. Aluno">
        <div className="space-y-3">
          <SeletorAluno alunoId={alunoId} onChange={setAlunoId} />
          {alunoId && <DisponibilidadeDoAluno key={alunoId} alunoId={alunoId} />}
          {alunoId ? <Saldo alunoId={alunoId} /> : <p className="text-xs text-slate-500">Sem aluno escolhido você só consulta a agenda. Alunos com <strong>***</strong> têm parcela em atraso.</p>}
        </div>
      </Card>

      <Abas label="Modo" value={aba} onChange={setAba} options={[{ id: "grades", label: <><Icone nome="calendar" className="h-4 w-4 shrink-0" /> Grades dos veículos</> }, { id: "rapido", label: <><Icone nome="zap" className="h-4 w-4 shrink-0" /> Marcação inteligente</> }]} />

      {aba === "grades" && (<>
        <div className="space-y-2">
          {visiveis.length === 0 && <p className="text-sm text-slate-500">Nenhum veículo na sua lista. Use “Escolher veículos” abaixo.</p>}
          {visiveis.map((v) => {
            const loc = localizacaoVeiculo(state, v.id, HOJE, "12:00");
            const abertoAqui = aberto === v.id;
            const bc = alunoId ? bloqueioCategoria(state, alunoId, v) : null; // categoria não cadastrada / sem saldo
            const est = estadiasDoVeiculo(state, v.id).find((e) => (!e.ate || e.ate.slice(0, 10) >= HOJE) && e.de.slice(0, 10) <= addDays(HOJE, 14));
            return (
              <div key={v.id} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <button type="button" onClick={() => setAberto(abertoAqui ? null : v.id)} aria-expanded={abertoAqui} className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="flex min-w-0 items-center gap-3 text-sm"><SeloVeiculo tipo={v.tipo} categoria={v.categoria} /><span className="min-w-0"><strong className="block">{nomeVeiculo(v)}</strong><span className="block text-xs text-slate-500">cat. {v.categoria}{v.categoria !== "SIMULADOR" ? ` · ${v.automatico ? "automático" : "manual"}` : ""} · padrão: {nomeInstrutor(state, state.frota.vinculos.find((x) => x.veiculoId === v.id)?.instrutorId ?? "")}</span></span></span>
                  <span className="flex items-center gap-2">{bc && <Badge tom="media">{bc.tipo === "categoria" ? "não contratado" : "sem saldo"}</Badge>}{est && <Badge tom="media">em {est.cidade} {est.de.slice(8, 10)}/{est.de.slice(5, 7)}{est.ate ? ` a ${est.ate.slice(8, 10)}/${est.ate.slice(5, 7)}` : ""}</Badge>}<Badge tom={loc.emTransito ? "media" : "info"}>{loc.emTransito ? "em viagem" : loc.cidade}</Badge><span className="flex items-center gap-1 text-xs font-medium text-orange-700">{abertoAqui ? "Fechar" : "Abrir"} {abertoAqui ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</span></span>
                </button>
                {abertoAqui && bc && <p className="border-t border-slate-100 bg-amber-50 px-4 py-2 text-sm text-amber-950">{bc.msg}</p>}
                {abertoAqui && <div className="border-t border-slate-100 p-4"><GradeSemanal veiculo={v} alunoId={alunoId} /></div>}
              </div>
            );
          })}
        </div>
        <Mais resumo={`Escolher veículos que aparecem na minha lista (${visiveis.length} de ${todos.length})`}>
          <p className="text-xs text-slate-500">Cada pessoa monta a sua lista. A gerência vê todos por padrão; os demais veem os veículos da cidade da própria unidade.</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {todos.map((v) => (
              <label key={v.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-white">
                <input type="checkbox" className="h-4 w-4 accent-orange-600" checked={visiveis.some((x) => x.id === v.id)} onChange={(e) => run((s) => exibirVeiculo(s, u.id, v.id, e.target.checked))} />
                <SeloVeiculo tipo={v.tipo} categoria={v.categoria} tamanho="sm" /> {nomeVeiculo(v)} <span className="text-xs text-slate-500">· base {v.cidadeBase}</span>
              </label>
            ))}
          </div>
        </Mais>
      </>)}

      {aba === "rapido" && (alunoId ? <MarcacaoInteligente alunoId={alunoId} /> : <Card title="Marcação inteligente"><p className="text-sm text-slate-600">Escolha o aluno acima. Depois é só dizer o veículo, os dias e a faixa de horário: o sistema mostra quem pode dar as aulas e marca tudo de uma vez.</p></Card>)}
    </div>
  );
}

const DIAS = [{ n: 1, l: "Seg" }, { n: 2, l: "Ter" }, { n: 3, l: "Qua" }, { n: 4, l: "Qui" }, { n: 5, l: "Sex" }, { n: 6, l: "Sáb" }];

/** Marcação inteligente: escolhe veículo, dias da semana, faixa de horário e ritmo; o sistema mostra quem pode dar as aulas e a prévia antes de marcar. */
function MarcacaoInteligente({ alunoId }: { alunoId: string }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [veiculoId, setVeiculoId] = useState("");
  const [instrEsc, setInstrEsc] = useState("");
  const [dias, setDias] = useState<number[]>([1, 2, 3, 4, 5]);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [porDia, setPorDia] = useState(1);
  const [qtd, setQtd] = useState("");
  const [inicio, setInicio] = useState(HOJE);
  const [confirmado, setConfirmado] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);

  const veiculos = state.frota.veiculos.filter((v) => v.ativo);
  const v = veiculos.find((x) => x.id === veiculoId);
  const g = v ? state.frota.grades.find((x) => x.veiculoId === v.id) : undefined;
  const horas = v ? horariosDaGrade(state, v.id, "padrao") : [];
  const fins = g ? horas.map((h) => hhmmDe(minDoDia(h) + g.duracaoMin)) : [];
  const deEf = horas.includes(de) ? de : horas[0] ?? "07:00";
  const ateEf = fins.includes(ate) ? ate : fins[fins.length - 1] ?? "18:00";
  const bc = v ? bloqueioCategoria(state, alunoId, v) : null;
  const livres = v ? saldoCategoria(state, alunoId, v.categoria, cambioDo(v)).livres : 0;
  const qtdEf = Math.max(0, Math.min(60, Number(qtd) || Math.min(livres, 10)));
  const instrutores = state.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor");
  const diasKey = dias.join(",");
  const temBc = !!bc;
  const base = { alunoId, veiculoId, diasSemana: dias, de: deEf, ate: ateEf, porDia, qtd: qtdEf, inicio, hoje: HOJE, usuarioId: u.id, janelaDias: 45, agora: agoraTexto() };

  // quem consegue dar as aulas pedidas (conta as aulas possíveis para cada instrutor)
  const ranking = useMemo(() => {
    if (!v || bc || qtdEf === 0 || dias.length === 0) return [];
    return instrutores.map((i) => {
      const p = planejarAulas(state, { ...base, instrutorId: i.id, confirmarOutraCidade: true });
      const aviso = avisoInstrutor(state, i.id, v.id, p.aulas[0]?.data ?? inicio, p.aulas[0]?.hora ?? deEf);
      return { id: i.id, nome: i.nome.split(" ").slice(0, 2).join(" "), pode: p.aulas.length, motivo: p.pulados[0]?.motivo, aviso };
    }).sort((a, b) => b.pode - a.pode || Number(!!a.aviso) - Number(!!b.aviso));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, veiculoId, diasKey, deEf, ateEf, porDia, qtdEf, inicio, alunoId, temBc]);
  const vinc = state.frota.vinculos.find((x) => x.veiculoId === veiculoId)?.instrutorId;
  const instrutorId = ranking.some((r) => r.id === instrEsc) ? instrEsc : ranking.find((r) => r.id === vinc && r.pode > 0 && !r.aviso)?.id ?? ranking[0]?.id ?? "";
  const escolhido = ranking.find((r) => r.id === instrutorId);
  const plano = useMemo(() => (v && instrutorId && !bc && qtdEf > 0 ? planejarAulas(state, { ...base, instrutorId, confirmarOutraCidade: true }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, veiculoId, instrutorId, diasKey, deEf, ateEf, porDia, qtdEf, inicio, alunoId, temBc]);
  const precisaConfirmar = !!escolhido?.aviso && !confirmado;

  const marcar = () => {
    const r = run((s): Resultado => {
      const p = planejarAulas(s, { ...base, instrutorId, confirmarOutraCidade: true });
      return p.aulas.length ? { ok: true, state: p.state } : { ok: false, erro: p.pulados[0]?.motivo ?? "Nenhuma aula possível com essas escolhas." };
    });
    setMsg(r.ok ? { t: `${plano?.aulas.length ?? 0} aula(s) marcada(s) com ${escolhido?.nome}.`, ok: true } : { t: r.erro, ok: false });
  };
  const sel = `${inputCls} !py-1.5 text-sm`;
  const rot = (t: string) => <span className="mb-1 block text-[11px] font-semibold text-slate-500">{t}</span>;

  return (
    <div className="space-y-4">
      <Card title="Marcação inteligente">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block sm:col-span-2">{rot("Veículo")}
              <select className={sel} value={veiculoId} onChange={(e) => { setVeiculoId(e.target.value); setDe(""); setAte(""); setInstrEsc(""); setConfirmado(false); setMsg(null); }}>
                <option value="">Selecione…</option>
                {veiculos.map((x) => { const b = bloqueioCategoria(state, alunoId, x); return <option key={x.id} value={x.id} disabled={!!b}>{nomeVeiculo(x)} · {x.categoria}{x.categoria !== "SIMULADOR" ? ` · ${x.automatico ? "automático" : "manual"}` : ""}{b ? " — aluno não tem" : ""}</option>; })}
              </select>
            </label>
            <label className="block">{rot("Quantas aulas")}<input className={sel} inputMode="numeric" placeholder={String(Math.min(livres, 10))} value={qtd} onChange={(e) => setQtd(e.target.value.replace(/\D/g, "").slice(0, 2))} /></label>
            <label className="block">{rot("A partir de")}<input type="date" className={sel} min={HOJE} value={inicio} onChange={(e) => setInicio(e.target.value || HOJE)} /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">{rot("Dias da semana")}
              <div className="flex flex-wrap gap-1.5">
                {DIAS.map((d) => { const on = dias.includes(d.n); return <button key={d.n} type="button" aria-pressed={on} onClick={() => setDias(on ? dias.filter((x) => x !== d.n) : [...dias, d.n].sort())} className={`min-w-12 rounded-lg border px-2.5 py-1.5 text-sm font-medium ${on ? "border-orange-500 bg-orange-700 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{d.l}</button>; })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">{rot("De")}<select className={sel} value={deEf} disabled={!v} onChange={(e) => setDe(e.target.value)}>{horas.map((h) => <option key={h} value={h}>{h}</option>)}</select></label>
              <label className="block">{rot("Até")}<select className={sel} value={ateEf} disabled={!v} onChange={(e) => setAte(e.target.value)}>{fins.map((h) => <option key={h} value={h}>{h}</option>)}</select></label>
            </div>
            <label className="block">{rot("Aulas por dia")}
              <select className={sel} value={porDia} onChange={(e) => setPorDia(Number(e.target.value))}><option value={1}>1 por dia</option><option value={2}>2 seguidas por dia</option></select>
            </label>
          </div>
          {v && bc && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{bc.msg}</p>}
          {v && !bc && <p className="text-xs text-slate-500">O aluno tem <strong>{livres}</strong> aula(s) livre(s) para este veículo.</p>}
        </div>
      </Card>

      {v && !bc && ranking.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <Card title="Quem pode dar essas aulas">
            <ul className="space-y-1.5">
              {ranking.map((r) => {
                const pct = qtdEf ? r.pode / qtdEf : 0;
                const ativo = r.id === instrutorId;
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => { setInstrEsc(r.id); setConfirmado(false); setMsg(null); }} className={`w-full rounded-xl border px-3 py-2 text-left ${ativo ? "border-orange-400 bg-orange-50/70" : "border-slate-200 hover:bg-slate-50"}`}>
                      <span className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-slate-900">{r.nome}{r.aviso && <span className="ml-1.5 text-xs font-normal text-amber-700">outra cidade</span>}</span>
                        <span className={`text-xs font-semibold tabular-nums ${r.pode >= qtdEf ? "text-emerald-700" : r.pode > 0 ? "text-amber-700" : "text-red-700"}`}>{r.pode >= qtdEf ? "pode todas" : r.pode > 0 ? `${r.pode} de ${qtdEf}` : "não pode"}</span>
                      </span>
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${pct >= 1 ? "bg-emerald-500" : pct > 0 ? "bg-amber-400" : "bg-red-300"}`} style={{ width: `${Math.max(4, pct * 100)}%` }} /></span>
                      {r.pode === 0 && r.motivo && <span className="mt-1 block truncate text-[11px] text-slate-500" title={r.motivo}>{r.motivo}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title={`Prévia com ${escolhido?.nome ?? "—"}`}>
            {!plano || plano.aulas.length === 0 ? <p className="text-sm text-slate-600">Nenhuma aula possível com essas escolhas{plano?.pulados[0] ? `: ${plano.pulados[0].motivo}` : "."}</p> : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {plano.aulas.map((a) => <span key={a.data + a.hora} className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium tabular-nums text-emerald-800">{diaLabel(a.data)} · {a.hora}</span>)}
                </div>
                {plano.aulas.length < qtdEf && <p className="text-xs text-amber-700">Só deu para encaixar {plano.aulas.length} de {qtdEf} nos próximos 45 dias. Abra mais dias ou a faixa de horário.</p>}
                {plano.pulados.length > 0 && (
                  <Mais resumo={`Dias que ficaram de fora (${plano.pulados.length})`}>
                    <ul className="space-y-0.5 text-xs text-slate-600">{plano.pulados.slice(0, 12).map((p) => <li key={p.data}><strong>{diaLabel(p.data)}</strong> — {p.motivo}</li>)}</ul>
                  </Mais>
                )}
                {escolhido?.aviso && <label className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-orange-600" checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)} /> {escolhido.aviso.replace(" Deseja prosseguir?", "")} Confirmo marcar com {escolhido.nome}.</label>}
                <button className={btnCls} disabled={precisaConfirmar} onClick={marcar}>Marcar {plano.aulas.length} aula(s)</button>
              </div>
            )}
          </Card>
        </div>
      )}
      {msg && <Aviso msg={msg.t} ok={msg.ok} />}
    </div>
  );
}
