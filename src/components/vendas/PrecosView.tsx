"use client";
// Tabela de preços das aulas, modelos de pacote e a regra para quantidade sem preço. Só o gestor altera.
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Abas, Badge, Card, PageHeader } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { unidadesLista } from "@/domain/cadastro";
import { COMERCIAIS, NOME_COMERCIAL } from "@/domain/linhas";
import { CATEGORIAS_AULA, emStandby, idModalidade, lerModalidade, modalidadesDaFrota, nomeModalidade, temCambio } from "@/domain/modalidades";
import { NOME_SEM_PRECO, QUANTIDADES_RAPIDAS, configPrecos, definirPoliticaSemPreco, modelosDe, precificar, salvarModelo, salvarPreco } from "@/domain/precos";
import { HOJE } from "@/domain/relogio";
import type { Cambio, ConfigPrecos, ModalidadeComercial, ModeloPacote } from "@/domain/types";
import { brl, parseBrl, toInput } from "@/lib/money";

const rot = "mb-1 block text-xs font-medium text-slate-600";
const COLUNAS = [1, ...QUANTIDADES_RAPIDAS];
const limpa = (v: string) => v.replace(/[^\d,]/g, "").slice(0, 10);
type Msg = { t: string; ok: boolean };
interface Celula { modalidade: string; quantidade: number; valor: string; promocao: boolean; ate: string }

export function PrecosView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const gestor = u.perfil === "gestor";
  const [aba, setAba] = useState<"tabela" | "modelos" | "regras">("tabela");
  const [msg, setMsg] = useState<Msg>({ t: "", ok: false });
  const dizer = (r: { ok: boolean; erro?: string }, t: string) => { setMsg({ t: r.ok ? t : r.erro!, ok: r.ok }); return r.ok; };

  if (!u.gerencia) return <div className="space-y-4"><PageHeader titulo="Preços e modelos" /><p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Somente gestor ou gerente acessa esta tela.</p></div>;
  return (
    <div className="space-y-4">
      <PageHeader titulo="Preços e modelos" subtitulo="Os preços de aula usados em orçamentos e vendas. Mudar aqui não altera o que já foi vendido." />
      {!gestor && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Você pode consultar. Só o gestor altera preços, modelos e regras.</p>}
      <Abas label="Preços e modelos" value={aba} onChange={(a) => { setAba(a); setMsg({ t: "", ok: false }); }} options={[{ id: "tabela", label: "Tabela de preços" }, { id: "modelos", label: "Modelos de pacote" }, { id: "regras", label: "Como o preço é calculado" }]} />
      {aba === "tabela" && <Tabela gestor={gestor} dizer={dizer} />}
      {aba === "modelos" && <Modelos gestor={gestor} dizer={dizer} />}
      {aba === "regras" && (
        <Card title="Qual preço vale">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>Preço fechado do modelo, enquanto os blocos forem exatamente os do modelo.</li>
            <li>Promoção vigente para a quantidade exata.</li>
            <li>Preço da tabela para a quantidade exata. O preço da unidade vale mais que o geral, e o da modalidade mais que o “Todas”.</li>
            <li>Quantidade sem preço próprio: a regra abaixo.</li>
            <li>Preço digitado por gerente ou gestor, registrado com quem autorizou.</li>
          </ol>
          <p className="mt-2 text-sm text-slate-700">O desconto da venda entra uma única vez, depois, sobre os serviços. Taxas não recebem desconto.</p>
          <label className="mt-3 block max-w-md"><span className={rot}>Quando a quantidade não tem preço próprio</span>
            <select className={inputCls} disabled={!gestor} value={configPrecos(state).semPreco} onChange={(e) => dizer(run((s) => definirPoliticaSemPreco(s, e.target.value as ConfigPrecos["semPreco"], { usuarioId: u.id, hoje: HOJE })), "Regra salva.")}>
              {(Object.keys(NOME_SEM_PRECO) as ConfigPrecos["semPreco"][]).map((k) => <option key={k} value={k}>{NOME_SEM_PRECO[k]}</option>)}
            </select>
          </label>
          <p className="mt-3 text-xs text-slate-600">Versão atual da tabela: {configPrecos(state).versao}. Cada venda guarda o preço, a versão usada e quem negociou.</p>
        </Card>
      )}
      <Aviso msg={msg.t} ok={msg.ok} />
    </div>
  );
}

type Dizer = (r: { ok: boolean; erro?: string }, t: string) => boolean;

function Tabela({ gestor, dizer }: { gestor: boolean; dizer: Dizer }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [comercial, setComercial] = useState<ModalidadeComercial | "todas">("todas");
  const [unidade, setUnidade] = useState("");
  const [editando, setEditando] = useState<Celula | null>(null);
  const cfg = configPrecos(state);
  const linhas = [...new Set([...["B-manual", "B-automatico", "A-manual", "A-automatico"], ...modalidadesDaFrota(state), ...cfg.itens.map((x) => idModalidade(x.categoria, x.cambio))])].filter((m) => !emStandby(state, lerModalidade(m).categoria));
  const proprio = (m: string, q: number, promocao: boolean) => cfg.itens.find((x) => idModalidade(x.categoria, x.cambio) === m && x.quantidade === q && x.comercial === comercial && (x.unidade ?? "") === unidade && !!x.promocao === promocao);
  const abrir = (m: string, q: number) => { const p = proprio(m, q, false); setEditando({ modalidade: m, quantidade: q, valor: p ? toInput(p.precoCents) : "", promocao: false, ate: "" }); };
  const gravar = (remover = false) => {
    if (!editando) return;
    const { categoria, cambio } = lerModalidade(editando.modalidade);
    const atual = proprio(editando.modalidade, editando.quantidade, editando.promocao);
    const ok = dizer(run((s) => salvarPreco(s, { id: atual?.id, categoria, cambio, comercial, quantidade: editando.quantidade, precoCents: parseBrl(editando.valor), ...(unidade ? { unidade } : {}), ...(editando.promocao ? { promocao: true, de: HOJE, ate: editando.ate } : {}), remover, usuarioId: u.id, hoje: HOJE })), remover ? "Preço retirado." : "Preço salvo.");
    if (ok) setEditando(null);
  };
  const promocoes = cfg.itens.filter((x) => x.promocao);

  return (
    <Card title="Preço de cada tipo de aula">
      <div className="flex flex-wrap gap-3">
        <label className="block"><span className={rot}>Modalidade comercial</span><select className={`${inputCls} !w-56`} value={comercial} onChange={(e) => { setComercial(e.target.value as ModalidadeComercial | "todas"); setEditando(null); }}><option value="todas">Todas (preço geral)</option>{COMERCIAIS.map((c) => <option key={c} value={c}>{NOME_COMERCIAL[c]}</option>)}</select></label>
        <label className="block"><span className={rot}>Unidade</span><select className={`${inputCls} !w-52`} value={unidade} onChange={(e) => { setUnidade(e.target.value); setEditando(null); }}><option value="">Todas as unidades</option>{unidadesLista(state).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
      </div>
      <p className="mt-2 text-xs text-slate-600">Em cinza: o preço que o sistema usaria hoje sem um preço próprio nesta combinação. “Autorizar” = só com preço digitado por gerente ou gestor.</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead><tr className="text-left text-xs text-slate-600"><th scope="col" className="py-2 pr-2">Tipo de aula</th>{COLUNAS.map((q) => <th key={q} scope="col" className="px-1 py-2">{q === 1 ? "Avulsa" : `${q} aulas`}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {linhas.map((m) => { const { categoria, cambio } = lerModalidade(m); return (
              <tr key={m}>
                <th scope="row" className="py-2 pr-2 text-left font-semibold">{nomeModalidade(categoria, cambio)}</th>
                {COLUNAS.map((q) => {
                  const p = proprio(m, q, false);
                  const efetivo = precificar(state, { categoria, cambio, comercial: comercial === "todas" ? "avulsa" : comercial, quantidade: q, unidade: unidade || undefined, hoje: HOJE });
                  const texto = p ? brl(p.precoCents) : efetivo ? brl(efetivo.precoCents) : "Autorizar";
                  return <td key={q} className="px-1 py-1"><button type="button" disabled={!gestor} aria-label={`Preço de ${nomeModalidade(categoria, cambio)}, ${q === 1 ? "aula avulsa" : `${q} aulas`}: ${texto}`} className={`w-full rounded-lg border px-2 py-2 tabular-nums focus-visible:outline-2 focus-visible:outline-orange-600 ${p ? "border-slate-300 bg-white font-semibold" : "border-dashed border-slate-300 text-slate-500"} enabled:hover:border-orange-400`} onClick={() => abrir(m, q)}>{texto}</button></td>;
                })}
              </tr>); })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        {gestor && <label className="flex items-center gap-2">Outra categoria ou quantidade:
          <select className={`${inputCls} !w-48 !py-1.5`} aria-label="Acrescentar tipo de aula à tabela" value="" onChange={(e) => e.target.value && setEditando({ modalidade: e.target.value, quantidade: 1, valor: "", promocao: false, ate: "" })}>
            <option value="">Selecione…</option>
            {CATEGORIAS_AULA.filter((c) => !emStandby(state, c)).flatMap((c) => (temCambio(c) ? (["manual", "automatico"] as Cambio[]).map((cb) => idModalidade(c, cb)) : [idModalidade(c)])).map((m) => <option key={m} value={m}>{nomeModalidade(lerModalidade(m).categoria, lerModalidade(m).cambio)}</option>)}
          </select>
        </label>}
      </div>
      {editando && (
        <form className="mt-3 flex flex-wrap items-end gap-3 rounded-2xl border border-orange-300 bg-orange-50 p-3" onSubmit={(e) => { e.preventDefault(); gravar(); }}>
          <p className="w-full text-sm font-semibold">{nomeModalidade(lerModalidade(editando.modalidade).categoria, lerModalidade(editando.modalidade).cambio)}</p>
          <label className="block"><span className={rot}>Quantidade de aulas</span><input className={`${inputCls} !w-24`} inputMode="numeric" value={editando.quantidade || ""} onChange={(e) => setEditando({ ...editando, quantidade: Number(e.target.value.replace(/\D/g, "").slice(0, 3)) || 0 })} /></label>
          <label className="block"><span className={rot}>Preço do conjunto (R$)</span><Dinheiro autoFocus className={`${inputCls} !w-36`} inputMode="decimal" placeholder="0,00" value={editando.valor} onChange={(e) => setEditando({ ...editando, valor: limpa(e.target.value) })} /></label>
          <label className="flex items-center gap-2 pb-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={editando.promocao} onChange={(e) => setEditando({ ...editando, promocao: e.target.checked })} /> Promoção</label>
          {editando.promocao && <label className="block"><span className={rot}>Vale até</span><input type="date" className={`${inputCls} !w-44`} min={HOJE} value={editando.ate} onChange={(e) => setEditando({ ...editando, ate: e.target.value })} /></label>}
          <button type="submit" className={btnCls}>Salvar preço</button>
          {proprio(editando.modalidade, editando.quantidade, editando.promocao) && <button type="button" className={btn2Cls} onClick={() => gravar(true)}>Retirar preço</button>}
          <button type="button" className={btn2Cls} onClick={() => setEditando(null)}>Cancelar</button>
        </form>
      )}
      {promocoes.length > 0 && (
        <div className="mt-3"><p className="text-sm font-semibold">Promoções cadastradas</p>
          <ul className="divide-y divide-slate-100 text-sm">{promocoes.map((p) => <li key={p.id} className="flex flex-wrap justify-between gap-2 py-1.5"><span>{nomeModalidade(p.categoria, p.cambio)}, {p.quantidade} aula(s), {p.comercial === "todas" ? "todas as modalidades" : NOME_COMERCIAL[p.comercial]}{p.unidade ? `, ${p.unidade}` : ""}: <strong>{brl(p.precoCents)}</strong> até {p.ate ? data(p.ate) : "—"}{p.ate && p.ate < HOJE ? " (encerrada)" : ""}</span>{gestor && <button type="button" className="text-xs text-red-700 underline" onClick={() => dizer(run((s) => salvarPreco(s, { ...p, remover: true, usuarioId: u.id, hoje: HOJE })), "Promoção retirada.")}>Retirar</button>}</li>)}</ul>
        </div>
      )}
    </Card>
  );
}

interface FormModelo { id?: string; nome: string; comercial: ModalidadeComercial; blocos: { categoria: string; cambio?: Cambio; quantidade: number }[]; incluiExames: boolean; preco: string; favorito: boolean; ativo: boolean; de: string; ate: string; unidades: string[] }
const formDe = (m?: ModeloPacote): FormModelo => ({ id: m?.id, nome: m?.nome ?? "", comercial: m?.comercial ?? "pacote_inicial", blocos: m?.blocos.map((b) => ({ ...b })) ?? [{ categoria: "B", cambio: "manual", quantidade: 10 }], incluiExames: m?.incluiExames ?? true, preco: m?.precoFechadoCents ? toInput(m.precoFechadoCents) : "", favorito: m?.favorito ?? false, ativo: m?.ativo ?? true, de: m?.de ?? "", ate: m?.ate ?? "", unidades: m?.unidades ?? [] });

function Modelos({ gestor, dizer }: { gestor: boolean; dizer: Dizer }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [f, setF] = useState<FormModelo | null>(null);
  const gravar = (x: FormModelo, texto: string) => dizer(run((s) => salvarModelo(s, { id: x.id, nome: x.nome, comercial: x.comercial, blocos: x.blocos.map((b) => ({ categoria: b.categoria, ...(temCambio(b.categoria) ? { cambio: b.cambio } : {}), quantidade: b.quantidade })), incluiExames: x.incluiExames, ...(x.preco ? { precoFechadoCents: parseBrl(x.preco) } : {}), favorito: x.favorito, ativo: x.ativo, ...(x.de ? { de: x.de } : {}), ...(x.ate ? { ate: x.ate } : {}), ...(x.unidades.length ? { unidades: x.unidades } : {}), usuarioId: u.id, hoje: HOJE })), texto);
  const bloco = (i: number, p: Partial<FormModelo["blocos"][number]>) => f && setF({ ...f, blocos: f.blocos.map((b, k) => (k === i ? { ...b, ...p } : b)) });
  const lista = [...modelosDe(state)].sort((a, b) => Number(b.ativo) - Number(a.ativo) || Number(b.favorito) - Number(a.favorito) || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));

  return (
    <Card title="Atalhos de venda" action={gestor ? <button type="button" className={btn2Cls} onClick={() => setF(formDe())}>Novo modelo</button> : undefined}>
      <p className="text-xs text-slate-600">O modelo só preenche o montador: quem vende ainda pode ajustar. Os favoritos aparecem como botões.</p>
      {f && (
        <form className="mt-3 space-y-3 rounded-2xl border border-orange-300 bg-orange-50 p-3" onSubmit={(e) => { e.preventDefault(); if (gravar(f, "Modelo salvo.")) setF(null); }}>
          <div className="flex flex-wrap gap-3">
            <label className="block min-w-0 flex-1"><span className={rot}>Nome *</span><input className={inputCls} maxLength={60} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
            <label className="block"><span className={rot}>Modalidade</span><select className={`${inputCls} !w-52`} value={f.comercial} onChange={(e) => setF({ ...f, comercial: e.target.value as ModalidadeComercial })}>{COMERCIAIS.map((c) => <option key={c} value={c}>{NOME_COMERCIAL[c]}</option>)}</select></label>
          </div>
          {f.blocos.map((b, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <label className="block"><span className={rot}>Categoria</span><select className={`${inputCls} !w-40`} value={b.categoria} onChange={(e) => bloco(i, { categoria: e.target.value })}>{CATEGORIAS_AULA.filter((c) => !emStandby(state, c) || c === b.categoria).map((c) => <option key={c} value={c}>{nomeModalidade(c, "manual").replace(/ manual$/, "")}</option>)}</select></label>
              {temCambio(b.categoria) && <label className="block"><span className={rot}>Câmbio</span><select className={`${inputCls} !w-36`} value={b.cambio ?? ""} onChange={(e) => bloco(i, { cambio: (e.target.value || undefined) as Cambio | undefined })}><option value="">Selecione…</option><option value="manual">Manual</option><option value="automatico">Automático</option></select></label>}
              <label className="block"><span className={rot}>Aulas</span><input className={`${inputCls} !w-20`} inputMode="numeric" value={b.quantidade || ""} onChange={(e) => bloco(i, { quantidade: Number(e.target.value.replace(/\D/g, "").slice(0, 3)) || 0 })} /></label>
              {f.blocos.length > 1 && <button type="button" className="pb-3 text-xs text-red-700 underline" onClick={() => setF({ ...f, blocos: f.blocos.filter((_, k) => k !== i) })}>Remover</button>}
            </div>
          ))}
          <button type="button" className="text-xs font-semibold text-orange-800 underline" onClick={() => setF({ ...f, blocos: [...f.blocos, { categoria: "A", quantidade: 5 }] })}>Adicionar bloco</button>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block"><span className={rot}>Preço fechado (vazio = tabela)</span><Dinheiro className={`${inputCls} !w-40`} inputMode="decimal" placeholder="0,00" value={f.preco} onChange={(e) => setF({ ...f, preco: limpa(e.target.value) })} /></label>
            <label className="block"><span className={rot}>Vale de</span><input type="date" className={`${inputCls} !w-40`} value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} /></label>
            <label className="block"><span className={rot}>Até</span><input type="date" className={`${inputCls} !w-40`} value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} /></label>
          </div>
          <fieldset><legend className={rot}>Unidades (nenhuma marcada = todas)</legend><div className="flex flex-wrap gap-3">{unidadesLista(state).map((x) => <label key={x.id} className="flex items-center gap-1.5 text-sm"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={f.unidades.includes(x.id)} onChange={(e) => setF({ ...f, unidades: e.target.checked ? [...f.unidades, x.id] : f.unidades.filter((y) => y !== x.id) })} />{x.label}</label>)}</div></fieldset>
          <div className="flex flex-wrap gap-4 text-sm"><label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={f.incluiExames} onChange={(e) => setF({ ...f, incluiExames: e.target.checked })} />Inclui marcação de exames</label><label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={f.favorito} onChange={(e) => setF({ ...f, favorito: e.target.checked })} />Favorito (vira botão)</label></div>
          <div className="flex gap-2"><button type="submit" className={btnCls}>Salvar modelo</button><button type="button" className={btn2Cls} onClick={() => setF(null)}>Cancelar</button></div>
        </form>
      )}
      <ul className="mt-3 divide-y divide-slate-100">
        {lista.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold">{m.nome} {m.favorito && <Badge tom="info">favorito</Badge>} {!m.ativo && <Badge tom="baixa">inativo</Badge>}</p>
              <p className="text-xs text-slate-600">{NOME_COMERCIAL[m.comercial]}: {m.blocos.map((b) => `${b.quantidade}x ${nomeModalidade(b.categoria, b.cambio)}`).join(" + ")}{m.precoFechadoCents ? `, fechado em ${brl(m.precoFechadoCents)}` : ""}{m.ate ? `, até ${data(m.ate)}` : ""}{m.unidades?.length ? `, só em ${m.unidades.join(", ")}` : ""}</p>
            </div>
            {gestor && (
              <span className="flex flex-wrap gap-2 text-xs">
                <button type="button" className={`${btn2Cls} !px-2.5 !py-1 !text-xs`} onClick={() => setF(formDe(m))}>Editar</button>
                <button type="button" className={`${btn2Cls} !px-2.5 !py-1 !text-xs`} onClick={() => setF({ ...formDe(m), id: undefined, nome: `${m.nome} (cópia)` })}>Duplicar</button>
                <button type="button" className={`${btn2Cls} !px-2.5 !py-1 !text-xs`} onClick={() => gravar({ ...formDe(m), favorito: !m.favorito }, m.favorito ? "Saiu dos favoritos." : "Virou favorito.")}>{m.favorito ? "Tirar dos favoritos" : "Favoritar"}</button>
                <button type="button" className={`${btn2Cls} !px-2.5 !py-1 !text-xs`} onClick={() => gravar({ ...formDe(m), ativo: !m.ativo }, m.ativo ? "Modelo inativado." : "Modelo reativado.")}>{m.ativo ? "Inativar" : "Reativar"}</button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
