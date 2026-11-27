"use client";
import { matriculaEmAberto } from "@/domain/types";
import Link from "next/link";
import { QuestionarioInteresse } from "@/components/dash/QuestionarioInteresse";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, PageHeader } from "@/components/ui";
import { NOME_EXAME, aulasDoAluno, examesDoAluno, saldoAluno } from "@/domain/agenda";
import { abertoRecebivel, carteira, contratoVencido } from "@/domain/finance";
import { etapasDoAluno } from "@/domain/processo";
import { HOJE } from "@/domain/relogio";
import type { Aluno } from "@/domain/types";
import { arquivos, tamanhoLegivel } from "@/lib/arquivos";
import { rotuloCambio, rotuloModalidade } from "@/lib/categorias";
import { brl } from "@/lib/money";
import { Aviso, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { EtapasAluno } from "@/components/fase4/Resumos";
import { diaLabel, nomeCurto } from "@/components/fase4/shared";
import { DesmarcarAula } from "./DesmarcarAula";

/** O aluno "logado" (na demonstração, escolhido no topo). Cada aluno só enxerga os PRÓPRIOS dados. */
function useAlunoLogado(): Aluno | null {
  const { state } = useStore();
  const u = useUsuarioAtual();
  return state.alunos.find((a) => a.id === u.alunoId) ?? null;
}
const SemAluno = () => <Card><p className="text-sm text-slate-600">Nenhum aluno cadastrado ainda.</p></Card>;
const th = "px-2 py-2 text-left text-[11px] font-semibold text-slate-500";

function Atalho({ href, icone, titulo, texto }: { href: string; icone: string; titulo: string; texto: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.05] transition hover:-translate-y-0.5 hover:ring-orange-300/70">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-700"><Icone nome={icone} className="h-6 w-6" /></span>
      <span><span className="block font-bold text-slate-900">{titulo}</span><span className="block text-xs text-slate-500">{texto}</span></span>
    </Link>
  );
}

// ------------------------------------------------------------------ Meu processo (início)
export function AlunoProcesso() {
  const { state } = useStore();
  const aluno = useAlunoLogado();
  if (!aluno) return <SemAluno />;
  const matricula = state.matriculas.find((m) => m.alunoId === aluno.id && matriculaEmAberto(m)) ?? state.matriculas.find((m) => m.alunoId === aluno.id);
  const contrato = state.fin.contratos.find((c) => c.alunoId === aluno.id);
  const proxAula = aulasDoAluno(state, aluno.id).find((a) => a.status === "agendada" && a.data >= HOJE);
  const proxExame = examesDoAluno(state, aluno.id).find((e) => e.status === "marcado" && e.data >= HOJE);
  const abertos = state.fin.recebiveis.filter((r) => r.alunoId === aluno.id && !r.substituidoPor && !r.cancelado && abertoRecebivel(r) > 0);
  const vencidas = abertos.filter((r) => r.vencimento < HOJE);
  const proxParcela = abertos.filter((r) => r.vencimento >= HOJE).sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  const etapas = etapasDoAluno(state, aluno.id);
  const feitas = etapas.filter((e) => e.estado === "feito" || e.estado === "nao_aplica").length;
  const pct = etapas.length ? Math.round((feitas / etapas.length) * 100) : 0;
  const base = `/aluno`;
  const proximo = etapas.find((e) => e.estado === "atual");

  return (
    <div className="space-y-5">
      {proximo && (
        <div role="note" className="rounded-xl border border-orange-300 bg-orange-100 px-4 py-3">
          <p className="text-sm font-semibold text-orange-800">Seu próximo passo</p>
          <p className="text-lg font-bold leading-snug text-slate-900">{proximo.nome}</p>
          <p className="text-sm text-slate-700">Se tiver dúvida sobre como fazer, fale com a secretaria.</p>
        </div>
      )}
      <QuestionarioInteresse alunoId={aluno.id} usuarioId={aluno.id} doAluno />
      <div className="relative overflow-hidden rounded-2xl bg-apoio-800 p-5 text-white sm:p-6">
        <div className="relative flex items-center gap-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-2xl bg-orange-600 ring-2 ring-white/30">
            {aluno.foto
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={aluno.foto} alt="" className="h-full w-full object-cover" />
              : <span className="flex h-full w-full items-center justify-center text-xl font-bold">{aluno.nome.split(" ").slice(0, 2).map((p) => p[0]).join("")}</span>}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-orange-200">Meu processo</p>
            <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">{aluno.nome.split(" ")[0]}, seja bem-vindo(a)!</h1>
            <p className="text-sm text-orange-100/90">{matricula ? `Categoria ${matricula.categoria} · ${matricula.tipoProcesso}` : "Sem matrícula completa"}</p>
          </div>
        </div>
        <div className="relative mt-4">
          <div className="flex items-center justify-between text-xs text-orange-100"><span>Andamento do processo</span><span className="font-semibold">{feitas} de {etapas.length} etapas</span></div>
          <div className="mt-1.5 h-2.5 rounded-full bg-white/15"><div className="h-2.5 rounded-full bg-orange-400" style={{ width: `${pct}%` }} /></div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04]"><p className="text-[11px] font-semibold text-slate-500">Próxima aula</p>{proxAula ? <><p className="mt-1 text-lg font-bold">{diaLabel(proxAula.data)} · {proxAula.hora}</p><p className="text-xs text-slate-500">{state.funcionarios.find((f) => f.id === proxAula.instrutorId)?.nome} · {proxAula.cidade}</p></> : <p className="mt-1 text-sm text-slate-500">Nenhuma aula marcada.</p>}</div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04]"><p className="text-[11px] font-semibold text-slate-500">Próximo exame</p>{proxExame ? <><p className="mt-1 text-lg font-bold">{data(proxExame.data)} · {proxExame.hora}</p><p className="text-xs text-slate-500">{NOME_EXAME[proxExame.tipo]} · {proxExame.local || proxExame.cidade}</p></> : <p className="mt-1 text-sm text-slate-500">Nenhum exame marcado.</p>}</div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04]"><p className="text-[11px] font-semibold text-slate-500">Pagamentos</p>{vencidas.length ? <><p className="mt-1 text-lg font-bold text-red-700">{vencidas.length} parcela(s) vencida(s)</p><p className="text-xs text-slate-500">Procure a secretaria para regularizar.</p></> : proxParcela ? <><p className="mt-1 text-lg font-bold">{brl(abertoRecebivel(proxParcela))}</p><p className="text-xs text-slate-500">vence em {data(proxParcela.vencimento)}</p></> : <p className="mt-1 text-sm font-semibold text-emerald-700">Em dia, nada a pagar.</p>}</div>
      </div>

      {contrato && contrato.assinatura !== "assinado" && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">Seu contrato ainda não foi assinado. Fale com a secretaria.</p>}

      <EtapasAluno alunoId={aluno.id} titulo="Etapas do meu processo" />

      <div className="grid gap-3 sm:grid-cols-2">
        <Atalho href={`${base}/aulas`} icone="calendar" titulo="Aulas e exames" texto="Datas, saldo de aulas e resultados" />
        <Atalho href={`${base}/documentos`} icone="file-signature" titulo="Documentos e contrato" texto="Seu contrato e arquivos enviados" />
        <Atalho href={`${base}/financeiro`} icone="wallet" titulo="Créditos e pagamentos" texto="Parcelas, vencimentos e o que já foi pago" />
        <Atalho href={`${base}/estudos`} icone="book-open" titulo="Estudos e simulados" texto="Material para estudar" />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Aulas e exames
export function AlunoAulasExames() {
  const { state } = useStore();
  const aluno = useAlunoLogado();
  const [aviso, setAviso] = useState("");
  if (!aluno) return <SemAluno />;
  const sd = saldoAluno(state, aluno.id, HOJE);
  const aulas = aulasDoAluno(state, aluno.id);
  const futuras = aulas.filter((a) => a.status === "agendada" && a.data >= HOJE);
  const passadas = aulas.filter((a) => !(a.status === "agendada" && a.data >= HOJE)).reverse();
  const exames = examesDoAluno(state, aluno.id).filter((e) => e.status !== "desmarcado");
  const veic = (id: string) => state.frota.veiculos.find((v) => v.id === id);
  const instr = (id: string) => state.funcionarios.find((f) => f.id === id)?.nome ?? "—";
  return (
    <div className="space-y-4">
      <PageHeader titulo="Aulas e exames" subtitulo="Seus horários, o saldo de aulas e os resultados dos exames." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sd.porCategoria.length === 0 && <p className="text-sm text-slate-500">Sem aulas práticas contratadas.</p>}
        {sd.porCategoria.map((c) => (
          <div key={`${c.categoria}${c.cambio ?? ""}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04]">
            <p className="text-xs font-semibold text-slate-600">{rotuloModalidade(c.categoria, c.cambio)}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{c.livres}<span className="text-sm font-medium text-slate-500"> aulas livres</span></p>
            <p className="text-xs text-slate-500">{c.contratadas} contratadas · {c.utilizadas} feitas · {c.marcadas} marcadas{c.bloqueadas ? ` · ${c.bloqueadas} aguardando liberação` : ""}</p>
          </div>
        ))}
      </div>
      {sd.bloqueadas > 0 && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-xs text-amber-900 ring-1 ring-amber-200">Algumas aulas ainda não foram liberadas: elas dependem do pagamento e das etapas do processo. Em caso de dúvida, fale com a secretaria.</p>}

      {aviso && <Aviso msg={aviso} ok />}
      <Card title={`Próximas aulas (${futuras.length})`}>
        {futuras.length === 0 && <p className="text-sm text-slate-500">Nenhuma aula marcada. Peça à secretaria para agendar.</p>}
        <ul className="divide-y divide-slate-100">
          {futuras.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span><strong>{diaLabel(a.data)} · {a.hora}</strong><span className="block text-xs text-slate-500">{instr(a.instrutorId)} · {veic(a.veiculoId) ? nomeCurto(veic(a.veiculoId)!) : "—"} · {a.cidade}</span></span>
              <Badge tom="info">marcada</Badge>
              <DesmarcarAula aula={a} alunoId={aluno.id} onFeito={setAviso} />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">{state.config.alunoPodeDesmarcar ? "Para remarcar para outro horário, fale com a secretaria." : "Para desmarcar ou remarcar, fale com a secretaria (há um prazo mínimo definido pela autoescola)."}</p>
      </Card>

      <Card title={`Exames (${exames.length})`}>
        {exames.length === 0 && <p className="text-sm text-slate-500">Nenhum exame marcado ainda.</p>}
        <ul className="divide-y divide-slate-100">
          {exames.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span><strong>{NOME_EXAME[e.tipo]}</strong><span className="block text-xs text-slate-500">{data(e.data)} às {e.hora} · {e.cidade}{e.local ? ` · ${e.local}` : ""}{e.veiculoId && veic(e.veiculoId) ? ` · ${nomeCurto(veic(e.veiculoId)!)}` : ""}</span></span>
              <Badge tom={e.status === "aprovado" ? "ok" : e.status === "marcado" ? "info" : "alta"}>{e.status === "marcado" ? "marcado" : e.status}</Badge>
            </li>
          ))}
        </ul>
      </Card>

      {passadas.length > 0 && (
        <Card title="Histórico de aulas">
          <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.06]">
            <table className="w-full min-w-[28rem] text-sm">
              <thead className="bg-slate-50"><tr><th className={th}>Data</th><th className={th}>Hora</th><th className={th}>Instrutor</th><th className={th}>Situação</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {passadas.map((a) => <tr key={a.id}><td className="px-2 py-2">{data(a.data)}</td><td className="px-2 py-2">{a.hora}</td><td className="px-2 py-2">{instr(a.instrutorId)}</td><td className="px-2 py-2"><Badge tom={a.status === "realizada" ? "ok" : a.status === "falta" ? "alta" : "baixa"}>{a.status === "realizada" ? "compareceu" : a.status}</Badge></td></tr>)}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Documentos e contrato
export function AlunoDocumentos() {
  const { state } = useStore();
  const aluno = useAlunoLogado();
  const [msg, setMsg] = useState("");
  if (!aluno) return <SemAluno />;
  const contratos = state.fin.contratos.filter((c) => c.alunoId === aluno.id);
  const docs = [...(aluno.documentos ?? [])].reverse();
  const abrir = async (id: string, nome: string) => {
    try {
      const blob = await arquivos.ler(id);
      if (!blob) { setMsg("Arquivo não encontrado neste aparelho. Peça à secretaria."); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = nome; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMsg("");
    } catch { setMsg("Não consegui abrir o arquivo."); }
  };
  return (
    <div className="space-y-4">
      <PageHeader titulo="Documentos e contrato" subtitulo="Seu contrato e os arquivos que a autoescola guardou para você." />
      <Card title="Contrato">
        {contratos.length === 0 && <p className="text-sm text-slate-500">Você não tem contrato (compra avulsa não gera contrato).</p>}
        {contratos.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm">
            <span><strong>{c.pacote}</strong><span className="block text-xs text-slate-500">Vigência de {data(c.inicio)} a {data(c.fim)} · {brl(c.valorCents)}</span></span>
            <span className="flex gap-1.5"><Badge tom={c.assinatura === "assinado" ? "ok" : "media"}>{c.assinatura === "assinado" ? "assinado" : c.assinatura === "enviado" ? "aguardando assinatura" : "em preparo"}</Badge>{contratoVencido(c, HOJE) && <Badge tom="alta">vencido</Badge>}</span>
          </div>
        ))}
      </Card>
      <Card title={`Arquivos (${docs.length})`}>
        <Aviso msg={msg} />
        {docs.length === 0 && <p className="text-sm text-slate-500">Nenhum arquivo por enquanto.</p>}
        <ul className="divide-y divide-slate-100">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span className="min-w-0"><span className="block break-all font-medium">{d.nome}</span><span className="block text-xs text-slate-500">{d.categoria} · {data(d.em)} · {tamanhoLegivel(d.tamanho)}</span></span>
              <button className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-slate-50" onClick={() => void abrir(d.id, d.nome)}>Baixar</button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Para enviar um documento novo, entregue na secretaria.</p>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ Créditos e pagamentos
export function AlunoFinanceiro() {
  const { state } = useStore();
  const aluno = useAlunoLogado();
  if (!aluno) return <SemAluno />;
  const recs = state.fin.recebiveis.filter((r) => r.alunoId === aluno.id).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const ativas = recs.filter((r) => !r.substituidoPor && !r.cancelado);
  const pago = ativas.reduce((a, r) => a + r.pagoCents, 0);
  const aberto = ativas.reduce((a, r) => a + abertoRecebivel(r), 0);
  const vencido = ativas.filter((r) => r.vencimento < HOJE).reduce((a, r) => a + abertoRecebivel(r), 0);
  const cred = carteira(state, aluno.id);
  const sit = (r: (typeof recs)[number]) => r.substituidoPor || r.cancelado ? ["renegociada", "baixa"] as const : abertoRecebivel(r) === 0 ? ["paga", "ok"] as const : r.vencimento < HOJE ? ["vencida", "alta"] as const : r.vencimento === HOJE ? ["vence hoje", "media"] as const : ["a vencer", "info"] as const;
  return (
    <div className="space-y-4">
      <PageHeader titulo="Créditos e pagamentos" subtitulo="Suas parcelas e o que você contratou. Os pagamentos são feitos na autoescola." />
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-4"><p className="text-[11px] font-semibold text-slate-500">Já pago</p><p className="text-lg font-bold tabular-nums sm:text-2xl">{brl(pago)}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-4"><p className="text-[11px] font-semibold text-slate-500">Falta pagar</p><p className="text-lg font-bold tabular-nums sm:text-2xl">{brl(aberto)}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-4"><p className="text-[11px] font-semibold text-slate-500">Vencido</p><p className={`text-lg font-bold tabular-nums sm:text-2xl ${vencido ? "text-red-700" : ""}`}>{brl(vencido)}</p></div>
      </div>
      <Card title="Parcelas">
        {recs.length === 0 && <p className="text-sm text-slate-500">Nenhuma cobrança.</p>}
        <ul className="divide-y divide-slate-100">
          {recs.map((r) => { const [rot, tom] = sit(r); return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span><strong>{r.descricao}</strong><span className="block text-xs text-slate-500">vence em {data(r.vencimento)}{r.pagoCents > 0 && abertoRecebivel(r) > 0 ? ` · pago ${brl(r.pagoCents)}` : ""}</span></span>
              <span className="flex items-center gap-2"><Badge tom={tom}>{rot}</Badge><strong className="tabular-nums">{brl(r.valorCents)}</strong></span>
            </li>
          ); })}
        </ul>
      </Card>
      <Card title="O que você contratou">
        {cred.length === 0 && <p className="text-sm text-slate-500">Nenhum crédito de aula ou exame.</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {cred.map((l) => (
            <li key={`${l.vendaId}${l.servico}${l.categoria ?? ""}${l.cambio ?? ""}`} className="rounded-2xl border border-slate-100 p-3 text-sm">
              <p className="font-medium">{l.servico === "aula_pratica" ? "Aulas práticas" : l.servico === "exame_teorico" ? "Exame teórico" : "Exame prático"}{l.categoria ? ` — ${rotuloModalidade(l.categoria, l.cambio)}` : l.cambio ? ` — ${rotuloCambio(l.cambio)}` : ""}</p>
              <p className="text-2xl font-bold tabular-nums">{l.disponivel}<span className="text-xs font-normal text-slate-500"> livre(s) de {l.contratado}</span></p>
              <p className="text-xs text-slate-500">{l.utilizado} usado(s){l.bloqueado ? ` · ${l.bloqueado} aguardando liberação` : ""}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ Estudos e simulados
export function AlunoEstudos() {
  return (
    <div className="space-y-4">
      <PageHeader titulo="Estudos e simulados" subtitulo="Material para você se preparar para a prova teórica." />
      <Card>
        <div className="space-y-2 py-4 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-100 text-orange-600"><Icone nome="book-open" className="h-7 w-7" /></span>
          <p className="font-semibold">Em preparação</p>
          <p className="mx-auto max-w-md text-sm text-slate-600">Os simulados e o material de estudo dependem do banco de questões e do conteúdo oficial que a autoescola vai escolher. Por enquanto, peça o material impresso à secretaria.</p>
          <p className="text-xs text-slate-400">Ainda não implementado — decisão de conteúdo pendente.</p>
        </div>
      </Card>
    </div>
  );
}
