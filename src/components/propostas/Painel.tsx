"use client";
// Quadro comercial dos painéis iniciais. Lê a mesma base e as mesmas contas da Central de Propostas.
import { useIrPara, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { BarrasCor, LinhaItem, ListaCurta, Secao, Vazio } from "@/components/dash/blocos";
import { periodo as montarPeriodo, type Periodo } from "@/domain/indicadores";
import { NOME_ATENCAO, NOME_ETAPA, casaAtencao, filtrarOportunidades, metricasComerciais, motivosDePerda, oportunidadesVisiveis, type Atencao, type Oportunidade } from "@/domain/propostas";
import { HOJE } from "@/domain/relogio";
import { brl } from "@/lib/money";
import { dmCurto, linkCls, nomeCurto, pct } from "./comum";

const Numero = ({ t, v, nota, alerta, destaque, onClick }: { t: string; v: string; nota?: string; alerta?: boolean; /** oportunidade à espera de ação */ destaque?: boolean; onClick: () => void }) => (
  <li><button type="button" onClick={onClick} aria-label={`${t}: ${v}${nota ? `, ${nota}` : ""}. Abrir na Central de Propostas`} className={`flex h-full w-full flex-col rounded-lg px-3 py-2 text-left ${destaque ? "bg-orange-100" : "bg-slate-50"} hover:ring-1 hover:ring-orange-400 focus-visible:outline-2 focus-visible:outline-orange-600`}>
    <span className="text-[13px] font-semibold text-slate-600">{t}</span><span className={`text-2xl font-bold tabular-nums ${alerta ? "text-red-700" : destaque ? "text-orange-800" : "text-slate-900"}`}>{v}</span>{nota && <span className="text-[11px] text-slate-500">{nota}</span>}
  </button></li>
);

export function PainelPropostas({ perfil, unidade, periodo }: { perfil: "gestor" | "gerente" | "atendente"; unidade?: string; periodo?: Periodo }) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const per = periodo ?? montarPeriodo("mes", HOJE);
  const visiveis = filtrarOportunidades(oportunidadesVisiveis(state, u.id, HOJE), { unidade });
  // a atendente vê o que é dela: o que negocia ou acompanha
  const ops = perfil === "atendente" ? visiveis.filter((o) => o.responsavelId === u.id || o.acompanhaId === u.id) : visiveis;
  const m = metricasComerciais(state, ops, per, HOJE);
  const de = (a: Atencao) => ops.filter((o) => casaAtencao(o, a));
  const eu = perfil === "atendente" ? u.id : ""; // o recorte aberto é o mesmo que o número contou
  const ir = (a: Atencao, pessoa = eu) => () => irPara("orcamentos", `orcamentos:atencao:${a}:${unidade ?? ""}:${pessoa}`);
  const verAbertas = () => irPara("orcamentos", `orcamentos:abertas:${unidade ?? ""}:${eu}`);
  const verRelatorios = () => irPara("orcamentos", `orcamentos:relatorios:${unidade ?? ""}:${eu}`);
  const abrir = (o: Oportunidade) => irPara("orcamentos", `orcamentos:ver:${o.lead.id}`);
  const central = <button type="button" className={linkCls} onClick={() => irPara("orcamentos")}>Abrir a Central de Propostas</button>;

  if (perfil === "atendente") {
    const minhas = m.doPeriodo.filter((c) => c.negociadorId === u.id);
    const proximas = ops.filter((o) => o.proximoContato || o.etapa === "aprovada").filter((o) => o.etapa !== "ganha").sort((a, b) => Number(b.etapa === "aprovada") - Number(a.etapa === "aprovada") || (a.proximoContato ?? "9999").localeCompare(b.proximoContato ?? "9999"));
    return (
      <Secao id="a-propostas" titulo="Meus orçamentos e retornos" sub="O que eu negocio ou acompanho" acao={central}>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          <Numero t="Retornos de hoje" v={String(de("hoje").length)} onClick={ir("hoje")} />
          <Numero t="Retornos atrasados" v={String(m.atrasadas.length)} alerta={m.atrasadas.length > 0} onClick={ir("atrasada")} />
          <Numero t="Aguardando resposta" v={String(m.abertas.filter((o) => o.etapa === "aguardando_resposta").length)} onClick={() => irPara("orcamentos", `orcamentos:etapa:aguardando_resposta:${unidade ?? ""}:${eu}`)} />
          <Numero t="Aprovadas sem venda" v={String(m.aprovadas.length)} nota={brl(m.aprovadoSemVendaCents)} destaque={m.aprovadas.length > 0} onClick={ir("aprovada")} />
          <Numero t="Minhas vendas de propostas" v={String(minhas.length)} nota={brl(minhas.reduce((a, c) => a + c.valorCents, 0))} onClick={verRelatorios} />
          <Numero t="Minha conversão" v={pct(m.conversaoPct)} nota={`${m.convCoorte.length} de ${m.coorte.length} no mês`} onClick={verRelatorios} />
        </ul>
        <h3 className="mb-1 mt-3 text-sm font-semibold text-slate-900">Próximas ações</h3>
        <ListaCurta itens={proximas} inicial={4} passo={6} vazio="Nenhum retorno marcado." render={(o) => <LinhaItem key={o.lead.id} rotulo={`${o.lead.nome}. Abrir a negociação`} onClick={() => abrir(o)} principal={o.lead.nome} secundario={`${o.etapa === "aprovada" ? "Converter em venda" : o.lead.proximaAcao ?? "Retornar contato"} · ${NOME_ETAPA[o.etapa]}`} direita={<span className={`text-xs font-semibold ${o.atrasada ? "text-red-700" : "text-slate-600"}`}>{o.paraHoje ? "hoje" : o.atrasada ? `atrasado ${dmCurto(o.proximoContato)}` : dmCurto(o.proximoContato)}</span>} />} />
      </Secao>
    );
  }

  const motivos = motivosDePerda(m.perdidas).slice(0, 4);
  const porPessoa = [...new Set(m.atrasadas.map((o) => o.acompanhaId))].map((id) => ({ id, l: m.atrasadas.filter((o) => o.acompanhaId === id) })).sort((a, b) => b.l.length - a.l.length);
  const max = Math.max(1, ...motivos.map((x) => x.qtd), ...porPessoa.map((x) => x.l.length));
  return (
    <Secao id="p-propostas" titulo={perfil === "gestor" ? "Propostas e oportunidades" : "Propostas da unidade"} sub={`Vendas e conversão em ${per.rotulo}; o restante é a posição de hoje`} acao={central}>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Numero t="Em aberto" v={String(m.abertas.length)} nota={`${brl(m.potencialCents)} em potencial`} onClick={verAbertas} />
        <Numero t="Aprovadas sem venda" v={String(m.aprovadas.length)} nota={brl(m.aprovadoSemVendaCents)} destaque={m.aprovadas.length > 0} onClick={ir("aprovada")} />
        <Numero t="Retornos atrasados" v={String(m.atrasadas.length)} alerta={m.atrasadas.length > 0} onClick={ir("atrasada")} />
        {perfil === "gestor"
          ? <Numero t="Vendas de propostas" v={String(m.doPeriodo.length)} nota={brl(m.vendidoCents)} onClick={verRelatorios} />
          : <Numero t={NOME_ATENCAO.sem_responsavel} v={String(de("sem_responsavel").length)} alerta={de("sem_responsavel").length > 0} onClick={ir("sem_responsavel")} />}
        <Numero t="Paradas" v={String(de("parada").length)} nota="podem estar esquecidas" onClick={ir("parada")} />
        <Numero t="Conversão da coorte" v={pct(m.conversaoPct)} nota={`${m.convCoorte.length} de ${m.coorte.length}`} onClick={verRelatorios} />
      </ul>
      <div className="mt-3">
        <h3 className="mb-2 text-sm font-semibold text-slate-900">{perfil === "gestor" ? "Motivos de perda no período" : "Retornos atrasados por pessoa"}</h3>
        {perfil === "gestor"
          ? motivos.length ? <BarrasCor itens={motivos.map((x, i) => ({ id: x.motivo, cor: (["vermelho", "ambar", "violeta", "cinza"] as const)[i], rotulo: x.motivo, valor: String(x.qtd), pct: (x.qtd / max) * 100 }))} /> : <Vazio>Nenhuma perda registrada no período.</Vazio>
          : porPessoa.length ? <BarrasCor itens={porPessoa.map((x) => ({ id: x.id, cor: "vermelho" as const, rotulo: nomeCurto(state, x.id), valor: String(x.l.length), pct: (x.l.length / max) * 100, onClick: ir("atrasada", x.id), ariaLabel: `${nomeCurto(state, x.id)}: ${x.l.length} retorno(s) atrasado(s)` }))} /> : <Vazio>Ninguém com retorno atrasado.</Vazio>}
      </div>
    </Secao>
  );
}
