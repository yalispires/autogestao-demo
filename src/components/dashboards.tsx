"use client";
import { Card } from "@/components/ui";
import { Icone } from "@/components/Icone";
import { useAbrirFicha, useIrPara, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { PendenciasResumo } from "@/components/fase4/Resumos";
import { AlunoProcesso } from "@/components/fase5/PortalAluno";
import { InstrutorInicio } from "@/components/fase5/PortalInstrutor";
import { calcularOrcamento } from "@/domain/engine";
import { abertoRecebivel } from "@/domain/finance";
import { periodo } from "@/domain/indicadores";
import { alertasPainel, calcularPainel } from "@/domain/painel";
import { todasPendencias } from "@/domain/pendencias";
import { HOJE } from "@/domain/relogio";
import { useSaudacao } from "@/lib/saudacao";
import { acoesDoPerfil } from "@/lib/menu";
import { brl } from "@/lib/money";
import type { Perfil } from "@/lib/profiles";


const DICA: Record<string, string> = {
  orcamento: "Proposta para o aluno", matricula: "Passo a passo completo", "venda-rapida": "Serviço ou taxa avulsa",
  agendar: "Escolher aluno e horário", receber: "Dar baixa no caixa", exame: "Teórico ou prático", pendencia: "Lembrete ou tarefa",
};

/** Atalhos GRANDES para o que a equipe mais faz. */
function Atalhos({ perfil }: { perfil: Perfil }) {
  const irPara = useIrPara();
  const acoes = acoesDoPerfil(perfil.id);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {acoes.map((a) => (
        <button key={a.id} type="button" onClick={() => irPara(a.slug, a.intencao)} className="group flex min-h-[7.5rem] flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm ring-1 ring-slate-900/[0.05] transition hover:-translate-y-1 hover:shadow-xl hover:ring-orange-300/70">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 text-orange-700 transition group-hover:bg-orange-600 group-hover:text-white"><Icone nome={a.icone} className="h-6 w-6" /></span>
          <span><span className="block text-base font-bold leading-tight text-slate-900">{a.label}</span><span className="mt-0.5 block text-xs text-slate-500">{DICA[a.id] ?? ""}</span></span>
        </button>
      ))}
    </div>
  );
}

function Indicador({ label, valor, nota, tom = "normal", icone }: { label: string; valor: string; nota?: string; tom?: "normal" | "alerta" | "ok"; icone: string }) {
  const cor = tom === "alerta" ? "bg-red-100 text-red-600" : tom === "ok" ? "bg-emerald-100 text-emerald-600" : "bg-orange-100 text-orange-600";
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04]">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${cor}`}><Icone nome={icone} className="h-5 w-5" /></span>
      <div className="min-w-0"><p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p><p className="text-2xl font-bold leading-tight tabular-nums text-slate-900">{valor}</p>{nota && <p className="truncate text-xs text-slate-500">{nota}</p>}</div>
    </div>
  );
}

const diasDe = (de: string, ate: string) => Math.round((new Date(`${ate}T12:00:00Z`).getTime() - new Date(`${de}T12:00:00Z`).getTime()) / 86400000);

function Lista({ titulo, vazio, vazioFlag, children }: { titulo: string; vazio: string; vazioFlag: boolean; children: React.ReactNode }) {
  return <Card title={titulo}>{vazioFlag ? <p className="text-sm text-slate-500">{vazio}</p> : <ul className="divide-y divide-slate-100">{children}</ul>}</Card>;
}

/** Painel do atendimento: números do dia e o que precisa de atenção agora. */
function PainelAtendimento({ gerencia }: { gerencia: boolean }) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const abrirFicha = useAbrirFicha();
  const nome = (id: string) => state.alunos.find((a) => a.id === id)?.nome ?? "—";
  const nomeFunc = (id: string) => state.funcionarios.find((f) => f.id === id)?.nome.split(" ")[0] ?? "—";

  const aulasHoje = state.agenda.aulas.filter((a) => a.status === "agendada" && a.data === HOJE).sort((a, b) => a.hora.localeCompare(b.hora));
  const examesHoje = state.agenda.exames.filter((e) => e.status === "marcado" && e.data === HOJE).sort((a, b) => a.hora.localeCompare(b.hora));
  const abertos = state.fin.recebiveis.filter((r) => !r.substituidoPor && !r.cancelado && abertoRecebivel(r) > 0);
  const vencidas = abertos.filter((r) => r.vencimento < HOJE).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const hoje = abertos.filter((r) => r.vencimento === HOJE);
  const somar = (l: typeof abertos) => l.reduce((a, r) => a + abertoRecebivel(r), 0);
  const orcAbertos = state.orcamentos.filter((o) => o.status === "rascunho" || o.status === "enviado" || o.status === "aprovado");
  const semPagamento = state.vendas.filter((v) => v.pagamentoPendente);
  const todas = todasPendencias(state, HOJE);
  const pend = gerencia ? todas : todas.filter((p) => p.responsavelId === u.id);
  const altas = pend.filter((p) => p.prioridade === "alta").length;
  const agenda = [
    ...aulasHoje.map((a) => ({ k: `a${a.id}`, hora: a.hora, tipo: "Aula", aluno: a.alunoId, det: `${nomeFunc(a.instrutorId)} · ${a.cidade}` })),
    ...examesHoje.map((e) => ({ k: `e${e.id}`, hora: e.hora, tipo: "Exame", aluno: e.alunoId, det: `${e.tipo} · ${e.cidade}` })),
  ].sort((a, b) => a.hora.localeCompare(b.hora));
  const valorOrc = (o: (typeof orcAbertos)[number]) => { const v = o.versoes[o.versoes.length - 1]; return calcularOrcamento(state, v.itens, v.descontoCents, v.entradaCents, v.parcelas, state.funcionarios.find((x) => x.id === o.responsavelId)?.cargo ?? "atendente").total; };


  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Indicador icone="calendar" label="Aulas hoje" valor={String(aulasHoje.length)} nota={aulasHoje.length ? `próxima ${aulasHoje[0].hora}` : "nenhuma marcada"} />
        <Indicador icone="clipboard-check" label="Exames hoje" valor={String(examesHoje.length)} nota={examesHoje.length ? `próximo ${examesHoje[0].hora}` : "nenhum marcado"} />
        <Indicador icone="banknote" label="Parcelas vencidas" valor={brl(somar(vencidas))} nota={`${vencidas.length} parcela(s)`} tom={vencidas.length ? "alerta" : "ok"} />
        <Indicador icone="wallet" label="Vencem hoje" valor={brl(somar(hoje))} nota={`${hoje.length} parcela(s)`} />
        <Indicador icone="file-text" label="Orçamentos abertos" valor={String(orcAbertos.length)} nota="aguardando o cliente" />
        <Indicador icone="bell" label={gerencia ? "Pendências" : "Minhas pendências"} valor={String(pend.length)} nota={altas ? `${altas} urgente(s)` : "nenhuma urgente"} tom={altas ? "alerta" : "normal"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Lista titulo="Agenda de hoje" vazio="Nenhuma aula ou exame marcado para hoje." vazioFlag={agenda.length === 0}>
          {agenda.slice(0, 8).map((x) => (
            <li key={x.k}><button type="button" className="flex w-full items-center gap-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => abrirFicha(x.aluno)}>
              <span className="w-12 font-mono text-sm font-bold text-orange-700">{x.hora}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{nome(x.aluno)}</span><span className="block truncate text-xs text-slate-500">{x.tipo} · {x.det}</span></span>
            </button></li>
          ))}
        </Lista>

        <Lista titulo="Cobranças: vencidas e de hoje" vazio="Nenhuma parcela vencida ou vencendo hoje." vazioFlag={vencidas.length + hoje.length === 0}>
          {[...vencidas, ...hoje].slice(0, 8).map((r) => (
            <li key={r.id}><button type="button" className="flex w-full items-center gap-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => abrirFicha(r.alunoId)}>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{nome(r.alunoId)}</span><span className="block truncate text-xs text-slate-500">{r.descricao}</span></span>
              <span className="text-right"><span className="block font-bold tabular-nums">{brl(abertoRecebivel(r))}</span><span className={`block text-[11px] font-semibold ${r.vencimento < HOJE ? "text-red-600" : "text-amber-600"}`}>{r.vencimento < HOJE ? `${diasDe(r.vencimento, HOJE)} dia(s) de atraso` : "vence hoje"}</span></span>
            </button></li>
          ))}
        </Lista>

        <Lista titulo="Orçamentos para acompanhar" vazio="Nenhum orçamento em aberto." vazioFlag={orcAbertos.length === 0}>
          {orcAbertos.slice(-6).reverse().map((o) => {
            const lead = state.leads.find((l) => l.id === o.leadId);
            const v = o.versoes[o.versoes.length - 1];
            return (
              <li key={o.id}><button type="button" className="flex w-full items-center gap-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => irPara("orcamentos", `orcamentos:ver:${o.leadId}`)}>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{lead?.nome ?? o.id}</span><span className="block truncate text-xs text-slate-500">{o.status} · válido até {v.validade.split("-").reverse().join("/")}</span></span>
                <span className="font-bold tabular-nums">{brl(valorOrc(o))}</span>
              </button></li>
            );
          })}
        </Lista>

        <Lista titulo="Compras aguardando a forma de pagamento" vazio="Nenhuma compra esperando negociação." vazioFlag={semPagamento.length === 0}>
          {semPagamento.slice(0, 6).map((v) => (
            <li key={v.id}><button type="button" className="flex w-full items-center gap-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => abrirFicha(v.alunoId)}>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{nome(v.alunoId)}</span><span className="block truncate text-xs text-slate-500">compra {v.id} · defina no Caixa do aluno</span></span>
              <span className="font-bold tabular-nums">{brl(v.comercialCents + v.taxasCents)}</span>
            </button></li>
          ))}
        </Lista>
      </div>
    </div>
  );
}

/** Atalho da página inicial para o painel do gestor, com os alertas do mês. */
function AtalhoPainel() {
  const { state } = useStore();
  const irPara = useIrPara();
  const u = useUsuarioAtual();
  if (!u.pode("painel")) return null;
  const alertas = alertasPainel(calcularPainel(state, periodo("mes", HOJE), { hoje: HOJE }));
  return (
    <button type="button" onClick={() => irPara("indicadores")} className="group flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm ring-1 ring-slate-900/[0.04] transition hover:-translate-y-0.5 hover:shadow-md hover:ring-orange-300/70">
      <span className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-100 text-orange-700"><Icone nome="trending-up" className="h-5 w-5" /></span><span><span className="block font-bold text-slate-900">Painel do gestor</span><span className="block text-xs text-slate-500">Vendas, caixa, matrículas, aprovação e frota do mês, comparados com o mês anterior</span></span></span>
      <span className="flex flex-wrap items-center gap-2">{alertas.map((a) => <span key={a.id} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${a.tom === "alta" ? "bg-red-50 text-red-700 ring-red-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>{a.texto}</span>)}<span className="text-sm font-semibold text-orange-700">Abrir →</span></span>
    </button>
  );
}

export function Dashboard({ perfil }: { perfil: Perfil }) {
  const saudacao = useSaudacao();
  if (perfil.id === "aluno") return <AlunoProcesso />;
  if (perfil.id === "instrutor") return <InstrutorInicio />;
  const gerencia = perfil.id === "gestor" || perfil.id === "gerente";
  const nome = perfil.usuario.split(" ")[0];
  const dia = new Date(`${HOJE}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  return (
    <div className="space-y-5">
      <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-2xl bg-orange-600 px-5 py-3 text-white">
        <h1 className="relative text-lg font-bold tracking-tight sm:text-xl">{saudacao}, {nome}!</h1>
        <p className="relative text-xs font-medium text-orange-100 first-letter:uppercase">{dia}</p>
      </div>
      <section aria-label="Atalhos"><h2 className="mb-2.5 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">O que você quer fazer?</h2><Atalhos perfil={perfil} /></section>
      <section aria-label="Resumo do atendimento"><h2 className="mb-2.5 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Hoje no atendimento</h2><PainelAtendimento gerencia={gerencia} /></section>
      <section aria-label="Pendências"><PendenciasResumo /></section>
      <AtalhoPainel />
    </div>
  );
}
