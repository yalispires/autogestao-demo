"use client";
import { Badge, Card, PageHeader } from "@/components/ui";
import { calcularCac, funilComercial, porOrigem, resumoVendas, vendasPorResponsavel } from "@/domain/comercial";
import { brl } from "@/lib/money";
import { nomeFunc, useStore } from "@/components/fase2/store";
import { useFiltroPeriodo } from "./FiltroPeriodo";

const pct = (v: number | null) => (v === null ? "—" : `${String(v).replace(".", ",")}%`);
const dinheiro = (v: number | null) => (v === null ? "—" : brl(v));

function Numero({ rotulo, valor, nota }: { rotulo: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold text-slate-500">{rotulo}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-slate-500">{nota}</p>}
    </div>
  );
}

export function ComercialView() {
  const { state } = useStore();
  const { p, unidade, barra } = useFiltroPeriodo();
  const f = { de: p.de, ate: p.ate, unidade };
  const funil = funilComercial(state, f), v = resumoVendas(state, f), resp = vendasPorResponsavel(state, f), origens = porOrigem(state, f), cac = calcularCac(state, f);
  const maior = Math.max(1, ...funil.passos.map((x) => x.valor));

  return (
    <div className="space-y-6">
      <PageHeader titulo="Comercial" subtitulo="Do primeiro contato à venda: quantos entram, quantos fecham, por quanto e por quem." />
      {barra}

      <section aria-label="Indicadores principais" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo="Vendas no período" valor={String(v.vendas)} nota={`${v.matriculas} matrícula(s) · ${v.vendasRapidas} venda(s) rápida(s)`} />
        <Numero rotulo="Valor vendido" valor={brl(v.comercialCents)} nota="taxas estaduais fora" />
        <Numero rotulo="Ticket médio" valor={dinheiro(v.ticketMedioCents)} nota={v.ticketMatriculaCents === null ? "por venda" : `matrícula: ${brl(v.ticketMatriculaCents)}`} />
        <Numero rotulo="Conversão de orçamentos" valor={pct(funil.conversaoOrcamentos)} nota="orçamentos feitos que viraram venda" />
      </section>

      <Card title="Funil do período">
        <ol className="space-y-2">
          {funil.passos.map((x) => (
            <li key={x.id} className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_auto]">
              <span className="text-slate-700">{x.rotulo}</span>
              <span className="h-5 overflow-hidden rounded-md bg-slate-100"><span className="block h-full rounded-md bg-orange-500 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(x.valor / maior) * 100}%` }} /></span>
              <span className="w-24 text-right tabular-nums"><strong>{x.valor}</strong>{x.pctDoAnterior !== null && <span className="ml-1.5 text-xs text-slate-500">{pct(x.pctDoAnterior)}</span>}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-slate-500">A porcentagem é em relação ao passo de cima. Hoje há {funil.ativosAgora} interessado(s) em andamento e {funil.perdidos} perdido(s) no total. O sistema guarda a data em que o orçamento foi feito, mas não a de cada mudança de situação — por isso &quot;aprovados&quot; e &quot;viraram venda&quot; são os orçamentos feitos no período que estão assim hoje.</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Descontos">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-slate-500">Total concedido</dt><dd className="text-lg font-bold tabular-nums">{brl(v.descontoCents)}</dd></div>
            <div><dt className="text-xs text-slate-500">Sobre o valor de tabela</dt><dd className="text-lg font-bold tabular-nums">{pct(v.descontoPct)}</dd></div>
            <div><dt className="text-xs text-slate-500">Vendas com desconto</dt><dd className="text-lg font-bold tabular-nums">{v.vendasComDesconto} de {v.vendas}</dd></div>
            <div><dt className="text-xs text-slate-500">Com aprovação do gerente</dt><dd className="text-lg font-bold tabular-nums">{v.descontosAprovados}</dd></div>
          </dl>
        </Card>
        <Card title="Custo para conquistar um aluno (CAC)">
          {cac.tipo === "ok"
            ? <><p className="text-2xl font-bold tabular-nums">{brl(cac.cents)}</p><p className="mt-1 text-sm text-slate-600">{brl(cac.marketingCents)} em marketing pago ÷ {cac.matriculas} matrícula(s).</p></>
            : <><p className="text-2xl font-bold text-slate-400">—</p><p className="mt-1 text-sm text-slate-600">{cac.motivo}</p></>}
          <p className="mt-2 text-xs text-slate-500">Considera só despesas pagas na categoria Marketing. Salário e comissão de vendedora não entram.</p>
        </Card>
      </div>

      <Card title="Vendas por quem negociou">
        {resp.length === 0 ? <p className="text-sm text-slate-500">Nenhuma venda ou orçamento no período.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-slate-500"><tr><th className="py-1.5 font-semibold">Pessoa</th><th className="font-semibold">Vendas</th><th className="font-semibold">Valor</th><th className="font-semibold">Ticket médio</th><th className="font-semibold">Desconto</th><th className="font-semibold">Orçamentos</th><th className="font-semibold">Conversão</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {resp.map((l) => (
                  <tr key={l.funcionarioId}>
                    <td className="py-2">{nomeFunc(state, l.funcionarioId)}{!state.funcionarios.find((x) => x.id === l.funcionarioId)?.ativo && <Badge tom="baixa">inativo</Badge>}</td>
                    <td className="tabular-nums">{l.vendas}</td><td className="tabular-nums">{brl(l.comercialCents)}</td><td className="tabular-nums">{dinheiro(l.ticketMedioCents)}</td>
                    <td className="tabular-nums">{pct(l.descontoPct)}</td><td className="tabular-nums">{l.orcamentos}</td><td className="tabular-nums">{pct(l.conversaoPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">O crédito da venda é de quem conduziu a negociação. Quem cadastrou, recebeu ou ajudou no fechamento fica registrado à parte.</p>
      </Card>

      <Card title="De onde vêm os interessados">
        {origens.length === 0 ? <p className="text-sm text-slate-500">Nenhum interessado novo no período.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-slate-500"><tr><th className="py-1.5 font-semibold">Origem</th><th className="font-semibold">Interessados</th><th className="font-semibold">Viraram aluno</th><th className="font-semibold">Conversão</th><th className="font-semibold">Perdidos</th><th className="font-semibold">Valor vendido</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {origens.map((o) => <tr key={o.origem}><td className="py-2">{o.origem}</td><td className="tabular-nums">{o.leads}</td><td className="tabular-nums">{o.convertidos}</td><td className="tabular-nums">{pct(o.conversaoPct)}</td><td className="tabular-nums">{o.perdidos}</td><td className="tabular-nums">{brl(o.comercialCents)}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
