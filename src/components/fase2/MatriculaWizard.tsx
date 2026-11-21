"use client";
import { useState } from "react";
import { addDays } from "@/lib/money";
import { Card, Chips, ItemTile, Secao, Simulado, PageHeader } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { filtrarPorBusca } from "@/lib/busca";
import { HOJE } from "@/domain/relogio";
import {
  FORMAS, PASSOS, finalizarMatricula, novoRascunho, pagamentoDoRascunho, planoPagamento, rascunhoDeLead, rascunhoDeOrcamento, totais, validarPasso,
  type LinhaRascunho, type PassoId, type Rascunho,
} from "@/domain/wizard";
import type { FormaPagamento } from "@/domain/types";
import { brl, parseBrl, primeiroNome, toInput } from "@/lib/money";
import { attrsCpf, attrsTelefone, maskCpf, maskTelefone } from "@/lib/mask";
import { unidadesLista } from "@/domain/cadastro";
import { CampoCep, CampoNaturalidade } from "@/components/CamposLocalidade";
import { UFS_BR } from "@/lib/localidades";
import { btn2Cls, btnCls, inputCls, nomeFunc, useIrPara, useStore } from "./store";


function Campo({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`block text-xs text-slate-500 ${className}`}>{label}{children}</label>;
}

export function MatriculaWizard() {
  const { state, run, rascunho, setRascunho } = useStore();
  const [passo, setPasso] = useState(0);
  const [alcancado, setAlcancado] = useState(0);
  const [erroFinal, setErroFinal] = useState("");
  const irPara = useIrPara();
  const [mostrarErros, setMostrarErros] = useState(false);
  const busca = useBusca(state.leads.filter((l) => l.etapa !== "convertido" && l.etapa !== "perdido"), (l) => [l.nome, l.whatsapp, l.id]);

  // ---------- Tela de entrada: de onde partir ----------
  if (!rascunho) {
    const aprovados = filtrarPorBusca(state.orcamentos.filter((o) => o.status === "aprovado"), busca.q, (o) => { const l = state.leads.find((x) => x.id === o.leadId); return [l?.nome, l?.whatsapp, o.id]; }).resultados;
    const leads = busca.visiveis;
    const iniciar = (r: Rascunho) => { setRascunho(r); setPasso(0); setAlcancado(0); setMostrarErros(false); };
    return (
      <div className="space-y-4">
        <PageHeader titulo="Matrícula completa" />
        <p className="text-sm text-slate-600">Escolha por onde começar. O roteiro leva você passo a passo: dados, endereço, processo, pacote, pagamento e responsáveis.</p>
        <CampoBusca b={busca} placeholder="Nome do interessado ou nº do orçamento" />
        {busca.modo === "curto" && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Pesquise acima para ver orçamentos aprovados e interessados — ou comece uma pessoa nova abaixo.</p>}
        {busca.modo !== "curto" && <Card title="1. Orçamento aprovado (recomendado)">
          {aprovados.length === 0 ? <p className="text-sm text-slate-500">Nenhum orçamento aprovado nesta pesquisa.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {aprovados.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                  <span>{o.id} · {state.leads.find((l) => l.id === o.leadId)?.nome}</span>
                  <button className={btnCls} onClick={() => iniciar(rascunhoDeOrcamento(state, o.id))}>Usar este orçamento</button>
                </li>
              ))}
            </ul>
          )}
        </Card>}
        {busca.modo !== "curto" && <Card title="2. Interessado do CRM">
          {leads.length === 0 && <p className="text-sm text-slate-500">Nenhum interessado nesta pesquisa.</p>}
          <ul className="divide-y divide-slate-100 text-sm">
            {leads.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                <span>{l.nome} <span className="text-xs text-slate-500">· cat. {l.categoria} · {l.origem}</span></span>
                <button className={btn2Cls} onClick={() => iniciar(rascunhoDeLead(state, l.id))}>Iniciar</button>
              </li>
            ))}
          </ul>
          <MaisResultados b={busca} />
        </Card>}
        <Card title="3. Pessoa nova"><button className={btn2Cls} onClick={() => iniciar(novoRascunho())}>Começar do zero</button></Card>
      </div>
    );
  }

  // ---------- Roteiro ----------
  const r = rascunho;
  const set = (p: Partial<Rascunho>) => setRascunho({ ...r, ...p });
  const id: PassoId = PASSOS[passo].id;
  const erros = validarPasso(state, id, r, HOJE);
  const c = totais(state, r);
  const pl = planoPagamento(state, r);
  const ativos = state.funcionarios.filter((x) => x.ativo);
  const travado = !!r.orcamentoId; // itens vêm do orçamento
  const alunoExistente = state.alunos.find((a) => a.cpf === r.cpf.replace(/\D/g, ""));

  const avancar = () => {
    if (erros.length) { setMostrarErros(true); return; }
    setMostrarErros(false); setPasso(passo + 1); setAlcancado(Math.max(alcancado, passo + 1));
  };
  const concluir = () => {
    const res = run((s) => finalizarMatricula(s, r, HOJE));
    if (!res.ok) { setErroFinal(res.erro); return; }
    // Matrícula concluída: vai direto para a emissão do contrato dessa matrícula.
    const venda = res.state.vendas.find((v) => v.id === res.id);
    const contrato = res.state.fin.contratos.find((ct) => ct.matriculaId === venda?.matriculaId);
    setRascunho(null); setErroFinal("");
    irPara("contratos", contrato ? `contrato:${contrato.id}` : undefined);
  };
  const setQtd = (itemId: string, qtd: number) =>
    set({ itens: qtd <= 0 ? r.itens.filter((x) => x.itemId !== itemId) : r.itens.some((x) => x.itemId === itemId) ? r.itens.map((x) => x.itemId === itemId ? { ...x, qtd } : x) : [...r.itens, { itemId, qtd }] });
  const formaSel = (v: FormaPagamento | "", on: (f: FormaPagamento) => void, formas: typeof FORMAS = FORMAS) => (
    <Chips small label="Forma de pagamento" value={v || null} onChange={on} options={formas.map((f) => ({ id: f.id, label: f.nome }))} />
  );
  const FORMAS_ENTRADA = FORMAS.filter((f) => f.id === "dinheiro" || f.id === "pix" || f.id === "cartao");
  const novoIdLinha = () => Math.max(0, ...r.restante.map((l) => l.id)) + 1;
  const setLinha = (id: number, patch: Partial<LinhaRascunho>) => set({ restante: r.restante.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const adicionarLinha = () => set({ restante: [...r.restante, { id: novoIdLinha(), forma: "", valor: pl.falta > 0 ? toInput(pl.falta) : "", parcelas: r.restante.length === 0 && r.parcelasOrcamento ? String(r.parcelasOrcamento) : "1", venc: addDays(HOJE, 30) }] });
  const respostaEntrada = (v: "sim" | "nao") => set(v === "nao" ? { temEntrada: "nao", entrada: "", entradaForma: "" } : { temEntrada: "sim" });
  const entradaOk = r.temEntrada === "nao" || (r.temEntrada === "sim" && pl.entrada > 0 && pl.entrada <= pl.total && !!r.entradaForma);
  const mostrarRestante = entradaOk && pl.restanteTotal > 0;
  const pagto = pagamentoDoRascunho(r, HOJE, pl.entrada);
  const NOME = Object.fromEntries(FORMAS.map((f) => [f.id, f.nome])) as Record<FormaPagamento, string>;
  const dm = (d: string) => d.split("-").reverse().join("/");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageHeader titulo="Matrícula completa" />
        <button className={btn2Cls} onClick={() => { if (confirm("Descartar este roteiro?")) setRascunho(null); }}>Descartar</button>
      </div>
      {r.orcamentoId && <Simulado>Partindo do orçamento {r.orcamentoId}: itens, desconto e negociador vêm dele e não podem ser alterados aqui (crie uma nova versão do orçamento para mudar).</Simulado>}

      <ol className="flex flex-wrap gap-1.5 text-xs" aria-label="Etapas">
        {PASSOS.map((p, i) => (
          <li key={p.id}>
            <button disabled={i > alcancado} onClick={() => { setPasso(i); setMostrarErros(false); }}
              className={`rounded-full px-3 py-1 ${i === passo ? "bg-orange-600 text-white" : i < passo || i <= alcancado ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-400"}`}>
              {i + 1}. {p.nome}
            </button>
          </li>
        ))}
      </ol>

      <Card title={`Passo ${passo + 1} de ${PASSOS.length} — ${PASSOS[passo].nome}`}>
        {id === "pessoa" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Nome completo *" className="sm:col-span-2"><input className={inputCls} value={r.nome} onChange={(e) => set({ nome: e.target.value })} /></Campo>
            <Campo label="CPF *"><input className={inputCls} {...attrsCpf} value={r.cpf} onChange={(e) => set({ cpf: maskCpf(e.target.value) })} /></Campo>
            <Campo label="Data de nascimento *"><input className={inputCls} type="date" value={r.nascimento} onChange={(e) => set({ nascimento: e.target.value })} /></Campo>
            <Campo label="Telefone / WhatsApp *"><input className={inputCls} {...attrsTelefone} value={r.telefone} onChange={(e) => set({ telefone: maskTelefone(e.target.value) })} /></Campo>
            <Campo label="E-mail *"><input className={inputCls} type="email" value={r.email} onChange={(e) => set({ email: e.target.value })} /></Campo>
            <Campo label="Nome da mãe *"><input className={inputCls} maxLength={80} value={r.nomeMae} onChange={(e) => set({ nomeMae: e.target.value })} /></Campo>
            <Campo label="Nome do pai (opcional)"><input className={inputCls} maxLength={80} value={r.nomePai} onChange={(e) => set({ nomePai: e.target.value })} /></Campo>
            <Campo label="Nacionalidade *">
              <select className={inputCls} value={r.nacionalidade} onChange={(e) => set({ nacionalidade: e.target.value })}><option>Brasileira</option><option>Estrangeira</option></select>
            </Campo>
            <div className="sm:col-span-2"><p className="mb-1 text-xs text-slate-500">Naturalidade *</p>
              <CampoNaturalidade uf={r.naturalEstado} cidade={r.naturalCidade} onChange={(u, c) => set({ naturalEstado: u, naturalCidade: c })} />
            </div>
            {alunoExistente && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 sm:col-span-2">Este CPF já está cadastrado como <strong>{alunoExistente.nome}</strong> (ID {alunoExistente.codigo}). O cadastro existente será reaproveitado (campos preenchidos não são sobrescritos).</p>}
          </div>
        )}
        {id === "endereco" && (
          <div className="grid gap-3 sm:grid-cols-6">
            <div className="block text-xs text-slate-500 sm:col-span-2">CEP *<CampoCep value={r.cep} onChange={(cep) => set({ cep })} onEndereco={(e) => set({ cidade: e.cidade, uf: e.uf, rua: r.rua || e.rua, bairro: r.bairro || e.bairro })} /></div>
            <Campo label="Rua *" className="sm:col-span-4"><input className={inputCls} value={r.rua} onChange={(e) => set({ rua: e.target.value })} /></Campo>
            <Campo label="Número *" className="sm:col-span-2"><input className={inputCls} value={r.numero} onChange={(e) => set({ numero: e.target.value })} /></Campo>
            <Campo label="Complemento" className="sm:col-span-4"><input className={inputCls} value={r.complemento} onChange={(e) => set({ complemento: e.target.value })} /></Campo>
            <Campo label="Bairro *" className="sm:col-span-2"><input className={inputCls} value={r.bairro} onChange={(e) => set({ bairro: e.target.value })} /></Campo>
            <Campo label="Cidade *" className="sm:col-span-3"><input className={inputCls} value={r.cidade} onChange={(e) => set({ cidade: e.target.value })} /></Campo>
            <Campo label="UF *" className="sm:col-span-1">
              <select className={inputCls} value={r.uf} onChange={(e) => set({ uf: e.target.value })}><option value="">—</option>{UFS_BR.map((u) => <option key={u}>{u}</option>)}</select>
            </Campo>
          </div>
        )}
        {id === "processo" && (
          <div className="space-y-4">
            <Secao titulo="Categoria"><Chips label="Categoria" value={r.categoria} onChange={(v) => set({ categoria: v })} options={["A", "B", "AB", "ACC", "C", "D", "E"].map((x) => ({ id: x, label: x }))} /></Secao>
            <Secao titulo="Tipo de processo"><Chips label="Tipo de processo" value={r.tipoProcesso} onChange={(v) => set({ tipoProcesso: v })} options={["Primeira habilitação", "Adição de categoria", "Mudança de categoria"].map((x) => ({ id: x, label: x }))} /></Secao>
            <Secao titulo="Unidade"><Chips label="Unidade" value={r.unidade} onChange={(v) => set({ unidade: v })} options={unidadesLista(state)} /></Secao>
            <p className="text-xs text-slate-500">Exigências específicas por categoria (exames, CNH atual) dependem de validação normativa e serão parametrizadas na Fase 6.</p>
          </div>
        )}
        {id === "pacote" && (
          <div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
              {state.catalogo.filter((i) => i.ativo !== false).filter((x) => x.tipoVenda === "matricula_completa" || x.grupo === "avulso").map((x) => (
                <ItemTile key={x.id} nome={x.nome} precoCents={x.precoCents} tag={x.grupo === "taxa" ? "repasse" : undefined} disabled={travado}
                  qtd={r.itens.find((i) => i.itemId === x.id)?.qtd ?? 0} onChange={(q) => setQtd(x.id, q)} />
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <p className="text-xs text-slate-500">Desconto</p>
              {travado ? <p className="text-sm">{brl(c.desconto)} (vem do orçamento)</p> : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chips small label="Desconto" value={parseBrl(r.desconto) === 0 ? "0" : parseBrl(r.desconto) === Math.round(c.comercial * 0.05) ? "5" : parseBrl(r.desconto) === Math.round(c.comercial * 0.1) ? "10" : null}
                    onChange={(v) => set({ desconto: v === "0" ? "" : toInput(Math.round((c.comercial * Number(v)) / 100)) })} options={[{ id: "0", label: "Sem" }, { id: "5", label: "5%" }, { id: "10", label: "10%" }]} />
                  <input className={`${inputCls} !w-28`} placeholder="Outro R$" aria-label="Desconto em reais" value={r.desconto} onChange={(e) => set({ desconto: e.target.value })} />
                </div>
              )}
              {c.precisaAprovacao && !travado && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                  <p className="mb-1 text-sm text-amber-900">Fora da alçada: quem aprova?</p>
                  <Chips small label="Aprovador" value={r.aprovadorId || null} onChange={(v) => set({ aprovadorId: v })} options={ativos.filter((x) => x.cargo === "gerente" || x.cargo === "gestor").map((x) => ({ id: x.id, label: primeiroNome(x.nome) }))} />
                </div>
              )}
            </div>
            <p className="mt-3 text-sm">Comercial {brl(c.comercialLiquido)} · Taxas (repasse) {brl(c.taxas)} · <strong>Total {brl(c.total)}</strong></p>
          </div>
        )}
        {id === "pagamento" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-sm">Total a pagar: <strong className="text-lg">{brl(pl.total)}</strong></p>
              {entradaOk && <p className={`text-sm font-medium ${erros.length === 0 ? "text-emerald-700" : pl.falta < 0 ? "text-red-700" : "text-amber-700"}`}>{erros.length === 0 ? "Pagamento completo ✓" : pl.falta > 0 ? `Falta distribuir ${brl(pl.falta)}` : pl.falta < 0 ? `Passou do total em ${brl(-pl.falta)}` : "Valores fechados: falta completar os campos abaixo"}</p>}
            </div>

            <Secao n={1} titulo="Vai ter entrada?">
              <Chips small label="Entrada" value={r.temEntrada || null} onChange={respostaEntrada} options={[{ id: "sim", label: "Sim" }, { id: "nao", label: "Não" }]} />
              {r.temEntrada === "sim" && (
                <div className="space-y-3 rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="block text-xs text-slate-500">Valor da entrada (R$)
                      <input className={`${inputCls} !w-36`} inputMode="decimal" placeholder="0,00" value={r.entrada} onChange={(e) => set({ entrada: e.target.value })} />
                    </label>
                    {[30, 50].map((pc) => <button key={pc} type="button" className={`${btn2Cls} !py-2`} onClick={() => set({ entrada: toInput(Math.round((pl.total * pc) / 100)) })}>{pc}% ({brl(Math.round((pl.total * pc) / 100))})</button>)}
                  </div>
                  {pl.entrada > pl.total && <p className="text-xs text-red-700">A entrada não pode ser maior que o total.</p>}
                  {pl.entrada > 0 && pl.entrada <= pl.total && (<><p className="text-xs text-slate-500">Como a entrada será paga?</p>{formaSel(r.entradaForma, (f) => set({ entradaForma: f }), FORMAS_ENTRADA)}</>)}
                </div>
              )}
            </Secao>

            {mostrarRestante && (
              <Secao n={2} titulo={`Como pagar o restante (${brl(pl.restanteTotal)})?`}>
                {r.restante.map((l, i) => (
                  <div key={l.id} className="space-y-3 rounded-xl border border-slate-200 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-800">Pagamento {i + 1}</p>
                      <button type="button" className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-red-700" onClick={() => set({ restante: r.restante.filter((x) => x.id !== l.id) })}>Remover</button>
                    </div>
                    {formaSel(l.forma, (f) => setLinha(l.id, { forma: f, venc: f === "dinheiro" || f === "pix" || f === "cartao" ? (Number(l.parcelas) > 1 ? addDays(HOJE, 30) : HOJE) : addDays(HOJE, 30) }))}
                    {l.forma && (
                      <div className="flex flex-wrap items-end gap-3">
                        <label className="block text-xs text-slate-500">Valor (R$)
                          <input className={`${inputCls} !w-36`} inputMode="decimal" placeholder="0,00" value={l.valor} onChange={(e) => setLinha(l.id, { valor: e.target.value })} />
                        </label>
                        <label className="block text-xs text-slate-500">Parcelas
                          <select className={`${inputCls} !w-24`} value={l.parcelas} onChange={(e) => setLinha(l.id, { parcelas: e.target.value })}>
                            {Array.from({ length: 36 }, (_, k) => String(k + 1)).map((n) => <option key={n} value={n}>{n === "1" ? "À vista" : `${n}x`}</option>)}
                          </select>
                        </label>
                        <label className="block text-xs text-slate-500">{Number(l.parcelas) > 1 ? "Vencimento da 1ª parcela" : "Vencimento"}
                          <input type="date" className={`${inputCls} !w-44`} value={l.venc} onChange={(e) => setLinha(l.id, { venc: e.target.value })} />
                        </label>
                        {pl.falta !== 0 && <button type="button" className={`${btn2Cls} !py-2`} onClick={() => setLinha(l.id, { valor: toInput(Math.max(0, parseBrl(l.valor) + pl.falta)) })}>Usar o que falta</button>}
                      </div>
                    )}
                    {l.forma && Number(l.parcelas) > 1 && parseBrl(l.valor) > 0 && <p className="text-xs text-slate-500">{l.parcelas}x de cerca de {brl(Math.floor(parseBrl(l.valor) / Number(l.parcelas)))}, uma a cada 30 dias.</p>}
                  </div>
                ))}
                {pl.falta > 0 && <button type="button" className={btn2Cls} onClick={adicionarLinha}>{r.restante.length === 0 ? "+ Escolher a forma de pagamento" : `+ Adicionar mais (falta ${brl(pl.falta)})`}</button>}
              </Secao>
            )}

            {erros.length === 0 && (
              <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <p className="mb-1 font-semibold">Pagamento combinado</p>
                <ul className="space-y-0.5">
                  {(pagto.linhas ?? []).map((l, i) => <li key={i}>{l.entrada ? "Entrada" : l.parcelas > 1 ? `${l.parcelas}x` : "À vista"} — {NOME[l.forma]} · <strong>{brl(l.valorCents)}</strong>{!l.entrada && ` · vence ${dm(l.vencimento)}`}</li>)}
                </ul>
              </div>
            )}
            <p className="text-xs text-slate-500">Aqui se registra a condição combinada. O recebimento só é confirmado pelo caixa — Pix ou comprovante não equivalem a confirmação.</p>
          </div>
        )}
        {id === "responsaveis" && (
          <div className="space-y-4">
            {([["negociadorId", "Quem negociou? (crédito comercial)"], ["operadorId", "Quem conclui a matrícula?"], ["caixaId", "Quem recebe no caixa?"]] as const).map(([k, l]) => (
              <Secao key={k} titulo={l}>
                {k === "negociadorId" && travado
                  ? <p className="text-sm">{nomeFunc(state, r.negociadorId)} <span className="text-xs text-slate-500">(vem do orçamento)</span></p>
                  : <Chips label={l} value={r[k]} onChange={(v) => set({ [k]: v } as Partial<Rascunho>)} options={ativos.map((x) => ({ id: x.id, label: `${primeiroNome(x.nome)} (${x.cargo})` }))} />}
              </Secao>
            ))}
            <p className="text-xs text-slate-500">Quem recebe no caixa não ganha automaticamente o crédito da venda.</p>
          </div>
        )}
        {id === "revisao" && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-slate-500">Aluno</dt><dd>{r.nome} · CPF {r.cpf}</dd>
            <dt className="text-slate-500">Contato</dt><dd>{r.telefone}{r.email ? ` · ${r.email}` : ""}</dd>
            <dt className="text-slate-500">Endereço</dt><dd>{r.rua}, {r.numero}{r.complemento ? ` (${r.complemento})` : ""} — {r.bairro}, {r.cidade}/{r.uf} · CEP {r.cep}</dd>
            <dt className="text-slate-500">Processo</dt><dd>Categoria {r.categoria} · {r.tipoProcesso} · {r.unidade}</dd>
            <dt className="text-slate-500">Itens</dt><dd>{r.itens.map((l) => `${l.qtd}x ${state.catalogo.find((x) => x.id === l.itemId)?.nome}`).join("; ")}</dd>
            <dt className="text-slate-500">Valores</dt><dd>Comercial {brl(c.comercialLiquido)} + taxas {brl(c.taxas)} = <strong>{brl(c.total)}</strong></dd>
            <dt className="text-slate-500">Pagamento</dt><dd>{(pagto.linhas ?? []).map((l) => `${l.entrada ? "Entrada" : l.parcelas > 1 ? `${l.parcelas}x` : "À vista"} ${brl(l.valorCents)} (${NOME[l.forma]})`).join(" + ")}</dd>
            <dt className="text-slate-500">Autoria</dt><dd>Negociador {nomeFunc(state, r.negociadorId)} · operador {nomeFunc(state, r.operadorId)} · caixa {nomeFunc(state, r.caixaId)}</dd>
          </dl>
        )}

        {(mostrarErros || id === "revisao") && erros.length > 0 && (
          <ul role="alert" className="mt-3 list-disc rounded-lg bg-red-50 py-2 pl-7 pr-3 text-sm text-red-700">{erros.map((e) => <li key={e}>{e}</li>)}</ul>
        )}
        {erroFinal && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erroFinal}</p>}

        <div className="mt-4 flex justify-between gap-2">
          <button className={btn2Cls} disabled={passo === 0} onClick={() => { setPasso(passo - 1); setMostrarErros(false); }}>← Voltar</button>
          {id === "revisao"
            ? <button className={btnCls} disabled={erros.length > 0} onClick={concluir}>Concluir matrícula</button>
            : id === "pagamento" && erros.length > 0
              ? <p className="max-w-sm self-center text-right text-xs text-slate-500">Para avançar: {erros[0]}</p>
              : <button className={btnCls} onClick={avancar}>Avançar →</button>}
        </div>
      </Card>
    </div>
  );
}
