"use client";
import { categoriasDaContratacao } from "@/domain/modalidades";
import { composicaoVazia, resolverComposicao } from "@/domain/composicao";
import { COMERCIAIS, nomeDaLinha } from "@/domain/linhas";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { Montador, ResumoDaCompra } from "@/components/vendas/Montador";
import { useIrAoCaixa } from "@/components/vendas/concluir";
import { alunoDeTeste } from "@/domain/alunoTeste";
import { Dinheiro } from "@/components/Dinheiro";
import { Aviso } from "@/components/fase2/store";
import { useState } from "react";
import { Card, Chips, Secao, Simulado, PageHeader } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { filtrarPorBusca } from "@/lib/busca";
import { HOJE } from "@/domain/relogio";
import {
  PASSOS_DA_TELA as PASSOS, finalizarMatricula, novoRascunho, rascunhoDeLead, rascunhoDeOrcamento, totais, validarPasso,
  type PassoId, type Rascunho } from "@/domain/wizard";
import type { State } from "@/domain/types";
import { brl, parseBrl, primeiroNome, toInput } from "@/lib/money";
import { attrsCpf, attrsTelefone, maskCpf, maskTelefone } from "@/lib/mask";
import { unidadesLista } from "@/domain/cadastro";
import { CampoCep, CampoNaturalidade } from "@/components/CamposLocalidade";
import { UFS_BR } from "@/lib/localidades";
import { btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "./store";


function Campo({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`block text-xs text-slate-500 ${className}`}>{label}{children}</label>;
}

/** O montador começa pelo processo escolhido: AB é simultâneo (carro e moto). */
function composicaoDoProcesso(r: Rascunho) {
  const comercial = r.tipoProcesso === "Adição de categoria" ? "adicao" : r.tipoProcesso === "Mudança de categoria" ? "mudanca" : r.categoria === "AB" ? "pacote_simultaneo" : "pacote_inicial";
  const c = composicaoVazia(comercial);
  return comercial !== "pacote_simultaneo" && r.categoria !== "AB" ? { ...c, blocos: [{ id: 1, categoria: r.categoria, quantidade: 0 }] } : c;
}

/** Primeira habilitação: A, B ou as duas. Adição: A ou B. Mudança: as profissionais que a empresa trabalha. */
function categoriasDoProcesso(s: State, processo: string): string[] {
  const lista = categoriasDaContratacao(s, processo === "Adição de categoria" ? "adicao" : processo === "Mudança de categoria" ? "mudanca" : "pacote_inicial");
  return processo === "Primeira habilitação" && lista.length === 2 ? [...lista, "AB"] : lista;
}

export function MatriculaWizard() {
  const { state, run, rascunho, setRascunho } = useStore();
  const [passo, setPasso] = useState(0);
  const [alcancado, setAlcancado] = useState(0);
  const [erroFinal, setErroFinal] = useState("");
  const irAoCaixa = useIrAoCaixa();
  const eu = useUsuarioAtual();
  const [mostrarErros, setMostrarErros] = useState(false);
  const busca = useBusca(state.leads.filter((l) => l.etapa !== "convertido" && l.etapa !== "perdido"), (l) => [l.nome, l.whatsapp, l.id]);

  /** Pessoa e endereço inventados: falta só o processo e o pacote. */
  const comTeste = (base: Rascunho): Rascunho => ({ ...base, ...alunoDeTeste(state, Date.now()), unidade: base.unidade || (unidadesLista(state)[0]?.id ?? "") });
  const classeTeste = "rounded-lg border border-dashed border-slate-400 px-3 py-2 text-sm font-semibold text-slate-700 hover:border-orange-500 hover:text-orange-800";

  // ---------- Tela de entrada: de onde partir ----------
  if (!rascunho) {
    const aprovados = filtrarPorBusca(state.orcamentos.filter((o) => o.status === "aprovado"), busca.q, (o) => { const l = state.leads.find((x) => x.id === o.leadId); return [l?.nome, l?.whatsapp, o.id]; }).resultados;
    const leads = busca.visiveis;
    const iniciar = (r: Rascunho) => { setRascunho(r); setPasso(0); setAlcancado(0); setMostrarErros(false); };
    return (
      <div className="space-y-4">
        <PageHeader titulo="Matrícula completa" />
        <p className="text-sm text-slate-600">Escolha por onde começar. O roteiro leva você passo a passo: dados, endereço, processo, pacote e responsáveis. O pagamento é no Caixa do aluno.</p>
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
        <Card title="3. Pessoa nova"><div className="flex flex-wrap items-center gap-3"><button className={btn2Cls} onClick={() => iniciar(novoRascunho())}>Começar do zero</button><button type="button" className={classeTeste} onClick={() => { iniciar(comTeste(novoRascunho())); setPasso(2); setAlcancado(2); }}>Gerar aluno de teste</button></div></Card>
      </div>
    );
  }

  // ---------- Roteiro ----------
  const travado = !!rascunho.orcamentoId; // itens vêm do orçamento
  const composicao = rascunho.composicao ?? composicaoDoProcesso(rascunho);
  const resolvida = travado ? null : resolverComposicao(state, composicao, { unidade: rascunho.unidade, hoje: HOJE, usuarioId: eu.id });
  // os itens saem do montador a cada tela: trocar a unidade ou o preço na tabela nunca deixa valor velho
  const r: Rascunho = resolvida ? { ...rascunho, itens: resolvida.itens } : rascunho;
  const set = (p: Partial<Rascunho>) => setRascunho({ ...r, ...p });
  const id: PassoId = PASSOS[passo].id;
  const erros = [...validarPasso(state, id, r, HOJE, { pagarNoCaixa: true }), ...(id === "pacote" && resolvida ? resolvida.pendencias : [])];
  const c = totais(state, r);
  const ativos = state.funcionarios.filter((x) => x.ativo);
  const alunoExistente = state.alunos.find((a) => a.cpf === r.cpf.replace(/\D/g, ""));

  const avancar = () => {
    if (erros.length) { setMostrarErros(true); return; }
    setMostrarErros(false); setPasso(passo + 1); setAlcancado(Math.max(alcancado, passo + 1));
  };
  const concluir = () => {
    const res = run((s) => finalizarMatricula(s, r, HOJE, { pagarNoCaixa: true }));
    if (!res.ok) { setErroFinal(res.erro); return; }
    // Matrícula registrada: segue para o Caixa do aluno; ela fica ativa quando o pagamento for concluído.
    const venda = res.state.vendas.find((v) => v.id === res.id)!;
    setRascunho(null); setErroFinal("");
    irAoCaixa(venda.alunoId, "Matrícula registrada. Ela fica ativa quando o pagamento for concluído.");
  };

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
              className={`rounded-full px-3 py-1 ${i === passo ? "bg-orange-700 text-white" : i < passo || i <= alcancado ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-400"}`}>
              {i + 1}. {p.nome}
            </button>
          </li>
        ))}
      </ol>

      <Card title={`Passo ${passo + 1} de ${PASSOS.length} — ${PASSOS[passo].nome}`}>
        {id === "pessoa" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {!r.orcamentoId && <div className="sm:col-span-2"><button type="button" className={classeTeste} onClick={() => set(comTeste(r))}>Preencher com aluno de teste</button></div>}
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
            <Secao titulo="Tipo de processo"><Chips label="Tipo de processo" value={r.tipoProcesso} onChange={(v) => set({ tipoProcesso: v, composicao: undefined, ...(categoriasDoProcesso(state, v).includes(r.categoria) ? {} : { categoria: "" }) })} options={["Primeira habilitação", "Adição de categoria", "Mudança de categoria"].map((x) => ({ id: x, label: x }))} /></Secao>
            <Secao titulo="Categoria"><Chips label="Categoria" value={r.categoria || null} onChange={(v) => set({ categoria: v, composicao: undefined })} options={categoriasDoProcesso(state, r.tipoProcesso).map((x) => ({ id: x, label: x }))} /></Secao>
            <Secao titulo="Unidade"><Chips label="Unidade" value={r.unidade} onChange={(v) => set({ unidade: v })} options={unidadesLista(state)} /></Secao>
            <p className="text-xs text-slate-500">Exigências específicas por categoria (exames, CNH atual) dependem de validação normativa e serão parametrizadas na Fase 6.</p>
          </div>
        )}
        {id === "pacote" && (
          <div className="space-y-4">
            {travado ? <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm">Serviços e preços vêm da proposta.</p> : (
              <Montador value={composicao} onChange={(x) => set({ composicao: x })} resolvida={resolvida!} unidade={r.unidade} modalidades={COMERCIAIS.filter((x) => x !== "avulsa")} />
            )}
            {!travado && (
              <div className="space-y-2">
                <p className="text-xs text-slate-500">Desconto</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chips small label="Desconto" value={parseBrl(r.desconto) === 0 ? "0" : parseBrl(r.desconto) === Math.round(c.comercial * 0.05) ? "5" : parseBrl(r.desconto) === Math.round(c.comercial * 0.1) ? "10" : null}
                    onChange={(v) => set({ desconto: v === "0" ? "" : toInput(Math.round((c.comercial * Number(v)) / 100)) })} options={[{ id: "0", label: "Sem" }, { id: "5", label: "5%" }, { id: "10", label: "10%" }]} />
                  <Dinheiro className={`${inputCls} !w-28`} placeholder="Outro R$" aria-label="Desconto em reais" value={r.desconto} onChange={(e) => set({ desconto: e.target.value })} />
                </div>
                {c.precisaAprovacao && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                    <p className="mb-1 text-sm text-amber-900">Fora da alçada: quem aprova?</p>
                    <Chips small label="Aprovador" value={r.aprovadorId || null} onChange={(v) => set({ aprovadorId: v })} options={ativos.filter((x) => x.cargo === "gerente" || x.cargo === "gestor").map((x) => ({ id: x.id, label: primeiroNome(x.nome) }))} />
                  </div>
                )}
              </div>
            )}
            <ResumoDaCompra resolvida={resolvida ?? { itens: r.itens, porBloco: [], pendencias: [] }} comercialCents={c.comercial} descontoCents={c.desconto} taxasCents={c.taxas} totalCents={c.total} />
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
            <dt className="text-slate-500">Itens</dt><dd>{r.itens.map((l) => `${l.qtd > 1 ? `${l.qtd}x ` : ""}${nomeDaLinha(state, l)}`).join("; ")}</dd>
            <dt className="text-slate-500">Valores</dt><dd>Comercial {brl(c.comercialLiquido)} + taxas {brl(c.taxas)} = <strong>{brl(c.total)}</strong></dd>
            <dt className="text-slate-500">Pagamento</dt><dd>Definido no próximo passo, no Caixa do aluno.</dd>
            <dt className="text-slate-500">Autoria</dt><dd>Negociador {nomeFunc(state, r.negociadorId)} · operador {nomeFunc(state, r.operadorId)} · caixa {nomeFunc(state, r.caixaId)}</dd>
          </dl>
        )}

        {(mostrarErros || id === "revisao") && erros.length > 0 && (
          <ul role="alert" className="mt-3 list-disc rounded-lg bg-red-50 py-2 pl-7 pr-3 text-sm text-red-700">{erros.map((e) => <li key={e}>{e}</li>)}</ul>
        )}
        <Aviso msg={erroFinal ?? ""} />

        <div className="mt-4 flex justify-between gap-2">
          <button className={btn2Cls} disabled={passo === 0} onClick={() => { setPasso(passo - 1); setMostrarErros(false); }}>← Voltar</button>
          {id === "revisao"
            ? <button className={btnCls} disabled={erros.length > 0} onClick={concluir}>Concluir matrícula</button>
            : <button className={btnCls} onClick={avancar}>Avançar →</button>}
        </div>
      </Card>
    </div>
  );
}
