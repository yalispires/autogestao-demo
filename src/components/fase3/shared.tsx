"use client";
import { Dinheiro } from "@/components/Dinheiro";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Chips } from "@/components/ui";
import { abertoRecebivel, cartaoDoRecebimento, pendenteDe, registrarRecebimento } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import type { FormaPagamento, Recebivel, State } from "@/domain/types";
import { FORMAS } from "@/domain/wizard";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { meioDoCartao, meiosDe } from "@/domain/meiosPagamento";
import { Aviso, btn2Cls, btnCls, inputCls, usuarioDoPerfil, useStore } from "@/components/fase2/store";

/** Usuário do perfil demonstrativo atual (no sistema real virá do login). Mesma regra usada na auditoria. */
import { unidadesLista } from "@/domain/cadastro";
import { temPermissao, unidadesPermitidas, type PermissaoId } from "@/domain/permissoes";

export function useUsuarioAtual() {
  const perfil = usePathname().split("/")[1];
  const { state, atores } = useStore();
  const alunoId = usuarioDoPerfil("aluno", state, atores);
  const id = perfil === "aluno" ? usuarioDoPerfil("atendente", state, atores) : usuarioDoPerfil(perfil, state, atores);
  return { id, perfil, gerencia: perfil === "gestor" || perfil === "gerente", alunoId, pode: (p: PermissaoId) => temPermissao(state, id, p) };
}

/** Unidades que a pessoa pode consultar nas telas de indicadores, relatórios e financeiro (e a escolhida de fato). */
export function useEscopoUnidade(selecionada: string) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const permit = unidadesPermitidas(state, u.id);
  const todas = unidadesLista(state);
  const opcoes = permit ? todas.filter((x) => permit.includes(x.id)) : [{ id: "", label: "Empresa toda" }, ...todas];
  const efetiva = permit && !permit.includes(selecionada) ? (permit[0] ?? "") : selecionada;
  return { opcoes, efetiva, restrito: !!permit };
}

export const nomeAluno = (s: State, id: string) => s.alunos.find((a) => a.id === id)?.nome ?? "—";
export const nomeConta = (s: State, id?: string) => s.fin.contas.find((c) => c.id === id)?.nome ?? "—";
export const data = (iso: string) => iso.split("-").reverse().join("/");
export const MEIOS = FORMAS.map((f) => ({ id: f.id, label: f.nome }));
/** Formas com que se PAGA (quitação e entrada). Promissória e boleto não entram: são a própria dívida. */
export const MEIOS_DE_RECEBER = MEIOS.filter((m) => m.id === "dinheiro" || m.id === "pix" || m.id === "cartao");

/** Contas em que a pessoa pode receber e a sugerida para cada forma (dinheiro no caixa; Pix e cartão nas suas contas). */
export function contasDeRecebimento(s: State, usuarioId: string) {
  const meuCaixa = s.fin.contas.find((c) => c.tipo === "caixa" && c.ativa !== false && c.donoId === usuarioId) ?? s.fin.contas.find((c) => c.tipo === "caixa" && c.ativa !== false);
  // Pix cai na conta de Pix, cartão na de liquidação do cartão (se cadastradas); senão, no banco.
  const ativas = s.fin.contas.filter((c) => c.ativa !== false && (c.tipo === "banco" || c.tipo === "pix" || c.tipo === "cartao"));
  const contaPara = (m: FormaPagamento) => m === "dinheiro" ? meuCaixa?.id ?? "" : (ativas.find((c) => c.tipo === (m === "pix" ? "pix" : m === "cartao" ? "cartao" : "banco")) ?? ativas.find((c) => c.tipo === "banco") ?? ativas[0])?.id ?? "";
  return { contas: [...(meuCaixa ? [meuCaixa] : []), ...ativas], contaPara };
}

/** O que acontece depois de registrar, conforme os Meios de pagamento. */
export function AvisoBaixa({ meio, cartao }: { meio: FormaPagamento; cartao: { modo: "debito" | "credito"; parcelas: number } }) {
  const { state } = useStore();
  if (meio === "dinheiro") return null;
  const r = meiosDe(state).baixa[meio === "cartao" ? meioDoCartao(cartao) : "pix"];
  if (r.modo === "automatica" && r.dias === 0) return <p className="text-xs text-emerald-800">Baixa <strong>automática na hora</strong>: o valor já entra como recebido. Confira o comprovante antes de registrar.</p>;
  if (r.modo === "automatica") return <p className="text-xs text-amber-800">Fica <strong>aguardando baixa</strong> e o sistema baixa sozinho em {data(addDays(HOJE, r.dias))}.</p>;
  return <p className="text-xs text-amber-800">Fica <strong>aguardando baixa</strong>: só entra no caixa depois que alguém autorizado conferir.</p>;
}

/** Painel de recebimento (parcela, entrada...). A baixa segue a regra do meio de pagamento. */
export function ReceberPanel({ r, onDone }: { r: Recebivel; onDone: () => void }) {
  const { state, run, avisar } = useStore();
  const u = useUsuarioAtual();
  const livre = abertoRecebivel(r) - pendenteDe(state, r.id);
  const { contas, contaPara } = contasDeRecebimento(state, u.id);
  const [meio, setMeio] = useState<FormaPagamento | null>(null); // quem recebe escolhe: nada vem marcado
  const [valor, setValor] = useState(toInput(livre));
  const [conta, setConta] = useState("");
  const [msg, setMsg] = useState("");
  const [modoCartao, setModoCartao] = useState<"debito" | "vista" | "parcelado">("vista");
  const [parcelas, setParcelas] = useState("2");
  const trocarMeio = (m: FormaPagamento) => { setMeio(m); setConta(contaPara(m)); };
  const cartaoSel = { modo: modoCartao === "debito" ? "debito" as const : "credito" as const, parcelas: modoCartao === "parcelado" ? Number(parcelas) : 1 };
  const previa = cartaoDoRecebimento(state, parseBrl(valor), cartaoSel);
  const pct = (bp: number) => `${(bp / 100).toString().replace(".", ",")}%`;
  const confirmar = () => {
    if (!meio) return;
    const res = run((s) => registrarRecebimento(s, { recebivelId: r.id, valorCents: parseBrl(valor), meio, contaId: conta, hoje: HOJE, usuarioId: u.id, ...(meio === "cartao" ? { cartao: cartaoSel } : {}) }));
    if (!res.ok) { setMsg(res.erro); return; }
    const aguarda = res.state.fin.movimentos.some((m) => m.recebivelId === r.id && !m.confirmado && !m.rejeitado);
    avisar(aguarda ? "Recebimento registrado: aguardando baixa." : "Recebimento registrado e baixado.");
    onDone();
  };
  return (
    <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs text-slate-500">Quanto recebeu?</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Chips small label="Valor" value={parseBrl(valor) === livre ? "total" : parseBrl(valor) === Math.floor(livre / 2) ? "metade" : null}
          onChange={(v) => setValor(toInput(v === "total" ? livre : Math.floor(livre / 2)))} options={[{ id: "total", label: `Total ${brl(livre)}` }, { id: "metade", label: "Metade" }]} />
        <Dinheiro className={`${inputCls} !w-28`} aria-label="Valor recebido" placeholder="R$" value={valor} onChange={(e) => setValor(e.target.value)} />
      </div>
      <p className="text-xs text-slate-500">Como pagou?</p>
      <Chips small label="Forma" value={meio} onChange={trocarMeio} options={MEIOS_DE_RECEBER} />
      {meio === "cartao" && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Chips small label="Cartão" value={modoCartao} onChange={setModoCartao} options={[{ id: "debito", label: "Débito" }, { id: "vista", label: "Crédito à vista" }, { id: "parcelado", label: "Crédito parcelado" }]} />
            {modoCartao === "parcelado" && <select className={`${inputCls} !w-24 !py-1.5`} aria-label="Parcelas no cartão" value={parcelas} onChange={(e) => setParcelas(e.target.value)}>{Array.from({ length: 11 }, (_, i) => String(i + 2)).map((n) => <option key={n} value={n}>{n}x</option>)}</select>}
          </div>
          <p className="text-xs text-slate-600">{previa.taxaBp === 0 ? "Sem taxa configurada para esta opção (menu Meios de pagamento)." : previa.acrescimoCents > 0 ? <>Cobrar na maquininha <strong className="text-slate-900">{brl(parseBrl(valor) + previa.acrescimoCents)}</strong>: acréscimo de {brl(previa.acrescimoCents)} repassa a taxa de {pct(previa.taxaBp)} ao aluno. A parcela baixa {brl(parseBrl(valor))}.</> : <>Taxa de {pct(previa.taxaBp)} absorvida pela empresa (vira despesa “taxas de cartão” quando o recebimento for confirmado).</>}</p>
        </div>
      )}
      {meio && (<>
        <p className="text-xs text-slate-500">Entrou em qual conta?</p>
        <Chips small label="Conta" value={conta} onChange={setConta} options={contas.map((c) => ({ id: c.id, label: c.nome.replace("Banco — ", "") }))} />
        <AvisoBaixa meio={meio} cartao={cartaoSel} />
      </>)}
      <div className="flex flex-wrap items-center gap-2">
        <button className={btnCls} disabled={!meio || !conta} onClick={confirmar}>Registrar recebimento</button>
        <button className={btn2Cls} onClick={onDone}>Cancelar</button>
        {!meio && <span className="text-xs text-slate-600">Selecione como o aluno pagou.</span>}
        <Aviso msg={msg} />
      </div>
    </div>
  );
}
