"use client";
import { emStandby } from "@/domain/modalidades";
import { Dinheiro } from "@/components/Dinheiro";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Icone } from "@/components/Icone";
import { useState } from "react";
import { Abas, Badge, Card, Chips, PageHeader } from "@/components/ui";
import { compromissosInstrutor, registrarResultadoInstrutor, registrarAbastecimento, registrarManutencao, registrarPresencaInstrutor, indicarInteressado, TIPOS_MANUTENCAO, type Compromisso } from "@/domain/portal";
import { HOJE, agoraTexto } from "@/domain/relogio";
import { concluirPrograma, concluirViagem } from "@/domain/frota";
import type { TipoManutencao } from "@/domain/types";
import { useSaudacao } from "@/lib/saudacao";
import { attrsTelefone, maskTelefone } from "@/lib/mask";
import { addDays, brl, parseBrl } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, useIrPara, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { diaLabel, nomeCurto } from "@/components/fase4/shared";
import { MinhaMeta } from "@/components/dash/QuadroMeta";

const rot = "mb-1 block text-xs font-semibold text-slate-600";
/** Botões grandes para o toque no celular. */
const btnG = `${btnCls} !min-h-12 flex-1 justify-center !text-base`;
const btnG2 = `${btn2Cls} !min-h-12 flex-1 justify-center !text-base`;

function useInstrutor() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const eu = state.funcionarios.find((f) => f.id === u.id);
  const meusVeiculos = state.frota.veiculos.filter((v) => v.ativo).sort((a, b) => Number(state.frota.vinculos.some((x) => x.veiculoId === b.id && x.instrutorId === u.id)) - Number(state.frota.vinculos.some((x) => x.veiculoId === a.id && x.instrutorId === u.id)));
  return { state, run, u, eu, meusVeiculos };
}

// ------------------------------------------------------------------ Linha do dia com os botões de ação
const COR = { exame: "bg-emerald-50 text-emerald-900", aula: "bg-orange-50 text-orange-900", viagem: "bg-sky-50 text-sky-900", atividade: "bg-violet-50 text-violet-900", fora: "bg-amber-50 text-amber-900", bloqueio: "bg-red-50 text-red-800" } as const;
const ICONE = { exame: "clipboard-check", aula: "calendar", viagem: "truck", atividade: "clipboard-check", fora: "send", bloqueio: "lock" } as const;
const FEITO: Record<string, { texto: string; tom: "ok" | "alta" | "info" }> = { realizada: { texto: "Compareceu", tom: "ok" }, falta: { texto: "Faltou", tom: "alta" }, aprovado: { texto: "Aprovado", tom: "ok" }, reprovado: { texto: "Reprovado", tom: "alta" }, ausente: { texto: "Ausente", tom: "alta" } };

/** Um compromisso do dia. Aula: Compareceu/Faltou. Exame: Aprovado/Reprovado. Viagem: Concluir. Os botões liberam no horário. */
function ItemDoDia({ c, dia, onMsg }: { c: Compromisso; dia: string; onMsg: (t: string, ok: boolean) => void }) {
  const { run, u } = useInstrutor();
  const agora = agoraTexto();
  const liberado = !c.inicio || c.inicio <= agora;
  const pode = dia <= HOJE; // futuro: só consulta
  const hint = !liberado && c.inicio ? `Libera às ${c.inicio.slice(11, 16)}` : "";
  const feito = c.status ? FEITO[c.status] : undefined;
  const avisar = (r: { ok: boolean; erro?: string }, t: string) => onMsg(r.ok ? t : (r as { erro: string }).erro, r.ok);
  const presenca = (st: "realizada" | "falta") => avisar(run((s) => registrarPresencaInstrutor(s, { aulaId: c.aulaId!, status: st, instrutorId: u.id, hoje: HOJE })), st === "realizada" ? "Presença registrada." : "Falta registrada.");
  const resultado = (res: "aprovado" | "reprovado" | "ausente") => avisar(run((s) => registrarResultadoInstrutor(s, { exameId: c.exameId!, resultado: res, instrutorId: u.id, agora: agoraTexto() })), `Resultado registrado: ${res}.`);
  const concluir = () => avisar(run((s) => (c.programaId ? concluirPrograma(s, c.programaId, { agora: agoraTexto(), usuarioId: u.id }) : concluirViagem(s, c.viagemId!, { agora: agoraTexto(), usuarioId: u.id }))), "Viagem concluída.");
  return (
    <li className={`space-y-3 rounded-2xl px-4 py-3 ${COR[c.tipo]}`}>
      <div className="flex items-start gap-3">
        <span className="w-12 shrink-0 pt-0.5 font-mono text-base font-bold">{c.tipo === "fora" ? "o dia" : c.hora}</span>
        <Icone nome={ICONE[c.tipo]} className="mt-1 h-4 w-4 shrink-0 opacity-70" />
        <span className="min-w-0 flex-1"><strong className="block text-base leading-snug">{c.titulo}</strong>{c.detalhe && <span className="block text-xs opacity-80">{c.detalhe}</span>}</span>
        {feito && <Badge tom={feito.tom}>{feito.texto}</Badge>}
      </div>
      {pode && c.tipo === "aula" && c.status === "agendada" && (
        <div className="flex flex-wrap items-center gap-2"><button className={btnG} disabled={!liberado} onClick={() => presenca("realizada")}>✓ Compareceu</button><button className={btnG2} disabled={!liberado} onClick={() => presenca("falta")}>Faltou</button>{hint && <span className="w-full text-xs opacity-70">{hint}</span>}</div>
      )}
      {pode && c.tipo === "exame" && c.status === "marcado" && (
        <div className="flex flex-wrap items-center gap-2"><button className={btnG} disabled={!liberado} onClick={() => resultado("aprovado")}>✓ Aprovado</button><button className={btnG2} disabled={!liberado} onClick={() => resultado("reprovado")}>Reprovado</button><button className={btnG2} disabled={!liberado} onClick={() => resultado("ausente")}>Ausente</button>{hint && <span className="w-full text-xs opacity-70">{hint}</span>}</div>
      )}
      {pode && c.tipo === "viagem" && c.perna !== "volta" && c.status === "planejada" && (
        <div className="flex flex-wrap items-center gap-2"><button className={btnG} disabled={!liberado} onClick={concluir}>✓ Concluir viagem</button>{hint && <span className="w-full text-xs opacity-70">{hint}</span>}</div>
      )}
    </li>
  );
}

// ------------------------------------------------------------------ Meu dia (início)
export function InstrutorInicio() {
  const { state, u, eu } = useInstrutor();
  const saud = useSaudacao();
  const irPara = useIrPara();
  const [dia, setDia] = useState(HOJE);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const itens = compromissosInstrutor(state, u.id, dia, dia)[0]?.itens ?? [];
  const nAulas = itens.filter((c) => c.tipo === "aula").length;
  const nExames = itens.filter((c) => c.tipo === "exame").length;
  const nViagens = itens.filter((c) => c.tipo === "viagem" && c.perna !== "volta").length;
  const feitos = itens.filter((c) => c.status && FEITO[c.status]).length;
  // pendências de dias anteriores (aula sem presença, exame sem resultado)
  const antes = dia === HOJE ? compromissosInstrutor(state, u.id, addDays(HOJE, -14), addDays(HOJE, -1)).flatMap((d) => d.itens.filter((c) => (c.tipo === "aula" && c.status === "agendada") || (c.tipo === "exame" && c.status === "marcado")).map((c) => ({ ...c, data: d.data }))) : [];
  const resumo = [nAulas && `${nAulas} aula${nAulas > 1 ? "s" : ""}`, nExames && `${nExames} exame${nExames > 1 ? "s" : ""}`, nViagens && `${nViagens} viagem`].filter(Boolean).join(" · ");
  const rotuloDia = dia === HOJE ? "Hoje" : dia === addDays(HOJE, 1) ? "Amanhã" : dia === addDays(HOJE, -1) ? "Ontem" : diaLabel(dia);
  const ATALHOS = [
    { titulo: "Abastecer", icone: "fuel", ir: () => irPara("veiculo", "veiculo:abastecer") },
    { titulo: "Avisar problema", icone: "wrench", ir: () => irPara("veiculo", "veiculo:problema") },
    { titulo: "Indicar aluno", icone: "user-plus", ir: () => irPara("propostas") },
  ];
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-orange-600 px-5 py-4 text-white">
        <h1 className="text-xl font-bold tracking-tight">{saud}, {eu?.nome.split(" ")[0]}!</h1>
        <p className="text-sm text-orange-100">{dia === HOJE ? "Seu dia" : rotuloDia}{resumo ? `: ${resumo}` : ": nada marcado"}{feitos && itens.length ? ` · ${feitos} lançado${feitos > 1 ? "s" : ""}` : ""}</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {ATALHOS.map((a) => (
          <button key={a.titulo} type="button" onClick={a.ir} className="flex min-h-[5.5rem] flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 text-center text-sm font-semibold text-slate-800 shadow-sm active:scale-[0.98]">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-700"><Icone nome={a.icone} className="h-5 w-5" /></span>{a.titulo}
          </button>
        ))}
      </div>

      <section aria-labelledby="i-meta" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 id="i-meta" className="mb-2 text-base font-semibold text-slate-900">Minha meta do mês</h2><MinhaMeta funcionarioId={u.id} /></section>

      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label="Dia anterior" className={`${btn2Cls} !min-h-11 !px-3`} onClick={() => setDia(addDays(dia, -1))}><ChevronLeft className="h-5 w-5" /></button>
        <div className="text-center"><p className="text-base font-bold text-slate-900">{rotuloDia}</p><p className="text-xs text-slate-500">{diaLabel(dia)}</p></div>
        <div className="flex gap-1.5">{dia !== HOJE && <button type="button" className={`${btn2Cls} !min-h-11`} onClick={() => setDia(HOJE)}>Hoje</button>}<button type="button" aria-label="Próximo dia" className={`${btn2Cls} !min-h-11 !px-3`} onClick={() => setDia(addDays(dia, 1))}><ChevronRight className="h-5 w-5" /></button></div>
      </div>

      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {itens.length === 0 ? <Card><p className="text-sm text-slate-500">Nada marcado para este dia.</p></Card> : <ul className="space-y-2">{itens.map((c, i) => <ItemDoDia key={`${c.hora}-${i}`} c={c} dia={dia} onMsg={(t, ok) => setMsg({ t, ok })} />)}</ul>}
      {antes.length > 0 && (
        <Card title={`Esperando seu registro (${antes.length})`}>
          <p className="mb-2 text-xs text-slate-500">De dias anteriores. Lance a presença ou o resultado.</p>
          <ul className="space-y-2">{antes.map((c, i) => <ItemDoDia key={i} c={{ ...c, titulo: `${diaLabel(c.data)} · ${c.titulo}` }} dia={c.data} onMsg={(t, ok) => setMsg({ t, ok })} />)}</ul>
        </Card>
      )}

    </div>
  );
}

// ------------------------------------------------------------------ Agenda dos próximos dias
export function InstrutorAulas() {
  const { state, u, eu } = useInstrutor();
  const [dias, setDias] = useState("7");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const agenda = compromissosInstrutor(state, u.id, HOJE, addDays(HOJE, Number(dias)));
  return (
    <div className="space-y-4">
      <PageHeader titulo="Agenda" subtitulo={`${eu?.nome ?? ""} · aulas, exames, viagens e bloqueios dos próximos dias`} />
      <Chips small label="Período" value={dias} onChange={setDias} options={[{ id: "1", label: "Hoje e amanhã" }, { id: "7", label: "7 dias" }, { id: "15", label: "15 dias" }, { id: "30", label: "30 dias" }]} />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      {agenda.length === 0 && <Card><p className="text-sm text-slate-500">Nenhuma aula, exame ou viagem neste período.</p></Card>}
      {agenda.map(({ data: d, itens }) => (
        <section key={d} className="space-y-2">
          <h2 className={`px-1 text-sm font-bold ${d === HOJE ? "text-orange-700" : "text-slate-700"}`}>{diaLabel(d)}{d === HOJE ? " · hoje" : ""}</h2>
          <ul className="space-y-2">{itens.map((c, i) => <ItemDoDia key={i} c={c} dia={d} onMsg={(t, ok) => setMsg({ t, ok })} />)}</ul>
        </section>
      ))}
      <p className="text-xs text-slate-500">Os botões de presença, resultado de exame e conclusão de viagem liberam no horário de cada item. O dia de hoje também fica em <Link href="/instrutor/painel" className="font-medium text-orange-700 underline">Meu dia</Link>.</p>
    </div>
  );
}

// ------------------------------------------------------------------ Veículo: abastecer e avisar problema, tudo junto
export function InstrutorVeiculo() {
  const { state, run, u, meusVeiculos } = useInstrutor();
  const { intencao } = useStore();
  const [aba, setAba] = useState<"abastecer" | "problema" | null>(null);
  const aba2 = aba ?? (intencao === "veiculo:problema" ? "problema" : "abastecer");
  const [veiculoId, setVeiculoId] = useState("");
  const vid = veiculoId || meusVeiculos[0]?.id || "";
  const v = meusVeiculos.find((x) => x.id === vid);
  const [f, setF] = useState({ data: HOJE, litros: "", valor: "", km: "", obs: "" });
  const [pb, setPb] = useState({ tipo: "" as "" | TipoManutencao, descricao: "" });
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const abast = (state.frota.abastecimentos ?? []).filter((a) => a.instrutorId === u.id).map((a) => ({ k: `a${a.id}`, quando: a.data, ordem: a.data + a.id, a }));
  const manut = (state.frota.manutencoes ?? []).filter((m) => m.instrutorId === u.id).map((m) => ({ k: `m${m.id}`, quando: m.data, ordem: m.data + m.id, m }));
  const historico = [...abast, ...manut].sort((x, y) => y.ordem.localeCompare(x.ordem)).slice(0, 10);

  const abastecer = () => {
    const r = run((s) => registrarAbastecimento(s, { instrutorId: u.id, veiculoId: vid, data: f.data, litros: Number(f.litros.replace(",", ".")), valorCents: parseBrl(f.valor), km: Number(f.km), obs: f.obs, hoje: HOJE }));
    setMsg({ t: r.ok ? "Abastecimento registrado." : r.erro, ok: r.ok });
    if (r.ok) setF({ ...f, litros: "", valor: "", km: "", obs: "" });
  };
  const avisar = () => {
    if (!pb.tipo) return;
    const r = run((s) => registrarManutencao(s, { instrutorId: u.id, veiculoId: vid, tipo: pb.tipo as TipoManutencao, descricao: pb.descricao, hoje: HOJE }));
    setMsg({ t: r.ok ? "Aviso enviado para a gerência." : r.erro, ok: r.ok });
    if (r.ok) setPb({ tipo: "", descricao: "" });
  };

  return (
    <div className="space-y-4">
      <PageHeader titulo="Veículo" subtitulo="Registre um abastecimento ou avise a gerência sobre um problema." />
      <label className="block"><span className={rot}>Qual veículo?</span>
        <select className={`${inputCls} !min-h-12 !text-base`} value={vid} onChange={(e) => setVeiculoId(e.target.value)}>{meusVeiculos.map((x) => <option key={x.id} value={x.id}>{nomeCurto(x)}{state.frota.vinculos.some((y) => y.veiculoId === x.id && y.instrutorId === u.id) ? " · o seu" : ""}</option>)}</select>
      </label>
      <Abas label="O que fazer" value={aba2} onChange={(a) => { setAba(a); setMsg({ t: "", ok: false }); }} options={[{ id: "abastecer" as const, label: "Abastecer", icone: "fuel" }, { id: "problema" as const, label: "Avisar problema", icone: "wrench" }]} />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {aba2 === "abastecer" && (
        <Card title="Novo abastecimento">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className={rot}>Litros *</span><input className={`${inputCls} !min-h-12 !text-base`} inputMode="decimal" placeholder="0,0" value={f.litros} onChange={(e) => setF({ ...f, litros: e.target.value.replace(/[^\d,.]/g, "").slice(0, 6) })} /></label>
              <label className="block"><span className={rot}>Valor pago (R$) *</span><Dinheiro className={`${inputCls} !min-h-12 !text-base`} inputMode="decimal" placeholder="0,00" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value.replace(/[^\d,]/g, "").slice(0, 9) })} /></label>
            </div>
            <label className="block"><span className={rot}>KM do painel *</span><input className={`${inputCls} !min-h-12 !text-base`} inputMode="numeric" placeholder={v ? `último: ${v.kmAtual}` : ""} value={f.km} onChange={(e) => setF({ ...f, km: e.target.value.replace(/\D/g, "").slice(0, 7) })} /></label>
            <details className="text-sm"><summary className="cursor-pointer text-slate-600">Data e observação (opcional)</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="block"><span className={rot}>Data</span><input className={inputCls} type="date" min={addDays(HOJE, -1)} max={HOJE} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></label><label className="block"><span className={rot}>Observação</span><input className={inputCls} placeholder="Posto, nota…" maxLength={80} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></label></div>
            </details>
            <button className={`${btnG} w-full`} disabled={!vid || !f.litros || !f.valor || !f.km} onClick={abastecer}>Registrar abastecimento</button>
          </div>
        </Card>
      )}

      {aba2 === "problema" && (
        <Card title="Avisar um problema">
          <div className="space-y-4">
            <div><span className={rot}>O que é? *</span><div className="flex flex-wrap gap-2">{TIPOS_MANUTENCAO.map((t) => <button key={t.id} type="button" aria-pressed={pb.tipo === t.id} onClick={() => setPb({ ...pb, tipo: t.id })} className={`min-h-11 rounded-xl border px-4 text-sm font-semibold ${pb.tipo === t.id ? "border-orange-500 bg-orange-500 text-white" : "border-slate-200 bg-white text-slate-700"}`}>{t.label}</button>)}</div></div>
            <label className="block"><span className={rot}>Descreva o problema *</span><textarea className={`${inputCls} h-28 resize-none !text-base`} maxLength={300} value={pb.descricao} onChange={(e) => setPb({ ...pb, descricao: e.target.value })} /></label>
            <button className={`${btnG} w-full`} disabled={!vid || !pb.tipo || pb.descricao.trim().length < 5} onClick={avisar}>Enviar aviso</button>
          </div>
        </Card>
      )}

      <Card title="Meus últimos registros">
        {historico.length === 0 && <p className="text-sm text-slate-500">Nada registrado ainda.</p>}
        <ul className="divide-y divide-slate-100 text-sm">
          {historico.map((h) => "a" in h
            ? <li key={h.k} className="flex items-center justify-between gap-2 py-2.5"><span><strong>Abastecimento</strong> <span className="text-xs text-slate-500">· {data(h.a.data)} · {state.frota.veiculos.find((x) => x.id === h.a.veiculoId) ? nomeCurto(state.frota.veiculos.find((x) => x.id === h.a.veiculoId)!) : "—"}</span><span className="block text-xs text-slate-500">{h.a.litros.toLocaleString("pt-BR")} L · {brl(h.a.valorCents)} · {h.a.km.toLocaleString("pt-BR")} km</span></span></li>
            : <li key={h.k} className="py-2.5"><div className="flex items-center justify-between gap-2"><span><strong>{TIPOS_MANUTENCAO.find((t) => t.id === h.m.tipo)?.label}</strong> <span className="text-xs text-slate-500">· {data(h.m.data)}</span></span><Badge tom={h.m.status === "resolvida" ? "ok" : h.m.status === "em_andamento" ? "media" : "info"}>{h.m.status === "em_andamento" ? "em andamento" : h.m.status}</Badge></div><p className="text-xs text-slate-600">{h.m.descricao}</p>{h.m.nota && <p className="mt-1 rounded-xl bg-slate-50 px-3 py-1.5 text-xs text-slate-600">Resposta da gerência: {h.m.nota}</p>}</li>)}
        </ul>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ Propostas comerciais (indicações)
export function InstrutorPropostas() {
  const { state, u, eu } = useInstrutor();
  const { run } = useStore();
  const [aba, setAba] = useState<"nova" | "minhas">("nova");
  const [f, setF] = useState({ nome: "", whatsapp: "", categoria: "B", obs: "" });
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const marca = `${eu?.nome ?? ""} (instrutor)`;
  const minhas = state.leads.filter((l) => l.origem === "Instrutor" && l.indicadoPor === marca);
  const ETAPA: Record<string, string> = { novo: "recebida", em_atendimento: "em atendimento", orcamento: "orçamento enviado", negociacao: "em negociação", aguardando: "aguardando retorno", convertido: "virou aluno!", perdido: "não fechou" };
  const enviar = () => {
    const r = run((s) => indicarInteressado(s, { instrutorId: u.id, nome: f.nome, whatsapp: f.whatsapp, categoria: f.categoria, obs: f.obs, hoje: HOJE }));
    setMsg({ t: r.ok ? "Indicação enviada para o atendimento. Obrigado!" : r.erro, ok: r.ok });
    if (r.ok) { setF({ ...f, nome: "", whatsapp: "", obs: "" }); setAba("minhas"); }
  };
  return (
    <div className="space-y-4">
      <PageHeader titulo="Indicar aluno" subtitulo="Conhece alguém que quer tirar a habilitação? Indique aqui: o atendimento entra em contato." />
      <Abas label="Propostas" value={aba} onChange={setAba} options={[{ id: "nova" as const, label: "Indicar alguém", icone: "user-plus" }, { id: "minhas" as const, label: `Minhas indicações (${minhas.length})`, icone: "clipboard-list" }]} />
      {aba === "nova" && (
        <Card title="Nova indicação">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className={rot}>Nome da pessoa *</span><input className={inputCls} maxLength={80} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
              <label className="block"><span className={rot}>WhatsApp *</span><input className={inputCls} {...attrsTelefone} value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: maskTelefone(e.target.value) })} /></label>
            </div>
            <div><span className={rot}>Categoria que a pessoa quer</span><Chips small label="Categoria" value={f.categoria} onChange={(c) => setF({ ...f, categoria: c })} options={["A", "B", "AB", "C", "D", "E"].filter((c) => !emStandby(state, c)).map((c) => ({ id: c, label: c }))} /></div>
            <input className={inputCls} placeholder="Observação (opcional)" maxLength={120} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} />
            <div className="flex flex-wrap items-center gap-3"><button className={btnCls} disabled={f.nome.trim().length < 3 || f.whatsapp.replace(/\D/g, "").length < 10} onClick={enviar}>Enviar indicação</button><Aviso msg={msg.t} ok={msg.ok} /></div>
          </div>
        </Card>
      )}
      {aba === "minhas" && (
        <Card title="Minhas indicações">
          {msg.t && <div className="mb-2"><Aviso msg={msg.t} ok={msg.ok} /></div>}
          {minhas.length === 0 && <p className="text-sm text-slate-500">Você ainda não indicou ninguém.</p>}
          <ul className="divide-y divide-slate-100">{minhas.map((l) => <li key={l.id} className="flex items-center justify-between gap-2 py-2.5 text-sm"><span><strong>{l.nome}</strong><span className="block text-xs text-slate-500">categoria {l.categoria}</span></span><Badge tom={l.etapa === "convertido" ? "ok" : l.etapa === "perdido" ? "baixa" : "info"}>{ETAPA[l.etapa] ?? l.etapa}</Badge></li>)}</ul>
          <p className="mt-2 text-xs text-slate-500">Regras de comissão/premiação por indicação ainda não foram definidas pela empresa.</p>
        </Card>
      )}
    </div>
  );
}

