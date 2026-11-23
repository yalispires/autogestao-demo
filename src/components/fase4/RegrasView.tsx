"use client";
import { useState } from "react";
import { Card, Chips, Mais, Simulado, Stepper, PageHeader } from "@/components/ui";
import { atualizarRegras } from "@/domain/agenda";
import { HOJE } from "@/domain/relogio";
import type { Regras } from "@/domain/types";
import { Aviso, btnCls, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { nomeInstrutor } from "./shared";

type Draft = Omit<Regras, "alteracoes">;
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const CAT_NOME: Record<string, string> = { A: "Moto (A)", B: "Carro (B)", C: "Caminhão (C)", D: "Ônibus (D)", E: "Carreta (E)", ACC: "ACC", SIMULADOR: "Simulador" };

function Linha({ titulo, ajuda, children }: { titulo: string; ajuda?: string; children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="max-w-md"><p className="text-sm font-medium">{titulo}</p>{ajuda && <p className="text-xs text-slate-500">{ajuda}</p>}</div>{children}</div>;
}
const Num = ({ nome, v, set, min, max }: { nome: string; v: number; set: (n: number) => void; min: number; max: number }) => (
  <div className="flex flex-col items-end"><Stepper nome={nome} value={v} onChange={(n) => set(Math.min(max, Math.max(min, n)))} /></div>
);
const Chave = ({ v, set, nome }: { v: boolean; set: (b: boolean) => void; nome: string }) => <Chips small label={nome} value={v ? "s" : "n"} onChange={(x) => set(x === "s")} options={[{ id: "n", label: "Desligado" }, { id: "s", label: "Ligado" }]} />;

export function RegrasView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const { alteracoes, ...atual } = state.config;
  const [d, setD] = useState<Draft>(atual);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const set = (p: Partial<Draft>) => setD({ ...d, ...p });
  const mudou = JSON.stringify(d) !== JSON.stringify(atual);
  const dias = d.diasFuncionamento ?? [0, 1, 2, 3, 4, 5, 6]; // dados antigos sem a configuração: todos os dias

  const rot: Record<string, string> = { prazoDesmarcarHoras: "Prazo para desmarcar", diasFuncionamento: "Dias de funcionamento", horaFechamento: "Horário de fechamento", alunoPodeDesmarcar: "Aluno desmarca pelo portal", maxDesmarcacoesAlunoMes: "Desmarcações do aluno por mês", maxAulasDia: "Aulas por dia", maxConsecutivas: "Aulas seguidas", aulasMinimasParaExamePratico: "Aulas mínimas para o prático", exigirProcessoNoExame: "Exame só com protocolo", atendentePodeRetroativo: "Atendente lança/altera aula retroativa", exigirTeoricoParaAula: "Aulas só com teórico aprovado", exigirMedicoParaTeorico: "Teórico só com médico e psicológico apto", indicadoPorObrigatorio: "Indicado por obrigatório", concluirProcessoAutomatico: "Concluir processo automaticamente", mostrarDomingo: "Mostrar domingo", simultaneasPorCategoria: "Aulas simultâneas", maxAulasPorCategoria: "Máximo por categoria" };
  const salvar = () => {
    const diffs = (Object.keys(d) as (keyof Draft)[]).filter((k) => JSON.stringify(d[k]) !== JSON.stringify(atual[k])).map((k) => rot[k]);
    const r = run((s) => atualizarRegras(s, d, { usuarioId: u.id, hoje: HOJE, texto: `Alterou: ${diffs.join(", ")}` }));
    setMsg(r.ok ? { t: "Regras salvas e registradas no histórico.", ok: true } : { t: r.erro, ok: false });
  };

  if (!u.gerencia) return <div className="space-y-4"><PageHeader titulo="Regras de agenda" /><p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Somente gerente ou gestor altera as regras.</p></div>;

  return (
    <div className="space-y-4">
      <PageHeader titulo="Regras de agenda e exames" />
      <Simulado>Valores iniciais ILUSTRATIVOS — a política real de cancelamento, faltas e reposição ainda está pendente de definição (decisão 7). Cada mudança fica registrada no histórico.</Simulado>
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      <Card title="Desmarcar aula">
        <Linha titulo="Prazo mínimo para desmarcar (horas)" ajuda="Desmarcar com menos tempo que isso exige autorização de gerente/gestor."><div className="flex flex-col items-end gap-2"><Chips small label="Atalhos" value={String(d.prazoDesmarcarHoras)} onChange={(v) => set({ prazoDesmarcarHoras: Number(v) })} options={["0", "12", "24", "48"].map((x) => ({ id: x, label: `${x} h` }))} /><Num nome="prazo" v={d.prazoDesmarcarHoras} set={(n) => set({ prazoDesmarcarHoras: n })} min={0} max={168} /></div></Linha>
      </Card>

      <Card title="Dias de funcionamento e desmarcar pelo aluno">
        <div className="divide-y divide-slate-100">
          <Linha titulo="Dias em que a empresa funciona" ajuda="O prazo de desmarcar não termina num dia fechado: se cair, ele recua para o fechamento do último dia aberto. Ex.: com prazo de 12 h, a aula de segunda às 07:00 só pode ser desmarcada até sexta no fechamento.">
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {DIAS.map((nome, i) => (
                <label key={nome} className="flex items-center gap-1.5 text-sm text-slate-700">
                  <input type="checkbox" className="h-4 w-4 accent-orange-600" checked={dias.includes(i)} onChange={(e) => set({ diasFuncionamento: (e.target.checked ? [...dias, i] : dias.filter((x) => x !== i)).sort() })} /> {nome}
                </label>
              ))}
            </div>
          </Linha>
          <Linha titulo="Horário de fechamento" ajuda="Quando o prazo recua para o último dia aberto, ele vale até este horário.">
            <input type="time" aria-label="Horário de fechamento" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" value={d.horaFechamento ?? "18:00"} onChange={(e) => set({ horaFechamento: e.target.value })} />
          </Linha>
          <Linha titulo="Aluno pode desmarcar a própria aula pelo portal" ajuda="Dentro do prazo, a aula é desmarcada na hora, o crédito volta e a secretaria é avisada. Depois do prazo, o aluno só pede exceção. Ligue só quando os alunos tiverem login de verdade.">
            <Chave nome="Aluno desmarca pelo portal" v={d.alunoPodeDesmarcar === true} set={(b) => set({ alunoPodeDesmarcar: b })} />
          </Linha>
          <Linha titulo="Limite de desmarcações pelo aluno por mês" ajuda="0 = sem limite."><Num nome="desmarcações por mês" v={d.maxDesmarcacoesAlunoMes ?? 0} set={(n) => set({ maxDesmarcacoesAlunoMes: n })} min={0} max={31} /></Linha>
        </div>
      </Card>

      <Card title="Aulas do aluno">
        <div className="divide-y divide-slate-100">
          <Linha titulo="Máximo de aulas por dia"><Num nome="aulas por dia" v={d.maxAulasDia} set={(n) => set({ maxAulasDia: n, maxConsecutivas: Math.min(d.maxConsecutivas, n) })} min={1} max={8} /></Linha>
          <Linha titulo="Aulas seguidas por dia" ajuda="Quantas aulas o aluno pode fazer sem intervalo entre elas."><Num nome="aulas seguidas" v={d.maxConsecutivas} set={(n) => set({ maxConsecutivas: n })} min={1} max={d.maxAulasDia} /></Linha>
          <Linha titulo="Aulas mínimas antes do exame prático" ajuda="0 = sem mínimo."><Num nome="aulas mínimas" v={d.aulasMinimasParaExamePratico} set={(n) => set({ aulasMinimasParaExamePratico: n })} min={0} max={100} /></Linha>
        </div>
      </Card>

      <Card title="Instrutor: aulas ao mesmo tempo">
        <div className="divide-y divide-slate-100">
          {Object.keys(d.simultaneasPorCategoria).map((c) => <Linha key={c} titulo={CAT_NOME[c] ?? c} ajuda={c === "A" ? "Ex.: um instrutor acompanhando 2 motos ao mesmo tempo." : undefined}><Num nome={`simultâneas ${c}`} v={d.simultaneasPorCategoria[c]} set={(n) => set({ simultaneasPorCategoria: { ...d.simultaneasPorCategoria, [c]: n } })} min={1} max={6} /></Linha>)}
        </div>
      </Card>

      <Card title="Máximo de aulas por categoria (por aluno)">
        <p className="text-xs text-slate-500">0 = sem limite.</p>
        <div className="divide-y divide-slate-100">
          {Object.keys(d.maxAulasPorCategoria).map((c) => <Linha key={c} titulo={CAT_NOME[c] ?? c}><div className="flex flex-col items-end gap-2"><Chips small label={`Atalhos ${c}`} value={String(d.maxAulasPorCategoria[c])} onChange={(v) => set({ maxAulasPorCategoria: { ...d.maxAulasPorCategoria, [c]: Number(v) } })} options={["0", "10", "20", "30"].map((x) => ({ id: x, label: x === "0" ? "Sem limite" : x }))} /></div></Linha>)}
        </div>
      </Card>

      <Card title="Chaves da empresa">
        <div className="divide-y divide-slate-100">
          <Linha titulo="Atendente pode lançar e alterar aulas retroativas" ajuda="Desligado (padrão): aula em data que já passou — marcar, desmarcar, remarcar ou desfazer presença — só gerente/gestor fazem. Ligado: as atendentes também fazem, e fica registrado quem fez."><Chave nome="Atendente retroativo" v={d.atendentePodeRetroativo === true} set={(b) => set({ atendentePodeRetroativo: b })} /></Linha>
          <Linha titulo="Marcar aulas só com exame teórico aprovado" ajuda="Vale para primeira habilitação. Desligado: dá para marcar aulas antes do teórico (útil para testes)."><Chave nome="Aulas só com teórico aprovado" v={d.exigirTeoricoParaAula !== false} set={(b) => set({ exigirTeoricoParaAula: b })} /></Linha>
          <Linha titulo="Exame teórico só com médico e psicológico apto" ajuda="Desligado: dá para marcar o teórico sem o exame médico e psicológico antes."><Chave nome="Teórico só com médico e psicológico" v={d.exigirMedicoParaTeorico !== false} set={(b) => set({ exigirMedicoParaTeorico: b })} /></Linha>
          <Linha titulo="Exame só com protocolo / nº do processo" ajuda="Desligado: o campo de protocolo some da tela de exames. Ligue quando for usar o número do Detran."><Chave nome="Exame só com protocolo" v={d.exigirProcessoNoExame} set={(b) => set({ exigirProcessoNoExame: b })} /></Linha>
          <Linha titulo="“Indicado por” obrigatório" ajuda="No CRM, origem Indicação ou Instrutor exige o nome de quem indicou."><Chave nome="Indicado por obrigatório" v={d.indicadoPorObrigatorio} set={(b) => set({ indicadoPorObrigatorio: b })} /></Linha>
          <Linha titulo="Concluir processo automaticamente" ajuda="Só conclui quando TODOS os requisitos do aluno estiverem cumpridos."><Chave nome="Concluir automático" v={d.concluirProcessoAutomatico} set={(b) => set({ concluirProcessoAutomatico: b })} /></Linha>
          <Linha titulo="Mostrar domingo na agenda"><Chave nome="Mostrar domingo" v={d.mostrarDomingo} set={(b) => set({ mostrarDomingo: b })} /></Linha>
        </div>
      </Card>

      <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
        <p className="text-sm text-slate-600">{mudou ? "Há mudanças não salvas." : "Nenhuma mudança."}</p>
        <div className="flex gap-2"><button className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50" disabled={!mudou} onClick={() => setD(atual)}>Desfazer</button><button className={btnCls} disabled={!mudou} onClick={salvar}>Salvar regras</button></div>
      </div>

      <Mais resumo={`Histórico de alterações (${alteracoes.length})`}>
        {alteracoes.length === 0 ? <p className="text-xs text-slate-500">Nenhuma alteração ainda.</p> : <ul className="space-y-1 text-xs">{[...alteracoes].reverse().map((a, i) => <li key={i}>{data(a.em)} · {nomeInstrutor(state, a.porId)} · {a.texto}</li>)}</ul>}
      </Mais>
    </div>
  );
}
