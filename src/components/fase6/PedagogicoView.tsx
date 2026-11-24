"use client";
import { useMemo, useState } from "react";
import { Badge, Card, Mais, PageHeader } from "@/components/ui";
import { alunosParados, definirLimitesParado, faltasECancelamentos, paradosPorEtapa, porInstrutor, resumoPedagogico, type AlunoParado } from "@/domain/pedagogico";
import { limitesParado } from "@/domain/painel";
import { HOJE } from "@/domain/relogio";
import { Aviso, btnCls, inputCls, nomeFunc, useAbrirFicha, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { useFiltroPeriodo } from "./FiltroPeriodo";

const pct = (v: number | null) => (v === null ? "—" : `${String(v).replace(".", ",")}%`);
const dm = (d: string) => d.split("-").reverse().join("/");

function Numero({ rotulo, valor, nota, tom }: { rotulo: string; valor: string; nota?: string; tom?: "ok" | "alerta" }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold text-slate-500">{rotulo}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tom === "alerta" ? "text-red-600" : "text-slate-900"}`}>{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-slate-500">{nota}</p>}
    </div>
  );
}

function Etapa({ nome, limite, alunos, onFicha }: { nome: string; limite: number; alunos: AlunoParado[]; onFicha: (id: string) => void }) {
  const [tudo, setTudo] = useState(false);
  const vis = tudo ? alunos : alunos.slice(0, 3);
  return (
    <section aria-label={nome} className="rounded-2xl border border-slate-200 bg-white p-4">
      <h3 className="flex items-baseline justify-between text-sm font-semibold text-slate-800"><span>{nome}</span><span className={`tabular-nums ${alunos.length ? "text-red-600" : "text-emerald-600"}`}>{alunos.length}</span></h3>
      <p className="mb-2 text-xs text-slate-500">parado há mais de {limite} dias</p>
      {alunos.length === 0 ? <p className="text-sm text-emerald-700">Ninguém parado.</p> : (
        <ul className="divide-y divide-slate-100 text-sm">
          {vis.map((a) => (
            <li key={a.alunoId} className="flex items-center justify-between gap-2 py-1.5">
              <button type="button" className="min-w-0 truncate text-left font-medium text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-500" onClick={() => onFicha(a.alunoId)}>{a.nome}</button>
              <span className="flex shrink-0 items-center gap-2"><span className="text-xs text-slate-500">última: {a.ultimaTexto}, {dm(a.ultima).slice(0, 5)}</span><Badge tom={a.risco ? "alta" : "media"}>{a.diasParado} dias</Badge></span>
            </li>
          ))}
        </ul>
      )}
      {alunos.length > 3 && <button type="button" aria-expanded={tudo} className="mt-2 w-full rounded-lg py-1 text-center text-xs text-slate-500 underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-500" onClick={() => setTudo(!tudo)}>{tudo ? "Mostrar menos" : `Ver mais ${alunos.length - 3}`}</button>}
    </section>
  );
}

function Limites() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const l = limitesParado(state);
  const [v, setV] = useState({ teorica: String(l.teorica), pratica: String(l.pratica), aguardando_exame: String(l.aguardando_exame) });
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const salvar = () => { const r = run((s) => definirLimitesParado(s, { teorica: Number(v.teorica), pratica: Number(v.pratica), aguardando_exame: Number(v.aguardando_exame) }, { usuarioId: u.id, hoje: HOJE })); setMsg(r.ok ? { t: "Limites salvos.", ok: true } : { t: r.erro, ok: false }); };
  const campo = (id: "teorica" | "pratica" | "aguardando_exame", rot: string) => <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-600">{rot}</span><input className={`${inputCls} !w-28`} inputMode="numeric" value={v[id]} onChange={(e) => setV({ ...v, [id]: e.target.value.replace(/\D/g, "").slice(0, 3) })} /></label>;
  return (
    <Mais resumo="Quantos dias sem movimento para considerar o aluno parado">
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">{campo("teorica", "Teórica (dias)")}{campo("pratica", "Prática (dias)")}{campo("aguardando_exame", "Aguardando exame (dias)")}{u.gerencia && <button type="button" className={btnCls} onClick={salvar}>Salvar</button>}</div>
        <p className="text-xs text-slate-500">Conta aula, falta, exame, pagamento ou compra. Parado há mais que o dobro do limite aparece em vermelho (risco de abandono).</p>
        {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      </div>
    </Mais>
  );
}

export function PedagogicoView() {
  const { state } = useStore();
  const abrirFicha = useAbrirFicha();
  const { p, unidade, barra } = useFiltroPeriodo();
  const f = { de: p.de, ate: p.ate, unidade };
  const r = useMemo(() => resumoPedagogico(state, f), [state, p.de, p.ate, unidade]); // eslint-disable-line react-hooks/exhaustive-deps
  const parados = useMemo(() => alunosParados(state, { ate: p.ate, unidade }), [state, p.ate, unidade]);
  const etapas = paradosPorEtapa(parados);
  const lim = limitesParado(state);
  const instrutores = porInstrutor(state, f);
  const faltas = faltasECancelamentos(state, f);

  return (
    <div className="space-y-6">
      <PageHeader titulo="Pedagógico" subtitulo="Como os alunos estão andando: provas, tempo, quem parou e o que atrapalha as aulas." />
      {barra}

      <section aria-label="Indicadores principais" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo="Aprovação teórica (1ª vez)" valor={pct(r.aprovTeorica.pct)} nota={r.aprovTeorica.total ? `${r.aprovTeorica.aprovados} de ${r.aprovTeorica.total} aluno(s)` : "nenhuma prova no período"} />
        <Numero rotulo="Aprovação prática (1ª vez)" valor={pct(r.aprovPratica.pct)} nota={r.aprovPratica.total ? `${r.aprovPratica.aprovados} de ${r.aprovPratica.total} aluno(s)` : "nenhuma prova no período"} />
        <Numero rotulo="Tempo até concluir" valor={r.conclusao.mediaDias === null ? "—" : `${String(r.conclusao.mediaDias).replace(".", ",")} dias`} nota={r.conclusao.concluidos ? `${r.conclusao.concluidos} processo(s) concluído(s)${r.conclusao.estimados ? ` · ${r.conclusao.estimados} sem data exata` : ""}` : "nenhum concluído no período"} />
        <Numero rotulo="Evasão" valor={pct(r.evasao.pct)} nota={r.evasao.total ? `${r.evasao.canceladas} de ${r.evasao.total} matrícula(s) do período` : "nenhuma matrícula no período"} tom={r.evasao.canceladas > 0 ? "alerta" : undefined} />
      </section>

      <Card title={`Alunos parados (${parados.length})`} action={r.risco > 0 ? <Badge tom="alta">{r.risco} em risco de abandono</Badge> : undefined}>
        <div className="grid gap-3 lg:grid-cols-3">{etapas.map((e) => <Etapa key={e.etapa} nome={e.nome} limite={lim[e.etapa]} alunos={e.alunos} onFicha={abrirFicha} />)}</div>
        <p className="mt-3 text-xs text-slate-500">Situação em {dm(p.ate)}. Só alunos com matrícula ativa.</p>
        <div className="mt-3"><Limites /></div>
      </Card>

      <Card title="Instrutores: principal e participantes">
        {instrutores.length === 0 ? <p className="text-sm text-slate-500">Nenhuma aula dada no período.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-slate-500"><tr><th className="py-1.5 font-medium">Instrutor</th><th className="font-medium">Aulas no período</th><th className="font-medium">Alunos como principal</th><th className="font-medium">Como participante</th><th className="font-medium">Aprovação prática (1ª vez)</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {instrutores.map((i) => (
                  <tr key={i.instrutorId}>
                    <td className="py-2 font-medium">{nomeFunc(state, i.instrutorId)}</td><td className="tabular-nums">{i.aulas}</td><td className="tabular-nums">{i.alunosPrincipal}</td><td className="tabular-nums">{i.alunosParticipante}</td>
                    <td className="tabular-nums">{i.praticaTotal ? `${pct(i.praticaPct)} (${i.praticaAprovados} de ${i.praticaTotal})` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">Instrutor principal é quem deu mais aulas ao aluno; quem deu menos é participante. A aprovação considera os alunos em que ele é o principal.</p>
      </Card>

      <Card title="Faltas e cancelamentos de aula">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Aulas realizadas</dt><dd className="text-lg font-bold tabular-nums">{faltas.realizadas}</dd></div>
          <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Faltas do aluno</dt><dd className="text-lg font-bold tabular-nums">{faltas.faltas} <span className="text-sm font-medium text-slate-500">{pct(faltas.faltasPct)}</span></dd></div>
          <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Cancelamentos</dt><dd className="text-lg font-bold tabular-nums">{faltas.canceladas} <span className="text-sm font-medium text-slate-500">{pct(faltas.canceladasPct)}</span></dd></div>
          <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Alunos com 2+ faltas</dt><dd className={`text-lg font-bold tabular-nums ${faltas.reincidentes.length ? "text-red-600" : ""}`}>{faltas.reincidentes.length}</dd></div>
        </dl>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div><h3 className="mb-1 text-sm font-semibold text-slate-800">Motivos dos cancelamentos</h3>
            {faltas.motivos.length === 0 ? <p className="text-sm text-slate-500">Nenhum cancelamento.</p> : <ul className="divide-y divide-slate-100 text-sm">{faltas.motivos.slice(0, 5).map((m) => <li key={m.motivo} className="flex justify-between gap-3 py-1.5"><span>{m.motivo}</span><strong className="tabular-nums">{m.qtd}</strong></li>)}</ul>}
          </div>
          <div><h3 className="mb-1 text-sm font-semibold text-slate-800">Quem mais faltou</h3>
            {faltas.reincidentes.length === 0 ? <p className="text-sm text-slate-500">Ninguém com 2 ou mais faltas.</p> : <ul className="divide-y divide-slate-100 text-sm">{faltas.reincidentes.slice(0, 5).map((a) => <li key={a.alunoId} className="flex justify-between gap-3 py-1.5"><button type="button" className="text-left font-medium text-orange-700 hover:underline" onClick={() => abrirFicha(a.alunoId)}>{a.nome}</button><strong className="tabular-nums">{a.faltas} faltas</strong></li>)}</ul>}
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Os percentuais consideram só aulas que já tiveram desfecho (realizada, falta ou cancelada). O sistema não registra quem pediu o cancelamento além da justificativa.</p>
      </Card>
    </div>
  );
}
