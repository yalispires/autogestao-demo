"use client";
import { itemDaLinha } from "@/domain/linhas";
// Todos os orçamentos: carrega sozinho (a busca só complementa), com filtros, ordenação, colunas e páginas.
import { useState } from "react";
import { Card, Mais } from "@/components/ui";
import { btn2Cls, inputCls, useStore } from "@/components/fase2/store";
import { NOME_STATUS, NOME_VALIDADE, aberta, validadeDe, valoresDaVersao, versaoVigente, type Oportunidade, type Validade } from "@/domain/propostas";
import { PERIODOS, periodo, type PeriodoId } from "@/domain/indicadores";
import { HOJE } from "@/domain/relogio";
import type { Orcamento, StatusOrc } from "@/domain/types";
import { addDays, brl, parseBrl } from "@/lib/money";
import { Dinheiro } from "@/components/Dinheiro";
import { Exportar, Retorno, SeloStatus, TextoValidade, dm, dmCurto, nomeCurto, rotulo, unCurta, type Recorte } from "./comum";
import type { AcaoFicha } from "./Ficha";

export type Abrir = (leadId: string, acao?: AcaoFicha, orcId?: string) => void;
interface Linha { orc: Orcamento; op: Oportunidade; total: number; servico: string; criado: string; validade: Validade; ate: string; busca: string }
type Ordem = "ativos" | "recentes" | "antigos" | "maior" | "menor" | "retorno" | "atrasados" | "vencimento" | "parado";
const ORDENS: { id: Ordem; nome: string }[] = [{ id: "ativos", nome: "Em aberto primeiro" }, { id: "recentes", nome: "Mais recentes" }, { id: "antigos", nome: "Mais antigos" }, { id: "maior", nome: "Maior valor" }, { id: "menor", nome: "Menor valor" }, { id: "retorno", nome: "Próximo retorno" }, { id: "atrasados", nome: "Retornos atrasados" }, { id: "vencimento", nome: "Data de vencimento" }, { id: "parado", nome: "Mais tempo sem movimentação" }];
const COLUNAS = [{ id: "telefone", nome: "Telefone" }, { id: "servico", nome: "Serviço" }, { id: "criado", nome: "Criado em" }, { id: "validade", nome: "Validade" }, { id: "resp", nome: "Responsável" }, { id: "unidade", nome: "Unidade" }, { id: "contato", nome: "Último contato" }, { id: "retorno", nome: "Próximo retorno" }] as const;
type Coluna = (typeof COLUNAS)[number]["id"];
const COLUNAS_PADRAO: Coluna[] = ["servico", "validade", "resp", "retorno"];
const CHAVE_COL = "autogestao:colunas-propostas";
const lerColunas = (): Coluna[] => { try { const x = JSON.parse(localStorage.getItem(CHAVE_COL) ?? "null"); return Array.isArray(x) ? x : COLUNAS_PADRAO; } catch { return COLUNAS_PADRAO; } };
const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const FILTRO_VAZIO = { per: "todos" as PeriodoId | "todos", de: addDays(HOJE, -30), ate: HOJE, status: "" as StatusOrc | "ativos" | "", servico: "", min: "", max: "", validade: "" as Validade | "", retorno: "" as "" | "hoje" | "atrasado" | "sem" };
const POR_PAGINA = 15;

export function Lista({ ops, recorte, onLimparRecorte, abrir, filtrosGerais }: { ops: Oportunidade[]; recorte: Recorte | null; onLimparRecorte: () => void; abrir: Abrir; filtrosGerais: string }) {
  const { state } = useStore();
  const [f, setF] = useState(FILTRO_VAZIO);
  const [q, setQ] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("ativos");
  const [pagina, setPagina] = useState(1);
  const [colunas, setColunas] = useState<Coluna[]>(lerColunas);
  const tem = (c: Coluna) => colunas.includes(c);
  const mudar = (p: Partial<typeof FILTRO_VAZIO>) => { setF({ ...f, ...p }); setPagina(1); };
  const alternar = (c: Coluna) => { const n = tem(c) ? colunas.filter((x) => x !== c) : [...colunas, c]; setColunas(n); try { localStorage.setItem(CHAVE_COL, JSON.stringify(n)); } catch { /* sem armazenamento: vale só agora */ } };

  const todas: Linha[] = ops.flatMap((op) => state.orcamentos.filter((o) => o.leadId === op.lead.id).map((orc) => {
    const v = versaoVigente(orc);
    const nomes = v.itens.map((i) => itemDaLinha(state, i)?.nome ?? i.itemId);
    const venda = state.vendas.find((x) => x.id === orc.vendaId);
    const aluno = state.alunos.find((a) => op.lead.cpf && a.cpf.replace(/\D/g, "") === op.lead.cpf.replace(/\D/g, ""));
    const matriculas = [venda?.matriculaId, ...state.matriculas.filter((m) => m.alunoId === aluno?.id).map((m) => m.id)];
    return { orc, op, total: valoresDaVersao(state, orc).total, servico: nomes.length > 1 ? `${nomes[0]} + ${nomes.length - 1}` : nomes[0] ?? "—", criado: orc.versoes[0].criadoEm, validade: validadeDe(state, v, HOJE), ate: v.validade, busca: semAcento([op.lead.nome, orc.id, op.lead.id, aluno?.codigo, ...matriculas].filter(Boolean).join(" ")) };
  }));
  const intervalo = f.per === "todos" ? null : periodo(f.per, HOJE, { de: f.de, ate: f.ate });
  const termo = semAcento(q.trim()), numeros = q.replace(/\D/g, "");
  const filtradas = todas.filter((l) => {
    if (recorte?.orcIds && !recorte.orcIds.includes(l.orc.id)) return false;
    if (recorte?.leadIds && !recorte.leadIds.includes(l.op.lead.id)) return false;
    if (termo && !l.busca.includes(termo) && !(numeros.length >= 4 && (l.op.lead.whatsapp.replace(/\D/g, "").includes(numeros) || (l.op.lead.cpf ?? "").replace(/\D/g, "").includes(numeros)))) return false;
    if (intervalo && (l.criado < intervalo.de || l.criado > intervalo.ate)) return false;
    if (f.status === "ativos" ? !["rascunho", "enviado", "negociacao", "aprovado", "indefinido"].includes(l.orc.status) : f.status && l.orc.status !== f.status) return false;
    if (f.servico && !versaoVigente(l.orc).itens.some((i) => i.itemId === f.servico)) return false;
    if (parseBrl(f.min) && l.total < parseBrl(f.min)) return false;
    if (parseBrl(f.max) && l.total > parseBrl(f.max)) return false;
    if (f.validade && l.validade !== f.validade) return false;
    if (f.retorno === "hoje" && !l.op.paraHoje) return false;
    if (f.retorno === "atrasado" && !l.op.atrasada) return false;
    if (f.retorno === "sem" && !l.op.semProximaAcao) return false;
    return true;
  });
  const viva = (l: Linha) => (aberta(l.op.etapa) && !["recusado", "cancelado", "convertido"].includes(l.orc.status) ? 0 : 1);
  const recente = (a: Linha, b: Linha) => b.criado.localeCompare(a.criado) || b.orc.id.localeCompare(a.orc.id, "pt-BR", { numeric: true });
  const compara: Record<Ordem, (a: Linha, b: Linha) => number> = {
    ativos: (a, b) => viva(a) - viva(b) || recente(a, b), recentes: recente, antigos: (a, b) => -recente(a, b),
    maior: (a, b) => b.total - a.total, menor: (a, b) => a.total - b.total,
    retorno: (a, b) => (a.op.proximoContato ?? "9999").localeCompare(b.op.proximoContato ?? "9999"),
    atrasados: (a, b) => Number(b.op.atrasada) - Number(a.op.atrasada) || (a.op.proximoContato ?? "9999").localeCompare(b.op.proximoContato ?? "9999"),
    vencimento: (a, b) => a.ate.localeCompare(b.ate), parado: (a, b) => a.op.ultimaMovimentacao.localeCompare(b.op.ultimaMovimentacao),
  };
  const ordenadas = [...filtradas].sort(compara[ordem]);
  const paginas = Math.max(1, Math.ceil(ordenadas.length / POR_PAGINA));
  const atual = Math.min(pagina, paginas);
  const visiveis = ordenadas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const nomeServico = (id: string) => state.catalogo.find((c) => c.id === id)?.nome ?? id;
  const ativos: { texto: string; limpar: () => void }[] = [
    ...(recorte ? [{ texto: recorte.titulo, limpar: onLimparRecorte }] : []),
    ...(f.per !== "todos" ? [{ texto: `Criados: ${intervalo!.rotulo}`, limpar: () => mudar({ per: "todos" }) }] : []),
    ...(f.status ? [{ texto: `Status: ${f.status === "ativos" ? "em aberto" : NOME_STATUS[f.status]}`, limpar: () => mudar({ status: "" }) }] : []),
    ...(f.servico ? [{ texto: nomeServico(f.servico), limpar: () => mudar({ servico: "" }) }] : []),
    ...(parseBrl(f.min) || parseBrl(f.max) ? [{ texto: `Valor ${f.min ? `de R$ ${f.min}` : ""} ${f.max ? `até R$ ${f.max}` : ""}`, limpar: () => mudar({ min: "", max: "" }) }] : []),
    ...(f.validade ? [{ texto: `Validade: ${NOME_VALIDADE[f.validade]}`, limpar: () => mudar({ validade: "" }) }] : []),
    ...(f.retorno ? [{ texto: f.retorno === "hoje" ? "Retorno hoje" : f.retorno === "atrasado" ? "Retorno atrasado" : "Sem acompanhamento", limpar: () => mudar({ retorno: "" }) }] : []),
  ];

  const relatorio = () => ({
    titulo: "Orçamentos", periodoTexto: intervalo ? intervalo.rotulo : `Todos, posição em ${dm(HOJE)}`, filtrosTexto: [filtrosGerais, ...ativos.map((a) => a.texto), q && `busca “${q}”`].filter(Boolean).join(" · "),
    colunas: [{ id: "n", rotulo: "Orçamento", tipo: "texto" as const }, { id: "nome", rotulo: "Interessado", tipo: "texto" as const }, { id: "serv", rotulo: "Serviço", tipo: "texto" as const }, { id: "criado", rotulo: "Criado em", tipo: "data" as const }, { id: "valor", rotulo: "Valor", tipo: "brl" as const }, { id: "status", rotulo: "Status", tipo: "texto" as const }, { id: "validade", rotulo: "Validade", tipo: "data" as const }, { id: "resp", rotulo: "Responsável", tipo: "texto" as const }, { id: "un", rotulo: "Unidade", tipo: "texto" as const }, { id: "ret", rotulo: "Próximo retorno", tipo: "data" as const }],
    linhas: ordenadas.map((l) => [l.orc.id, l.op.lead.nome, l.servico, l.criado, l.total, NOME_STATUS[l.orc.status], l.ate, nomeCurto(state, l.orc.responsavelId), unCurta(l.op.lead.unidade), l.op.proximoContato ?? ""]),
  });

  const acoes = (l: Linha) => {
    const aber = aberta(l.op.etapa) && !["recusado", "cancelado", "convertido"].includes(l.orc.status);
    return (
      <span className="flex items-center justify-end gap-1.5">
        <button type="button" className={`${btn2Cls} !px-2.5 !py-1 text-xs`} onClick={() => abrir(l.op.lead.id, undefined, l.orc.id)} aria-label={`Abrir orçamento ${l.orc.id} de ${l.op.lead.nome}`}>Abrir</button>
        {aber && (
          <select aria-label={`Ações do orçamento ${l.orc.id}`} value="" className="w-24 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-xs" onChange={(e) => { const a = e.target.value as AcaoFicha; abrir(l.op.lead.id, a, l.orc.id); }}>
            <option value="" disabled>Ações…</option>
            <option value="enviar">Ver e enviar</option><option value="contato">Registrar contato</option><option value="retorno">Agendar retorno</option>
            <option value="converter">Aprovar ou converter</option><option value="encerrar">Registrar recusa</option>
          </select>
        )}
      </span>
    );
  };

  const th = "px-2 py-2 text-left text-xs font-semibold text-slate-500";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-56 flex-1"><span className={rotulo}>Buscar</span><input type="search" className={inputCls} autoComplete="off" placeholder="Nome, telefone, CPF, nº do orçamento ou matrícula" value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} /></label>
        <label className="block"><span className={rotulo}>Criados em</span><select className={`${inputCls} !w-44`} value={f.per} onChange={(e) => mudar({ per: e.target.value as typeof f.per })}><option value="todos">Todo o histórico</option>{PERIODOS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <label className="block"><span className={rotulo}>Status</span><select className={`${inputCls} !w-44`} value={f.status} onChange={(e) => mudar({ status: e.target.value as typeof f.status })}><option value="">Todos</option><option value="ativos">Em aberto</option>{(Object.keys(NOME_STATUS) as StatusOrc[]).map((s) => <option key={s} value={s}>{s === "aprovado" ? "Aprovado sem conversão" : NOME_STATUS[s]}</option>)}</select></label>
        <label className="block"><span className={rotulo}>Ordenar por</span><select className={`${inputCls} !w-52`} value={ordem} onChange={(e) => { setOrdem(e.target.value as Ordem); setPagina(1); }}>{ORDENS.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></label>
      </div>
      {f.per === "personalizado" && <div className="flex flex-wrap gap-3"><label><span className={rotulo}>De</span><input type="date" className={`${inputCls} !w-40`} value={f.de} onChange={(e) => mudar({ de: e.target.value })} /></label><label><span className={rotulo}>Até</span><input type="date" className={`${inputCls} !w-40`} value={f.ate} onChange={(e) => mudar({ ate: e.target.value })} /></label></div>}
      <Mais resumo="Mais filtros e colunas">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block"><span className={rotulo}>Serviço</span><select className={inputCls} value={f.servico} onChange={(e) => mudar({ servico: e.target.value })}><option value="">Todos</option>{state.catalogo.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
          <label className="block"><span className={rotulo}>Validade</span><select className={inputCls} value={f.validade} onChange={(e) => mudar({ validade: e.target.value as typeof f.validade })}><option value="">Todas</option>{(Object.keys(NOME_VALIDADE) as Validade[]).map((v) => <option key={v} value={v}>{NOME_VALIDADE[v]}</option>)}</select></label>
          <label className="block"><span className={rotulo}>Retorno</span><select className={inputCls} value={f.retorno} onChange={(e) => mudar({ retorno: e.target.value as typeof f.retorno })}><option value="">Todos</option><option value="hoje">Hoje</option><option value="atrasado">Atrasado</option><option value="sem">Sem acompanhamento</option></select></label>
          <label className="block"><span className={rotulo}>Valor mínimo</span><Dinheiro className={inputCls} placeholder="0,00" value={f.min} onChange={(e) => mudar({ min: e.target.value })} /></label>
          <label className="block"><span className={rotulo}>Valor máximo</span><Dinheiro className={inputCls} placeholder="0,00" value={f.max} onChange={(e) => mudar({ max: e.target.value })} /></label>
        </div>
        <fieldset className="hidden lg:block"><legend className={rotulo}>Colunas da tabela</legend><div className="flex flex-wrap gap-3 text-xs">{COLUNAS.map((c) => <label key={c.id} className="flex items-center gap-1.5"><input type="checkbox" checked={tem(c.id)} onChange={() => alternar(c.id)} />{c.nome}</label>)}</div></fieldset>
      </Mais>
      {ativos.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Filtros ativos">
          {ativos.map((a) => <button key={a.texto} type="button" onClick={a.limpar} className="rounded-full bg-orange-50 px-3 py-1 font-semibold text-orange-900 ring-1 ring-orange-300 hover:bg-orange-100" aria-label={`Remover filtro ${a.texto}`}>{a.texto} ×</button>)}
          <button type="button" className="font-semibold text-slate-600 underline" onClick={() => { setF(FILTRO_VAZIO); setQ(""); onLimparRecorte(); setPagina(1); }}>Limpar filtros</button>
        </div>
      )}

      <Card title={`Orçamentos (${ordenadas.length})`} action={<Exportar relatorio={relatorio} />}>
        {visiveis.length === 0 ? <p className="py-6 text-center text-sm text-slate-600">{todas.length === 0 ? "Ainda não há orçamentos. Use “Novo orçamento” para fazer o primeiro." : "Nenhum orçamento com esses filtros."}</p> : (<>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200"><tr>
                <th className={th}>Interessado</th>{tem("telefone") && <th className={th}>Telefone</th>}{tem("servico") && <th className={th}>Serviço</th>}{tem("criado") && <th className={th}>Criado</th>}
                <th className={`${th} !text-right`}>Valor</th><th className={th}>Status</th>{tem("validade") && <th className={th}>Validade</th>}{tem("resp") && <th className={th}>Responsável</th>}{tem("unidade") && <th className={th}>Unidade</th>}{tem("contato") && <th className={th}>Último contato</th>}{tem("retorno") && <th className={th}>Retorno</th>}<th className={`${th} !text-right`}>Ações</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {visiveis.map((l) => (
                  <tr key={l.orc.id}>
                    <td className="max-w-52 px-2 py-2"><span className="block truncate font-semibold text-slate-900">{l.op.lead.nome}</span><span className="block text-xs text-slate-500">{l.orc.id}{versaoVigente(l.orc).n > 1 ? `, versão ${versaoVigente(l.orc).n}` : ""} · cat. {l.op.lead.categoria}</span></td>
                    {tem("telefone") && <td className="whitespace-nowrap px-2">{l.op.lead.whatsapp}</td>}
                    {tem("servico") && <td className="max-w-44 truncate px-2" title={l.servico}>{l.servico}</td>}
                    {tem("criado") && <td className="px-2">{dmCurto(l.criado)}</td>}
                    <td className="whitespace-nowrap px-2 text-right font-semibold tabular-nums">{brl(l.total)}</td>
                    <td className="px-2"><SeloStatus s={l.orc.status} /></td>
                    {tem("validade") && <td className="px-2 text-xs"><TextoValidade v={["convertido", "recusado", "cancelado"].includes(l.orc.status) ? "vigente" : l.validade} data={l.ate} /></td>}
                    {tem("resp") && <td className="px-2">{nomeCurto(state, l.orc.responsavelId)}</td>}
                    {tem("unidade") && <td className="px-2">{unCurta(l.op.lead.unidade)}</td>}
                    {tem("contato") && <td className="px-2">{dmCurto(l.op.ultimoContato)}</td>}
                    {tem("retorno") && <td className="px-2 text-xs"><Retorno o={l.op} /></td>}
                    <td className="px-2 py-2">{acoes(l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 lg:hidden">
            {visiveis.map((l) => (
              <li key={l.orc.id} className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-sm">
                <div className="flex items-start justify-between gap-2"><p className="min-w-0"><span className="block truncate font-semibold">{l.op.lead.nome}</span><span className="block text-xs text-slate-500">{l.orc.id} · {l.servico}</span></p><strong className="whitespace-nowrap tabular-nums">{brl(l.total)}</strong></div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"><SeloStatus s={l.orc.status} /><span>Retorno: <Retorno o={l.op} /></span><span>{nomeCurto(state, l.orc.responsavelId)}</span></div>
                {acoes(l)}
              </li>
            ))}
          </ul>
        </>)}
        {paginas > 1 && (
          <nav aria-label="Páginas" className="mt-3 flex items-center justify-center gap-3 text-sm">
            <button type="button" className={`${btn2Cls} !py-1`} disabled={atual === 1} onClick={() => setPagina(atual - 1)}>Anterior</button>
            <span>Página {atual} de {paginas}</span>
            <button type="button" className={`${btn2Cls} !py-1`} disabled={atual === paginas} onClick={() => setPagina(atual + 1)}>Próxima</button>
          </nav>
        )}
        <p className="mt-2 text-xs text-slate-500">O valor é o total da versão vigente, com taxas estaduais quando houver.</p>
      </Card>
    </div>
  );
}
