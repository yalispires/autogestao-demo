"use client";
import { parteDe } from "@/lib/destinos";
import { addDays } from "@/lib/money";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, PageHeader, Abas } from "@/components/ui";
import { NOME_EXAME, instrutorDoExame, alternativasExame, alunoComAtraso, conferirExame, definirResultadoExame, examesDoAluno, examesFiltrados, compativel, veiculoAutorizadoParaExame, desmarcarExame, marcarAvisado, marcarExame, requisitosExame, resumoExames, type ResultadoExame } from "@/domain/agenda";
import { unidadesLista } from "@/domain/cadastro";
import { maskCpf } from "@/lib/mask";
import { rotuloCategoria } from "@/lib/categorias";
import { diaSemana } from "@/lib/tempo";
import { abrirImpressao } from "@/lib/impressao";
import { htmlRelatorioExames, type LinhaRelatorio } from "@/lib/relatorioExames";
import { carteira } from "@/domain/finance";
import { rotuloCambio, rotuloModalidade } from "@/lib/categorias";
import { HOJE, agoraTexto } from "@/domain/relogio";
import type { TipoExame } from "@/domain/types";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { CampoLocalProva, SeletorAluno, diaLabel, nomeCurto } from "./shared";
import { ImpedimentosModal, type GrupoAlternativas } from "./ImpedimentosModal";

const TOM = { marcado: "info", aprovado: "ok", reprovado: "alta", ausente: "media", desmarcado: "baixa" } as const;

export function ExamesView() {
  const { intencao: intencaoExames } = useStore();
  const [aba, setAba] = useState<"cadastro" | "resultados" | "relatorio">(() => (parteDe(intencaoExames, "exames", 0) === "resultados" ? "resultados" : "cadastro"));
  return (
    <div className="space-y-4">
      <PageHeader titulo="Exames" />
      <Abas label="Seção" value={aba} onChange={setAba} options={[{ id: "cadastro", label: <><Icone nome="clipboard-list" className="h-4 w-4 shrink-0" /> Cadastro</> }, { id: "resultados", label: <><Icone nome="check-circle" className="h-4 w-4 shrink-0" /> Resultados</> }, { id: "relatorio", label: <><Icone nome="file-text" className="h-4 w-4 shrink-0" /> Relatório</> }]} />
      {aba === "cadastro" && <Cadastro />}
      {aba === "resultados" && <Resultados />}
      {aba === "relatorio" && <Relatorio />}
    </div>
  );
}

function Cadastro() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [alunoId, setAlunoId] = useState("");
  const vazio = { data: "", hora: "", cidade: "", local: "", protocolo: "", veiculoId: "", instrutorId: "" };
  const [tipo, setTipo] = useState<TipoExame | "">("");
  const [f, setF] = useState(vazio);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });
  const contratados = alunoId ? carteira(state, alunoId).filter((l) => l.servico === "exame_teorico" || l.servico === "exame_pratico") : [];
  // só os veículos autorizados pelo crédito de exame que o aluno contratou
  const veiculos = state.frota.veiculos.filter((v) => v.ativo && v.tipo !== "simulador" && alunoId && compativel(state, alunoId, v) && veiculoAutorizadoParaExame(state, alunoId, v));
  const req = alunoId && (tipo === "teorico" || tipo === "pratico") ? requisitosExame(state, alunoId, tipo, HOJE) : null;
  const exames = alunoId ? examesDoAluno(state, alunoId) : [];
  const lancar = (id: string, r: "aprovado" | "reprovado" | "ausente") => out(run((s) => definirResultadoExame(s, id, r, { usuarioId: u.id, agora: agoraTexto() })), `Resultado registrado: ${r}.`);
  const [impedimentos, setImpedimentos] = useState<{ titulo: string; lista: string[]; grupos: GrupoAlternativas[] } | null>(null);
  const dadosExame = (x: { data?: string; hora?: string; veiculoId?: string } = {}) => ({ alunoId, tipo: tipo as TipoExame, data: x.data ?? f.data, hora: x.hora ?? f.hora, cidade: f.cidade, local: f.local, veiculoId: tipo === "pratico" ? (x.veiculoId ?? f.veiculoId) : undefined, protocolo: f.protocolo, hoje: HOJE, usuarioId: u.id, instrutorId: f.instrutorId || undefined });
  const cadastrarCom = (x: { data?: string; hora?: string; veiculoId?: string }, texto: string) => {
    const r = run((s) => marcarExame(s, dadosExame(x)));
    out(r, texto);
    if (r.ok) { setF(vazio); setTipo(""); setImpedimentos(null); }
  };
  const cadastrar = () => {
    if (!tipo) return setMsg({ t: "Escolha o tipo de exame.", ok: false });
    if (!f.data) return setMsg({ t: "Informe a data do exame.", ok: false });
    if (!f.hora) return setMsg({ t: "Informe o horário do exame.", ok: false });
    // confere tudo e mostra todos os impedimentos, com saídas de um clique
    const d = dadosExame();
    const lista = conferirExame(state, d);
    if (lista.length) {
      const alt = alternativasExame(state, d, { agora: agoraTexto() });
      const grupos: GrupoAlternativas[] = [
        { titulo: "Outros dias e horários livres", vazio: "Não achei horário livre nos próximos 14 dias.", itens: alt.horarios.map((h) => ({ chave: h.data + h.hora, rotulo: `${diaLabel(h.data)} · ${h.hora}`, onClick: () => cadastrarCom({ data: h.data, hora: h.hora }, `Exame cadastrado para ${diaLabel(h.data)} às ${h.hora}.`) })) },
        ...(tipo === "pratico" ? [{ titulo: "Outro veículo, mesmo dia e horário", vazio: "Nenhum outro veículo está livre neste horário.", itens: alt.veiculos.map((v) => { const vv = state.frota.veiculos.find((x) => x.id === v.id)!; return { chave: v.id, rotulo: nomeCurto(vv), nota: vv.categoria, onClick: () => cadastrarCom({ veiculoId: v.id }, `Exame cadastrado com o veículo ${nomeCurto(vv)}.`) }; }) }] : []),
      ];
      setImpedimentos({ titulo: "Não dá para cadastrar este exame", lista, grupos });
      return;
    }
    cadastrarCom({}, "Exame cadastrado.");
  };
  const modalImp = impedimentos && <ImpedimentosModal titulo={impedimentos.titulo} lista={impedimentos.lista} grupos={impedimentos.grupos} onFechar={() => setImpedimentos(null)} />;
  const rot = (t: string, obrig = false) => <label className="mb-1 block text-xs font-medium text-slate-600">{t}{obrig && <span className="text-red-600"> *</span>}</label>;
  return (
    <div className="space-y-4">
      {modalImp}
      <Card title="Cadastro de exames">
        <SeletorAluno alunoId={alunoId} onChange={(id) => { setAlunoId(id); setF(vazio); setTipo(""); setMsg({ t: "", ok: false }); }} />
      </Card>
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      {alunoId && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Novo exame">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>{rot("Data do exame", true)}<input type="date" className={inputCls} min={u.pode("retroativo") ? undefined : HOJE} aria-label="Data do exame" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></div>
                  <div>{rot("Horário", true)}<input type="time" className={inputCls} aria-label="Horário do exame" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></div>
                </div>
                <div>
                  {rot("Tipo de exame", true)}
                  <select className={inputCls} value={tipo} onChange={(e) => { setTipo(e.target.value as TipoExame | ""); setF({ ...f, local: "", cidade: "", veiculoId: "" }); }}>
                    <option value="">&lt;selecione&gt;</option>
                    {(Object.keys(NOME_EXAME) as TipoExame[]).filter((t) => t !== "psicologico").map((t) => <option key={t} value={t}>{NOME_EXAME[t]}</option>)}
                  </select>
                </div>
                {tipo && <div>{rot("Local da prova", true)}<CampoLocalProva tipo={tipo} cidade={f.cidade} value={f.local} onPick={(l, c) => setF({ ...f, local: l, cidade: c })} onText={(v) => setF({ ...f, local: v })} inputClass={inputCls} />{!f.cidade && <input className={`${inputCls} mt-2`} placeholder="Cidade" maxLength={40} value={f.cidade} onChange={(e) => setF({ ...f, cidade: e.target.value })} />}</div>}
                {tipo === "pratico" && alunoId && veiculos.length === 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">Este aluno não tem crédito de exame prático para nenhum veículo ativo. Confira o que foi contratado em Itens contratados.</p>}
                {tipo === "pratico" && <div>{rot("Veículo do exame", true)}<select className={inputCls} value={f.veiculoId} onChange={(e) => setF({ ...f, veiculoId: e.target.value })}><option value="">&lt;selecione&gt;</option>{veiculos.map((v) => <option key={v.id} value={v.id}>{nomeCurto(v)} · {v.categoria}{v.categoria !== "SIMULADOR" ? ` · ${v.automatico ? "automático" : "manual"}` : ""}</option>)}</select></div>}
                {(tipo === "teorico" || tipo === "pratico") && <div>{rot("Instrutor que acompanha (lança o resultado no portal dele)")}<select className={inputCls} value={f.instrutorId} onChange={(e) => setF({ ...f, instrutorId: e.target.value })}><option value="">Nenhum</option>{state.funcionarios.filter((x) => x.ativo && x.cargo === "instrutor").map((i) => <option key={i.id} value={i.id}>{i.nome.split(" ").slice(0, 2).join(" ")}</option>)}</select></div>}
                {state.config.exigirProcessoNoExame && <div>{rot("Protocolo / nº do processo", true)}<input className={inputCls} maxLength={30} value={f.protocolo} onChange={(e) => setF({ ...f, protocolo: e.target.value })} /></div>}
                <button className={btnCls} onClick={cadastrar}>Cadastrar</button>
              </div>
            </Card>
            <div className="space-y-4">
              <Card title="Exames contratados pelo aluno">
                {contratados.length === 0 ? <p className="text-sm text-slate-500">Nenhum exame contratado.</p> : (
                  <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="py-1 font-medium">Tipo</th><th className="font-medium">Categoria</th><th className="text-right font-medium">Disponível</th></tr></thead>
                    <tbody>{contratados.map((l) => <tr key={`${l.vendaId}${l.servico}${l.categoria ?? ""}${l.cambio ?? ""}`} className="border-t border-slate-100"><td className="py-1.5">{l.servico === "exame_pratico" ? "Exame prático" : "Exame teórico"}</td><td>{l.categoria ? rotuloModalidade(l.categoria, l.cambio) : l.cambio ? rotuloCambio(l.cambio) : "—"}</td><td className={`text-right font-semibold tabular-nums ${l.disponivel > 0 ? "text-emerald-700" : "text-red-600"}`}>{l.disponivel}</td></tr>)}</tbody></table>
                )}
              </Card>
              {req && <Card title={`Conferência para o exame ${tipo === "teorico" ? "teórico" : "prático"}`}><Badge tom={req.ok ? "ok" : "media"}>{req.ok ? "tudo certo para marcar" : `${req.itens.filter((i) => !i.ok).length} pendência(s)`}</Badge><ul className="mt-2 space-y-1 text-sm">{req.itens.map((i) => <li key={i.rotulo}>{i.ok ? <Icone nome="check-circle" className="inline h-4 w-4 text-emerald-600" /> : <Icone nome="x-circle" className="inline h-4 w-4 text-red-500" />} {i.rotulo}{i.detalhe && !i.ok ? <span className="text-xs text-slate-500"> — {i.detalhe}</span> : null}</li>)}</ul></Card>}
            </div>
          </div>
          <Card title="Resultado de exames">
            {exames.length === 0 ? <p className="text-sm text-slate-500">Nenhum exame cadastrado para este aluno.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="py-1 font-medium">Histórico</th><th className="font-medium">Avisado</th><th className="font-medium">Descrição</th><th className="font-medium">Data</th><th className="font-medium">Horário</th><th className="font-medium">Veículo</th><th className="font-medium">Resultado</th></tr></thead>
                  <tbody>{exames.map((e) => {
                    const v = state.frota.veiculos.find((x) => x.id === e.veiculoId);
                    const ult = e.historico?.at(-1);
                    return (
                      <tr key={e.id} className="border-t border-slate-100 align-top">
                        <td className="py-2 text-xs text-slate-500">{ult ? `${data(ult.em)} · ${ult.texto}` : "—"}</td>
                        <td><input type="checkbox" aria-label="Aluno avisado" checked={!!e.avisado} disabled={e.status !== "marcado"} onChange={(ev) => out(run((s) => marcarAvisado(s, e.id, ev.target.checked)), ev.target.checked ? "Aluno marcado como avisado." : "Aviso desmarcado.")} /></td>
                        <td>{NOME_EXAME[e.tipo]}<span className="block text-xs text-slate-500">{e.cidade} · {e.local}{e.protocolo ? ` · ${e.protocolo}` : ""}</span></td>
                        <td className="whitespace-nowrap">{data(e.data)}</td><td>{e.hora}</td><td>{v ? nomeCurto(v) : "—"}</td>
                        <td>{e.status === "marcado"
                          ? <div className="flex flex-wrap gap-1"><button className={btnCls} onClick={() => lancar(e.id, "aprovado")}>{e.tipo === "medico" ? "✓ Apto" : "✓ Aprovado"}</button><button className={btn2Cls} onClick={() => lancar(e.id, "reprovado")}>{e.tipo === "medico" ? "Inapto" : "Reprovado"}</button><button className={btn2Cls} onClick={() => lancar(e.id, "ausente")}>Ausente</button><button className={btn2Cls} onClick={() => out(run((s) => desmarcarExame(s, e.id)), "Exame desmarcado.")}>Desmarcar</button></div>
                          : <Badge tom={TOM[e.status]}>{e.status}</Badge>}</td>
                      </tr>
                    );
                  })}</tbody></table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

const ROTULO_RES: Record<string, string> = { marcado: "Agendado", aprovado: "Apto", reprovado: "Inapto", ausente: "Ausente" };
const OPCOES_RES: ResultadoExame[] = ["marcado", "aprovado", "reprovado", "ausente"];
const COR_RES: Record<string, string> = { marcado: "text-slate-700", aprovado: "font-semibold text-emerald-700", reprovado: "font-semibold text-red-600", ausente: "font-semibold text-amber-700" };

type FiltroUI = { de: string; ate: string; tipo: TipoExame | ""; unidade: string; resultado: ResultadoExame | ""; avisado: "" | "sim" | "nao"; telefone: boolean; categoria: string; por: "" | "instrutor" | "veiculo"; instrutores: string[]; veiculos: string[] };
const FILTRO_INICIAL: FiltroUI = { de: HOJE, ate: HOJE, tipo: "", unidade: "", resultado: "", avisado: "", telefone: true, categoria: "", por: "", instrutores: [], veiculos: [] };
const lbl = "mb-1 block text-xs font-medium text-slate-600";

/** Chips de seleção múltipla (nenhum marcado = todos). */
function Marcar({ titulo, itens, marcados, onChange }: { titulo: string; itens: { id: string; label: string }[]; marcados: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="sm:col-span-2 lg:col-span-4">
      <span className={lbl}>{titulo} <span className="font-normal text-slate-400">· nenhum marcado = todos</span></span>
      <div className="flex flex-wrap gap-1.5">
        {itens.map((i) => { const on = marcados.includes(i.id); return <button key={i.id} type="button" aria-pressed={on} onClick={() => onChange(on ? marcados.filter((x) => x !== i.id) : [...marcados, i.id])} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${on ? "border-orange-500 bg-orange-500 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>{i.label}</button>; })}
      </div>
    </div>
  );
}

/** Período, tipo, unidade e (no relatório) resultado, aviso e, no prático, categoria e instrutores/veículos. */
function useFiltro(relatorio = false) {
  const { state, intencao } = useStore();
  const [f, setF] = useState<FiltroUI>(() => { return !relatorio && parteDe(intencao, "exames", 0) === "resultados" ? { ...FILTRO_INICIAL, de: addDays(HOJE, -90), resultado: "marcado", unidade: parteDe(intencao, "exames", 1) } : FILTRO_INICIAL; });
  const unidades = unidadesLista(state);
  const instrutores = state.funcionarios.filter((x) => x.ativo && x.cargo === "instrutor");
  const veiculos = state.frota.veiculos.filter((v) => v.ativo && v.tipo !== "simulador");
  const categorias = [...new Set(veiculos.map((v) => v.categoria))].sort();
  const prat = relatorio && f.tipo === "pratico";
  const listaDe = (x: FiltroUI) => examesFiltrados(state, { de: x.de, ate: x.ate < x.de ? x.de : x.ate, tipo: x.tipo, unidade: x.unidade, resultado: relatorio ? x.resultado : "", avisado: relatorio ? x.avisado : "",
    ...(relatorio && x.tipo === "pratico" ? { categoria: x.categoria, instrutores: x.por === "instrutor" ? x.instrutores : [], veiculos: x.por === "veiculo" ? x.veiculos : [] } : {}) });
  const campos = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="block"><span className={lbl}>Data de</span><input type="date" className={inputCls} value={f.de} onChange={(e) => setF({ ...f, de: e.target.value || HOJE, ate: f.ate < e.target.value ? e.target.value : f.ate })} /></label>
      <label className="block"><span className={lbl}>Data até</span><input type="date" className={inputCls} value={f.ate} min={f.de} onChange={(e) => setF({ ...f, ate: e.target.value || f.de })} /></label>
      <label className="block"><span className={lbl}>Tipo de exame</span>
        <select className={inputCls} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as TipoExame | "", por: "", instrutores: [], veiculos: [], categoria: "" })}><option value="">Todos</option>{(Object.keys(NOME_EXAME) as TipoExame[]).filter((t) => t !== "psicologico").map((t) => <option key={t} value={t}>{NOME_EXAME[t]}</option>)}</select>
      </label>
      <label className="block"><span className={lbl}>Unidade do aluno</span>
        <select className={inputCls} value={f.unidade} onChange={(e) => setF({ ...f, unidade: e.target.value })}><option value="">Todas</option>{unidades.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</select>
      </label>
      {relatorio && (<>
        <label className="block"><span className={lbl}>Resultado</span>
          <select className={inputCls} value={f.resultado} onChange={(e) => setF({ ...f, resultado: e.target.value as ResultadoExame | "" })}><option value="">Todos</option>{OPCOES_RES.map((r) => <option key={r} value={r}>{ROTULO_RES[r]}</option>)}</select>
        </label>
        <label className="block"><span className={lbl}>Avisados</span>
          <select className={inputCls} value={f.avisado} onChange={(e) => setF({ ...f, avisado: e.target.value as "" | "sim" | "nao" })}><option value="">Todos</option><option value="sim">Avisados</option><option value="nao">Não avisados</option></select>
        </label>
        {prat && (<>
          <label className="block"><span className={lbl}>Categoria</span>
            <select className={inputCls} value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}><option value="">Todas</option>{categorias.map((c) => <option key={c} value={c}>{rotuloCategoria(c)}</option>)}</select>
          </label>
          <label className="block"><span className={lbl}>Filtrar por</span>
            <select className={inputCls} value={f.por} onChange={(e) => setF({ ...f, por: e.target.value as FiltroUI["por"], instrutores: [], veiculos: [] })}><option value="">Todos</option><option value="instrutor">Instrutores</option><option value="veiculo">Veículos</option></select>
          </label>
        </>)}
        <label className="flex items-end gap-2 pb-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.checked })} /> Mostrar telefones no relatório</label>
        {prat && f.por === "instrutor" && <Marcar titulo="Instrutores" itens={instrutores.map((i) => ({ id: i.id, label: i.nome.split(" ")[0] }))} marcados={f.instrutores} onChange={(v) => setF({ ...f, instrutores: v })} />}
        {prat && f.por === "veiculo" && <Marcar titulo="Veículos" itens={veiculos.map((v) => ({ id: v.id, label: nomeCurto(v) }))} marcados={f.veiculos} onChange={(v) => setF({ ...f, veiculos: v })} />}
      </>)}
    </div>
  );
  return { f, setF, lista: listaDe(f), listaDe, campos, unidades, instrutores, veiculos };
}

/** Resultados a serem lançados (como no sistema antigo): período, tipo e unidade; Agendado / Apto / Inapto / Ausente para cada aluno. */
function Resultados() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const { lista, campos } = useFiltro();
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const resumo = resumoExames(lista);
  const agora = agoraTexto();
  const definir = (id: string, r: ResultadoExame) => { const x = run((s) => definirResultadoExame(s, id, r, { usuarioId: u.id, agora: agoraTexto() })); setMsg(x.ok ? { t: `Resultado atualizado: ${ROTULO_RES[r]}.`, ok: true } : { t: x.erro, ok: false }); };
  return (
    <div className="space-y-4">
      <Card title="Resultados a serem lançados">
        <div className="space-y-3">
          {campos}
          <p className="text-xs text-slate-500">Alunos com <strong className="text-red-600">***</strong> na frente do nome têm parcela em atraso. O resultado libera a partir do dia e horário do exame.</p>
        </div>
      </Card>
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      <div className="flex flex-wrap gap-2 text-xs"><Badge tom="info">{resumo.total} exame(s)</Badge><Badge tom="media">{resumo.agendados} agendado(s)</Badge><Badge tom="ok">{resumo.aptos} apto(s)</Badge><Badge tom="alta">{resumo.inaptos} inapto(s)</Badge><Badge tom="baixa">{resumo.ausentes} ausente(s)</Badge></div>
      <Card>
        {lista.length === 0 ? <p className="text-sm text-slate-500">Nenhum exame neste filtro.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2 pr-2 font-semibold">Avisado</th><th className="pr-2 font-semibold">Data</th><th className="pr-2 font-semibold">Horário</th><th className="pr-2 font-semibold">Aluno</th><th className="pr-2 font-semibold">Processo</th><th className="font-semibold">Lançar resultado</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {lista.map((e) => {
                  const a = state.alunos.find((x) => x.id === e.alunoId);
                  const liberado = `${e.data} ${e.hora}` <= agora;
                  return (
                    <tr key={e.id} className="align-top">
                      <td className="py-2.5 pr-2"><input type="checkbox" className="h-4 w-4 accent-orange-600" aria-label="Aluno avisado" checked={!!e.avisado} onChange={(ev) => { const x = run((s) => marcarAvisado(s, e.id, ev.target.checked)); setMsg(x.ok ? { t: ev.target.checked ? "Aluno marcado como avisado." : "Aviso desmarcado.", ok: true } : { t: x.erro, ok: false }); }} /></td>
                      <td className="whitespace-nowrap pr-2 py-2.5">{data(e.data)}</td>
                      <td className="pr-2 py-2.5 tabular-nums">{e.hora}</td>
                      <td className="pr-2 py-2.5"><span className="font-medium">{a && alunoComAtraso(state, a.id, HOJE) ? <span className="text-red-600">*** </span> : null}{a?.nome ?? "—"}</span><span className="block text-xs text-slate-500">{NOME_EXAME[e.tipo].replace("Exame ", "")} · {e.local} · {e.cidade}{e.novaTentativaPendente ? " · nova tentativa pendente" : ""}</span></td>
                      <td className="pr-2 py-2.5 tabular-nums">{e.protocolo || "—"}</td>
                      <td className="py-2.5">
                        <div className="flex flex-nowrap gap-x-4" role="radiogroup" aria-label={`Resultado de ${a?.nome ?? ""}`}>
                          {OPCOES_RES.map((r) => {
                            const bloq = r !== "marcado" && !liberado && e.status !== r;
                            return <label key={r} className={`flex cursor-pointer items-center gap-1.5 text-sm ${COR_RES[r]} ${bloq ? "cursor-not-allowed opacity-40" : ""}`}><input type="radio" className="h-4 w-4 accent-orange-600" name={`res-${e.id}`} checked={e.status === r} disabled={bloq} onChange={() => definir(e.id, r)} /> {ROTULO_RES[r]}</label>;
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/** Relatório geral de exames: escolha os filtros e clique em Visualizar; a prévia mostra o papel e o botão imprime em A4. */
function Relatorio() {
  const { state } = useStore();
  const { f, lista, listaDe, campos, unidades, instrutores, veiculos } = useFiltro(true);
  const [aplicado, setAplicado] = useState<FiltroUI | null>(null);
  const [aviso, setAviso] = useState("");
  const dataBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const DIA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const html = (() => {
    if (!aplicado) return "";
    const exames = listaDe(aplicado);
    const linhas: LinhaRelatorio[] = exames.map((e) => {
      const a = state.alunos.find((x) => x.id === e.alunoId); const v = state.frota.veiculos.find((x) => x.id === e.veiculoId); const iid = instrutorDoExame(state, e); const i = state.funcionarios.find((x) => x.id === iid);
      return { matricula: a?.codigo ?? "", nome: a?.nome ?? "—", rg: a?.documento?.numero ?? "", cpf: a ? maskCpf(a.cpf) : "", telefone: a?.telefone ?? "", processo: e.protocolo || "—", resultado: ROTULO_RES[e.status] ?? e.status, avisado: !!e.avisado, hora: e.hora, data: dataBR(e.data), diaSemana: DIA[diaSemana(e.data)], tipo: NOME_EXAME[e.tipo], local: e.local, cidade: e.cidade, veiculo: v ? v.modelo : "", placa: v?.placa ?? "", instrutor: i?.nome.split(" ")[0] ?? "" };
    });
    const ate = aplicado.ate < aplicado.de ? aplicado.de : aplicado.ate;
    const nomes = (ids: string[], base: { id: string; nome: string }[]) => ids.map((id) => base.find((b) => b.id === id)?.nome.split(" ")[0] ?? "").filter(Boolean).join(", ");
    const filtros = [aplicado.unidade && unidades.find((u) => u.id === aplicado.unidade)?.label, aplicado.resultado && `Resultado: ${ROTULO_RES[aplicado.resultado]}`, aplicado.avisado && (aplicado.avisado === "sim" ? "Avisados" : "Não avisados"),
      aplicado.tipo === "pratico" && aplicado.categoria && `Categoria ${aplicado.categoria}`, aplicado.tipo === "pratico" && aplicado.por === "instrutor" && aplicado.instrutores.length > 0 && `Instrutores: ${nomes(aplicado.instrutores, instrutores)}`,
      aplicado.tipo === "pratico" && aplicado.por === "veiculo" && aplicado.veiculos.length > 0 && `Veículos: ${aplicado.veiculos.map((id) => { const v = veiculos.find((x) => x.id === id); return v ? nomeCurto(v) : ""; }).join(", ")}`].filter(Boolean).join(" · ");
    return htmlRelatorioExames({ titulo: `Exames${aplicado.tipo ? ` · ${NOME_EXAME[aplicado.tipo].replace("Exame ", "")}` : ""}`, periodo: aplicado.de === ate ? `Dia ${dataBR(aplicado.de)}` : `Período de ${dataBR(aplicado.de)} a ${dataBR(ate)}`, filtros, linhas, resumo: resumoExames(exames), telefone: aplicado.telefone, empresa: state.cadastro.empresa });
  })();
  const mudou = aplicado !== null && JSON.stringify(aplicado) !== JSON.stringify(f);
  const imprimir = () => { setAviso(abrirImpressao(html) ? "" : "O navegador bloqueou a nova guia. Permita pop-ups para este endereço e tente de novo."); };
  return (
    <div className="space-y-4">
      <Card title="Relatório geral de exames">
        <div className="space-y-3">
          {campos}
          <div className="flex flex-wrap items-center gap-3">
            <button className={btnCls} onClick={() => { setAplicado({ ...f }); setAviso(""); }}><Icone nome="search" className="h-4 w-4 shrink-0" /> Visualizar</button>
            {aplicado && <button className={btn2Cls} onClick={imprimir}><Icone nome="file-text" className="h-4 w-4 shrink-0" /> Imprimir (A4)</button>}
            <span className="text-xs text-slate-500">{aplicado ? (mudou ? "Você mudou os filtros: clique em Visualizar para atualizar." : `${listaDe(aplicado).length} exame(s) no relatório. Abre numa nova guia e se ajusta para caber em uma folha A4.`) : `${lista.length} exame(s) neste filtro. Clique em Visualizar para ver os alunos.`}</span>
          </div>
          {aviso && <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{aviso}</p>}
        </div>
      </Card>
      {aplicado
        ? <iframe title="Prévia do relatório de exames" srcDoc={html} className="h-[78vh] w-full rounded-xl border border-slate-200 bg-white" />
        : <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center text-sm text-slate-500">Escolha o período e o tipo de exame e clique em <strong>Visualizar</strong>. Os alunos só aparecem depois.</div>}
    </div>
  );
}
