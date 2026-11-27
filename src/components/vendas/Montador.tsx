"use client";
// Montador único de pacotes: usado na venda rápida, na compra de aulas extras, na matrícula completa e nos orçamentos.
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Chips, Stepper } from "@/components/ui";
import { btn2Cls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { itensAtivos } from "@/domain/catalogo";
import { aplicarModelo, novoBloco, trocarComercial, type BlocoForm, type Composicao, type Resolvida } from "@/domain/composicao";
import { COMERCIAIS, NOME_COMERCIAL, itemDaLinha, precoDaLinha } from "@/domain/linhas";
import { cambiosDaFrota, categoriasDaContratacao, nomeCategoriaVeiculo, nomeModalidade, temCambio } from "@/domain/modalidades";
import { NOME_ORIGEM, QUANTIDADES_RAPIDAS, modelosDisponiveis, temExamePratico, temExameTeorico } from "@/domain/precos";
import { HOJE } from "@/domain/relogio";
import type { Cambio } from "@/domain/types";
import { brl, parseBrl, toInput } from "@/lib/money";

const rot = "mb-1 block text-xs font-medium text-slate-600";
const opc = (on: boolean) => `min-h-10 rounded-xl border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-orange-600 ${on ? "border-transparent bg-orange-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-orange-300 hover:text-orange-800"}`;

function Opcoes<T extends string | number>({ rotulo, valor, opcoes, onChange }: { rotulo: string; valor: T | undefined; opcoes: { id: T; nome: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-1.5">
      {opcoes.map((o) => <button key={o.id} type="button" aria-pressed={valor === o.id} className={opc(valor === o.id)} onClick={() => onChange(o.id)}>{o.nome}</button>)}
    </div>
  );
}

function Bloco({ b, r, categorias, cambios, podeAutorizar, onMudar, onRemover }: { categorias: string[]; /** os que existem na frota para a categoria */ cambios: Cambio[]; b: BlocoForm; r?: Resolvida["porBloco"][number]; podeAutorizar: boolean; onMudar: (p: Partial<BlocoForm>) => void; onRemover?: () => void }) {
  const rapida = QUANTIDADES_RAPIDAS.includes(b.quantidade);
  const [outra, setOutra] = useState(!rapida && b.quantidade > 0);
  const [trocar, setTrocar] = useState(!b.categoria);
  const nome = b.categoria ? nomeCategoriaVeiculo(b.categoria) : "Nova aula";
  const linha = r?.linha;
  const cambio = b.cambio ?? (cambios.length === 1 ? cambios[0] : undefined);
  return (
    <fieldset className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5">
      <legend className="sr-only">Aulas de {nome}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-slate-900">{b.categoria ? `${nome}${b.categoria === "SIMULADOR" ? "" : ` (categoria ${b.categoria})`}` : "Qual categoria?"}</p>
        <span className="flex items-center gap-3 text-xs">
          {!trocar && <button type="button" className="font-medium text-orange-700 underline" onClick={() => setTrocar(true)}>Trocar categoria</button>}
          {onRemover && <button type="button" className="font-medium text-red-700 underline" onClick={onRemover}>Remover</button>}
        </span>
      </div>
      {trocar && <Opcoes rotulo="Categoria" valor={b.categoria || undefined} opcoes={categorias.map((c) => ({ id: c, nome: c === "SIMULADOR" ? "Simulador" : `${nomeCategoriaVeiculo(c)} ${c}` }))} onChange={(categoria) => { onMudar({ categoria, cambio: undefined, quantidade: 0, precoManualCents: undefined }); setTrocar(false); }} />}
      {b.categoria && (<>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {temCambio(b.categoria) && <Opcoes<Cambio> rotulo={`Câmbio: ${nome}`} valor={cambio} opcoes={cambios.map((id) => ({ id, nome: id === "manual" ? "Manual" : "Automático" }))} onChange={(c) => onMudar({ cambio: c, precoManualCents: undefined })} />}
          <div className="flex flex-wrap items-center gap-1.5">
            <Opcoes<number> rotulo={`Quantidade de aulas: ${nome}`} valor={outra ? undefined : b.quantidade || undefined} opcoes={QUANTIDADES_RAPIDAS.map((q) => ({ id: q, nome: String(q) }))} onChange={(quantidade) => { setOutra(false); onMudar({ quantidade, precoManualCents: undefined }); }} />
            {outra
              ? <input autoFocus className={`${inputCls} !w-24 !py-2`} inputMode="numeric" aria-label={`Outra quantidade: ${nome}`} placeholder="Quantas" value={b.quantidade || ""} onChange={(e) => onMudar({ quantidade: Math.min(200, Number(e.target.value.replace(/\D/g, "").slice(0, 3)) || 0), precoManualCents: undefined })} />
              : <button type="button" className={opc(false)} onClick={() => { setOutra(true); onMudar({ quantidade: 0 }); }}>Outra</button>}
          </div>
        </div>
        {linha && <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-slate-700"><span>{linha.aula!.quantidade}x {nomeModalidade(b.categoria, cambio)} <span className="text-xs text-slate-500">({NOME_ORIGEM[linha.aula!.origemPreco]})</span></span><strong className="tabular-nums">{brl(linha.precoUnitCents ?? 0)}</strong></p>}
        {(r?.semPreco || b.precoManualCents !== undefined) && (podeAutorizar
          ? <label className="block"><span className={rot}>Preço autorizado para este bloco (R$)</span><Dinheiro className={`${inputCls} !w-40`} inputMode="decimal" placeholder="0,00" value={b.precoManualCents ? toInput(b.precoManualCents) : ""} onChange={(e) => onMudar({ precoManualCents: parseBrl(e.target.value) || 0 })} /></label>
          : <p className="text-xs text-amber-900">Peça a um gerente ou gestor para informar o preço, ou escolha uma quantidade da tabela.</p>)}
        {r?.erro && !r.semPreco && (cambio || !temCambio(b.categoria)) && b.quantidade > 0 && <p className="text-xs text-red-700">{r.erro}</p>}
        {podeAutorizar && linha && b.precoManualCents === undefined && <button type="button" className="text-xs font-medium text-slate-600 underline" onClick={() => onMudar({ precoManualCents: linha.precoUnitCents })}>Negociar outro preço</button>}
        {b.precoManualCents !== undefined && <button type="button" className="text-xs font-medium text-slate-600 underline" onClick={() => onMudar({ precoManualCents: undefined })}>Voltar ao preço da tabela</button>}
      </>)}
    </fieldset>
  );
}

export function Montador({ value, onChange, resolvida, unidade, modalidades = COMERCIAIS, semAulas = false, atalhos = true }: {
  value: Composicao; onChange: (c: Composicao) => void; resolvida: Resolvida; unidade?: string;
  /** modalidades que fazem sentido nesta tela */ modalidades?: typeof COMERCIAIS;
  /** abre sem bloco de aula (venda de serviço ou taxa); a pessoa adiciona se quiser */ semAulas?: boolean;
  /** botões dos modelos de pacote */ atalhos?: boolean;
}) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const [extra, setExtra] = useState("");
  const modelos = modelosDisponiveis(state, unidade, HOJE);
  const favoritos = modelos.filter((m) => m.favorito);
  const catalogo = itensAtivos(state).filter((c) => !c.creditos?.some((x) => x.servico === "aula_pratica" && !x.cambio));
  const mudarBloco = (id: number, p: Partial<BlocoForm>) => onChange({ ...value, modeloId: undefined, blocos: value.blocos.map((b) => (b.id === id ? { ...b, ...p, ...(p.precoManualCents !== undefined ? { autorizadoPorId: u.id } : {}) } : b)) });
  const qtdExtra = (itemId: string, qtd: number) => onChange({ ...value, extras: qtd <= 0 ? value.extras.filter((x) => x.itemId !== itemId) : value.extras.some((x) => x.itemId === itemId) ? value.extras.map((x) => (x.itemId === itemId ? { ...x, qtd } : x)) : [...value.extras, { itemId, qtd }] });
  const temAulas = value.blocos.length > 0;

  return (
    <div className="space-y-4">
      {atalhos && modelos.some((m) => modalidades.includes(m.comercial)) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-600">Atalhos</span>
          {favoritos.filter((m) => modalidades.includes(m.comercial)).map((m) => <button key={m.id} type="button" className={opc(value.modeloId === m.id)} aria-pressed={value.modeloId === m.id} onClick={() => onChange(aplicarModelo(state, value, m.id, { unidade, hoje: HOJE }))}>{m.nome}</button>)}
          <select className={`${inputCls} !w-auto !py-2`} aria-label="Outros modelos de pacote" value="" onChange={(e) => e.target.value && onChange(aplicarModelo(state, value, e.target.value, { unidade, hoje: HOJE }))}>
            <option value="">Outro modelo…</option>
            {modelos.filter((m) => modalidades.includes(m.comercial)).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </div>
      )}

      {modalidades.length > 1 && <Chips label="Como está contratando?" value={value.comercial || null} onChange={(c) => onChange(trocarComercial(value, c))} options={modalidades.map((c) => ({ id: c, label: NOME_COMERCIAL[c] }))} />}

      {value.blocos.map((b) => (
        <Bloco key={`${value.comercial}-${b.id}-${value.modeloId ?? ""}`} categorias={categoriasDaContratacao(state, value.comercial)} cambios={cambiosDaFrota(state, b.categoria)} b={b} r={resolvida.porBloco.find((x) => x.blocoId === b.id)} podeAutorizar={u.gerencia} onMudar={(p) => mudarBloco(b.id, p)}
          onRemover={value.blocos.length > 1 || semAulas ? () => onChange({ ...value, modeloId: undefined, blocos: value.blocos.filter((x) => x.id !== b.id) }) : undefined} />
      ))}
      {value.comercial !== "" && categoriasDaContratacao(state, value.comercial).length === 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">Não há veículo ativo para esta contratação. Cadastre o veículo em Frota e viagens.</p>}
      {value.comercial !== "" && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button type="button" className="text-sm font-semibold text-orange-700 underline underline-offset-2" onClick={() => onChange({ ...value, modeloId: undefined, blocos: [...value.blocos, novoBloco(value)] })}>{temAulas ? "Adicionar outro tipo de aula" : "Adicionar aulas"}</button>
          {temAulas && temExamePratico(value.comercial) && <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={value.exames} onChange={(e) => onChange({ ...value, exames: e.target.checked, modeloId: undefined })} /> {temExameTeorico(value.comercial) ? "Inclui a marcação dos exames (teórico e prático)" : "Inclui a marcação do exame prático"}</label>}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1"><span className={rot}>Serviço ou taxa (opcional)</span>
          <select className={inputCls} value={extra} onChange={(e) => setExtra(e.target.value)}>
            <option value="">Selecione…</option>
            {(["avulso", "taxa", "pacote"] as const).map((g) => { const l = catalogo.filter((c) => c.grupo === g); return l.length ? <optgroup key={g} label={g === "avulso" ? "Serviços" : g === "taxa" ? "Taxas estaduais" : "Pacotes cadastrados"}>{l.map((c) => <option key={c.id} value={c.id}>{c.nome} ({brl(c.precoCents)})</option>)}</optgroup> : null; })}
          </select>
        </label>
        <button type="button" className={btn2Cls} disabled={!extra} onClick={() => { qtdExtra(extra, (value.extras.find((x) => x.itemId === extra)?.qtd ?? 0) + 1); setExtra(""); }}>Adicionar</button>
      </div>
      {value.extras.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-2xl bg-slate-50 px-4 text-sm">
          {value.extras.map((l) => { const c = itemDaLinha(state, l); return (
            <li key={l.itemId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0 flex-1 font-medium">{c?.nome}{c?.grupo === "taxa" && <span className="ml-1 text-xs font-normal text-slate-500">repasse ao órgão</span>}</span>
              <Stepper nome={c?.nome ?? "item"} value={l.qtd} onChange={(q) => qtdExtra(l.itemId, q)} />
              <span className="w-24 text-right font-medium tabular-nums">{brl(precoDaLinha(state, l))}</span>
              <button type="button" className="text-xs text-red-700 underline" onClick={() => qtdExtra(l.itemId, 0)}>Remover</button>
            </li>); })}
        </ul>
      )}
    </div>
  );
}

/** Resumo do que está sendo contratado: fica ao lado do montador no computador e abaixo no celular. */
export function ResumoDaCompra({ resolvida, comercialCents, descontoCents, taxasCents, totalCents, children }: { resolvida: Resolvida; comercialCents: number; descontoCents: number; taxasCents: number; totalCents: number; children?: React.ReactNode }) {
  const { state } = useStore();
  return (
    <section aria-label="Resumo da contratação" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:sticky lg:top-20">
      <h3 className="text-sm font-bold text-slate-900">Resumo da contratação</h3>
      {resolvida.itens.length === 0 ? <p className="text-sm text-slate-600">Nada escolhido ainda.</p> : (
        <ul className="space-y-1.5 text-sm">{resolvida.itens.map((l) => <li key={l.itemId} className="flex justify-between gap-3"><span className="min-w-0 break-words">{l.qtd > 1 ? `${l.qtd}x ` : ""}{itemDaLinha(state, l)?.nome}</span><span className="shrink-0 tabular-nums">{brl(precoDaLinha(state, l))}</span></li>)}</ul>
      )}
      {(descontoCents > 0 || taxasCents > 0) && (
        <dl className="space-y-0.5 border-t border-slate-300 pt-2 text-xs text-slate-600">
          <div className="flex justify-between"><dt>Serviços</dt><dd className="tabular-nums">{brl(comercialCents)}</dd></div>
          {descontoCents > 0 && <div className="flex justify-between"><dt>Desconto</dt><dd className="tabular-nums">−{brl(descontoCents)}</dd></div>}
          {taxasCents > 0 && <div className="flex justify-between"><dt>Taxas (repasse)</dt><dd className="tabular-nums">{brl(taxasCents)}</dd></div>}
        </dl>
      )}
      <p className="flex items-baseline justify-between gap-3 border-t border-slate-300 pt-2"><span className="text-sm font-semibold">Total</span><strong className="text-2xl tabular-nums">{brl(totalCents)}</strong></p>
      {children}
    </section>
  );
}
