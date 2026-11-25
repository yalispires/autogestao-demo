"use client";
// Relatórios comerciais. Todos os números vêm de domain/propostas (a mesma conta do resto do sistema) e cada linha abre os registros contados.
import { Card } from "@/components/ui";
import { useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { BarrasCor, type Cor } from "@/components/dash/blocos";

import { baldes, granularidade } from "@/domain/painelGraficos";
import type { Periodo } from "@/domain/indicadores";
import {
  NOME_ATENCAO, NOME_STATUS, agruparOportunidades, casaAtencao, metricasComerciais, motivosDePerda, propostasDe,
  type Atencao, type Grupo, type Oportunidade,
} from "@/domain/propostas";
import { HOJE } from "@/domain/relogio";
import type { StatusOrc } from "@/domain/types";
import { brl } from "@/lib/money";
import { Exportar, linkCls, pct, unCurta, type Recorte } from "./comum";

const CORES: Cor[] = ["laranja", "azul", "verde", "violeta", "ambar", "ciano", "vermelho", "cinza"];
type Ver = (aba: "orcamentos" | "acompanhamento", r: Recorte) => void;
const ids = (l: Oportunidade[]) => l.map((o) => o.lead.id);

/** Três séries por período: oportunidades novas, propostas apresentadas e vendas. */
function Evolucao({ series }: { series: { rotulo: string; v: [number, number, number] }[] }) {
  const nomes = ["Oportunidades novas", "Propostas apresentadas", "Vendas fechadas"], cores = ["var(--serie-azul)", "var(--serie-laranja)", "var(--serie-verde)"];
  const max = Math.max(1, ...series.flatMap((s) => s.v));
  const W = 640, H = 190, base = H - 24, passo = (W - 30) / Math.max(1, series.length), larg = Math.max(2, Math.min(12, passo / 4));
  const cada = Math.max(1, Math.ceil(series.length / 10));
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-4 text-xs font-medium" aria-hidden>{nomes.map((n, i) => <span key={n} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: cores[i] }} />{n}</span>)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Evolução de oportunidades, propostas e vendas no período">
        <line x1="30" x2={W} y1={base} y2={base} className="stroke-slate-300" /><text x="24" y="14" textAnchor="end" fontSize="11" className="fill-slate-500">{max}</text><text x="24" y={base} textAnchor="end" fontSize="11" className="fill-slate-500">0</text>
        {series.map((s, i) => (
          <g key={i}>
            <title>{`${s.rotulo}: ${s.v.map((v, k) => `${nomes[k]} ${v}`).join(", ")}`}</title>
            {s.v.map((v, k) => <rect key={k} x={32 + i * passo + k * (larg + 1)} y={base - (v / max) * (base - 14)} width={larg} height={(v / max) * (base - 14)} rx="2" style={{ fill: cores[k] }} />)}
            {i % cada === 0 && 32 + i * passo < W - 30 && <text x={32 + i * passo} y={H - 8} fontSize="11" className="fill-slate-500">{s.rotulo}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}

function Tabela({ titulo, coluna, grupos, ver, periodoTexto, filtrosTexto, completo }: { titulo: string; coluna: string; grupos: Grupo[]; ver: Ver; periodoTexto: string; filtrosTexto: string; completo?: boolean }) {
  const th = "px-2 py-2 text-right text-xs font-semibold text-slate-500";
  return (
    <Card title={titulo} action={<Exportar relatorio={() => ({
      titulo, periodoTexto, filtrosTexto,
      colunas: [{ id: "g", rotulo: coluna, tipo: "texto" }, { id: "o", rotulo: "Oportunidades", tipo: "num" }, { id: "p", rotulo: "Propostas", tipo: "num" }, { id: "c", rotulo: "Convertidas", tipo: "num" }, { id: "t", rotulo: "Conversão", tipo: "texto" }, { id: "v", rotulo: "Vendido", tipo: "brl" }, { id: "po", rotulo: "Potencial em aberto", tipo: "brl" }, { id: "tk", rotulo: "Ticket médio vendido", tipo: "brl" }, { id: "r", rotulo: "Retornos pendentes", tipo: "num" }, { id: "a", rotulo: "Atrasados", tipo: "num" }, { id: "m", rotulo: "Motivos de perda", tipo: "texto" }],
      linhas: grupos.map((g) => [g.nome, g.oportunidades.length, g.propostas, g.convertidas, pct(g.conversaoPct), g.vendidoCents, g.potencialCents, g.ticketCents, g.pendentes, g.atrasadas, g.motivos.map((m) => `${m.motivo} (${m.qtd})`).join(", ")]),
    })} />}>
      {grupos.length === 0 ? <p className="text-sm text-slate-600">Sem registros no período.</p> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-slate-200"><tr><th className={`${th} !text-left`}>{coluna}</th><th className={th}>Oport.</th><th className={th}>Propostas</th><th className={th}>Convert.</th><th className={th}>Conversão</th><th className={th}>Vendido</th><th className={th}>Em aberto</th><th className={th}>Ticket</th>{completo && <th className={th}>Atrasados</th>}</tr></thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">{grupos.map((g) => (
            <tr key={g.id}>
              <td className="px-2 py-2"><button type="button" className={linkCls} onClick={() => ver("acompanhamento", { titulo: `${titulo}: ${g.nome}`, leadIds: ids(g.oportunidades) })}>{g.nome}</button>{g.motivos[0] && <span className="block text-[11px] text-slate-500">Mais perdas: {g.motivos[0].motivo}</span>}</td>
              <td className="px-2 text-right">{g.oportunidades.length}</td><td className="px-2 text-right">{g.propostas}</td><td className="px-2 text-right">{g.convertidas}</td><td className="px-2 text-right font-semibold">{pct(g.conversaoPct)}</td>
              <td className="whitespace-nowrap px-2 text-right">{brl(g.vendidoCents)}</td><td className="whitespace-nowrap px-2 text-right">{brl(g.potencialCents)}</td><td className="whitespace-nowrap px-2 text-right">{g.ticketCents === null ? "—" : brl(g.ticketCents)}</td>
              {completo && <td className={`px-2 text-right ${g.atrasadas ? "font-semibold text-red-700" : ""}`}>{g.atrasadas}</td>}
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </Card>
  );
}

export function RelatoriosPropostas({ ops, per, ver, filtrosTexto }: { ops: Oportunidade[]; per: Periodo; ver: Ver; filtrosTexto: string }) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const equipe = u.pode("comercial");
  // sem a permissão de comercial, a pessoa vê só o próprio desempenho
  const base = equipe ? ops : ops.filter((o) => o.responsavelId === u.id);
  const m = metricasComerciais(state, base, per, HOJE);
  const periodoTexto = per.rotulo;
  const orcs = base.flatMap((o) => propostasDe(state, o.lead.id));
  const series = baldes(per.de, per.ate, granularidade(per.de, per.ate)).map((b) => {
    const entre = (d?: string) => !!d && d >= b.de && d <= b.ate;
    return { rotulo: b.rotulo, v: [base.filter((o) => entre(o.criadaEm)).length, orcs.filter((o) => entre(o.apresentadoEm)).length, m.doPeriodo.filter((c) => entre(c.em)).length] as [number, number, number] };
  });
  const daCoorte = orcs.filter((o) => m.coorte.some((c) => c.lead.id === o.leadId));
  const status = (Object.keys(NOME_STATUS) as StatusOrc[]).map((s) => ({ s, l: daCoorte.filter((o) => o.status === s) })).filter((x) => x.l.length);
  const apresentada = (o: Oportunidade) => o.etapa === "ganha" || propostasDe(state, o.lead.id).some((p) => !!p.apresentadoEm || ["enviado", "negociacao", "aprovado", "convertido"].includes(p.status));
  const funil: { nome: string; l: Oportunidade[] }[] = [
    { nome: "Oportunidades criadas", l: m.coorte }, { nome: "Receberam orçamento", l: m.coorte.filter((o) => o.proposta) },
    { nome: "Proposta apresentada", l: m.coorte.filter((o) => o.proposta && apresentada(o)) }, { nome: "Aprovaram ou fecharam", l: m.coorte.filter((o) => o.etapa === "aprovada" || o.etapa === "ganha") }, { nome: "Viraram venda", l: m.convCoorte },
  ];
  const motivos = motivosDePerda(m.perdidas);
  const faixas = [["No mesmo dia ou no seguinte", 0, 1], ["De 2 a 7 dias", 2, 7], ["De 8 a 30 dias", 8, 30], ["Mais de 30 dias", 31, 99999]] as const;
  const esquecidas = (Object.keys(NOME_ATENCAO) as Atencao[]).filter((a) => a !== "hoje").map((a) => ({ a, l: base.filter((o) => casaAtencao(o, a)) }));
  const barras = (itens: { id: string; nome: string; n: number; onClick?: () => void }[], extra?: (n: number) => string) => {
    const max = Math.max(1, ...itens.map((i) => i.n));
    return <BarrasCor itens={itens.map((i, k) => ({ id: i.id, cor: CORES[k % CORES.length], rotulo: i.nome, valor: String(i.n), meio: extra?.(i.n), pct: (i.n / max) * 100, onClick: i.onClick, ariaLabel: `${i.nome}: ${i.n}. Ver registros` }))} />;
  };
  const props = { ver, periodoTexto, filtrosTexto };
  const funcNome = (id: string) => state.funcionarios.find((f) => f.id === id)?.nome ?? "Sem responsável";
  const categorias = (o: Oportunidade) => o.lead.categoria;

  const numeros: [string, string][] = [
    ["Oportunidades no total", String(base.length)], ["Novas no período", String(m.coorte.length)], ["Propostas apresentadas", String(m.emitidas.length)], ["Revisões feitas", String(m.revisoes)],
    ["Valor das propostas vigentes (novas)", brl(m.valorOrcadoCents)], ["Em aberto agora", String(m.abertas.length)], ["Potencial em aberto", brl(m.potencialCents)], ["Potencial com proposta vencida", brl(m.potencialVencidoCents)],
    ["Aprovadas sem venda", `${m.aprovadas.length} (${brl(m.aprovadoSemVendaCents)})`], ["Vendas fechadas no período", String(m.doPeriodo.length)], ["Valor vendido", brl(m.vendidoCents)], ["Conversão da coorte", pct(m.conversaoPct)],
    ["Ticket médio orçado", m.ticketOrcadoCents === null ? "—" : brl(m.ticketOrcadoCents)], ["Ticket médio vendido", m.ticketVendidoCents === null ? "—" : brl(m.ticketVendidoCents)],
    ["Tempo de fechamento", m.tempoMedioDias === null ? "—" : `média ${m.tempoMedioDias} d, mediana ${m.tempoMedianoDias} d (${m.fechamentosContados} venda(s))`], ["Contatos registrados", String(m.retornos)], ["Retornos atrasados", String(m.atrasadas.length)], ["Perdidas no período", String(m.perdidas.length)],
  ];

  return (
    <div className="space-y-4">
      {!equipe && <p className="text-sm text-slate-600">Você vê os números das suas negociações.</p>}
      <Card title={`Resumo de ${per.rotulo}`} action={<Exportar relatorio={() => ({ titulo: "Resumo comercial", periodoTexto, filtrosTexto, colunas: [{ id: "i", rotulo: "Indicador", tipo: "texto" }, { id: "v", rotulo: "Valor", tipo: "texto" }], linhas: numeros })} />}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">{numeros.map(([t, v]) => <div key={t}><dt className="text-xs text-slate-500">{t}</dt><dd className="text-sm font-bold tabular-nums text-slate-900">{v}</dd></div>)}</dl>
        <p className="mt-3 text-xs text-slate-500">Conversão: das oportunidades criadas no período, quantas já viraram venda (revisões não contam de novo).{m.coorteRecente ? " O período é recente: parte dessas negociações ainda pode fechar." : ""} Valores sem taxas estaduais. Potencial não é receita.</p>
      </Card>
      <div className="grid gap-4 xl:grid-cols-3 [&>*]:min-w-0">
        <div className="xl:col-span-2"><Card title="Evolução no período"><Evolucao series={series} /></Card></div>
        <Card title="Funil das novas oportunidades">{barras(funil.map((x) => ({ id: x.nome, nome: x.nome, n: x.l.length, onClick: () => ver("acompanhamento", { titulo: x.nome, leadIds: ids(x.l) }) })))}</Card>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <Card title="Propostas por status">{status.length ? barras(status.map((x) => ({ id: x.s, nome: NOME_STATUS[x.s], n: x.l.length, onClick: () => ver("orcamentos", { titulo: `Status: ${NOME_STATUS[x.s]}`, orcIds: x.l.map((o) => o.id) }) }))) : <p className="text-sm text-slate-600">Sem propostas no período.</p>}</Card>
        <Card title="Motivos de perda">{motivos.length ? barras(motivos.map((x) => ({ id: x.motivo, nome: x.motivo, n: x.qtd, onClick: () => ver("acompanhamento", { titulo: `Perdidas: ${x.motivo}`, leadIds: ids(m.perdidas.filter((o) => (o.lead.desfecho?.motivo ?? "Motivo não informado") === x.motivo)) }) }))) : <p className="text-sm text-slate-600">Nenhuma perda registrada no período.</p>}<p className="mt-3 text-xs text-slate-500">Mostra a frequência; não indica a causa. Sem resposta não conta como recusa.</p></Card>
        <Card title="Tempo até fechar">{m.fechamentosContados ? barras(faixas.map(([nome, de, ate]) => { const l = m.doPeriodo.filter((c) => c.dias !== null && c.dias >= de && c.dias <= ate); return { id: nome, nome, n: l.length, onClick: () => ver("acompanhamento", { titulo: `Fechamento: ${nome}`, leadIds: l.map((c) => c.id) }) }; })) : <p className="text-sm text-slate-600">Nenhuma venda no período.</p>}</Card>
      </div>
      <Tabela {...props} completo titulo="Por responsável comercial" coluna="Pessoa" grupos={agruparOportunidades(state, base, per, (o) => o.responsavelId, funcNome)} />
      {equipe && <Tabela {...props} completo titulo="Por unidade" coluna="Unidade" grupos={agruparOportunidades(state, base, per, (o) => o.lead.unidade, (x) => unCurta(x))} />}
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2 [&>*]:min-w-0">
        <Tabela {...props} titulo="Por categoria" coluna="Categoria" grupos={agruparOportunidades(state, base, per, categorias, (x) => `Categoria ${x}`)} />
        <Tabela {...props} titulo="Por origem do interessado" coluna="Origem" grupos={agruparOportunidades(state, base, per, (o) => o.lead.origem, (x) => x)} />
      </div>
      <p className="text-xs text-slate-500">Origem é como a pessoa conheceu a autoescola; o canal de cada contato fica no histórico. Volume de vendas não mede sozinho a qualidade do atendimento.</p>
      <Card title="Oportunidades que podem estar esquecidas">
        <ul className="divide-y divide-slate-100">{esquecidas.map(({ a, l }) => (
          <li key={a} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span>{NOME_ATENCAO[a]}</span>
            <span className="flex items-center gap-3"><strong className="tabular-nums">{l.length}</strong>{l.length > 0 && <button type="button" className={linkCls} onClick={() => ver("acompanhamento", { titulo: NOME_ATENCAO[a], leadIds: ids(l) })}>Ver</button>}</span></li>
        ))}</ul>
      </Card>
    </div>
  );
}
