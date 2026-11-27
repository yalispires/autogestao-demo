"use client";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Card, Chips, PageHeader } from "@/components/ui";
import { unidadesLista } from "@/domain/cadastro";
import { composicaoVazia, resolverComposicao } from "@/domain/composicao";
import { ALCADA_DESCONTO_PCT, calcularOrcamento } from "@/domain/engine";
import { COMERCIAIS } from "@/domain/linhas";
import { HOJE } from "@/domain/relogio";
import { venderComPagamento, type PagoAgora, type ParaDepois } from "@/domain/vendaCompleta";
import { attrsCpf, attrsTelefone, maskCpf, maskTelefone } from "@/lib/mask";
import { brl, parseBrl, primeiroNome, toInput } from "@/lib/money";
import { SeletorAluno } from "@/components/fase4/shared";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { Montador, ResumoDaCompra } from "@/components/vendas/Montador";
import { PagamentoDireto } from "@/components/vendas/PagamentoDireto";
import { useChaveDeEnvio, useVendaConcluida } from "@/components/vendas/concluir";
import { inputCls, useStore } from "./store";

const rot = "mb-1 block text-xs font-medium text-slate-600";

/** Venda rápida numa tela só: quem compra, o que compra e o pagamento. Ao confirmar, abre o financeiro do aluno. */
export function VendaRapidaView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const concluida = useVendaConcluida();
  const vendedores = state.funcionarios.filter((x) => x.ativo && x.cargo !== "instrutor");
  const [pessoaNova, setPessoaNova] = useState(false);
  const [alunoId, setAlunoId] = useState("");
  const [novo, setNovo] = useState({ nome: "", cpf: "", telefone: "", unidade: "" });
  const [comp, setComp] = useState(() => composicaoVazia("avulsa", false));
  const [por, setPor] = useState(""); // obrigatório e sem escolha prévia: quem vendeu é sempre informado
  const [descAberto, setDescAberto] = useState(false);
  const [desconto, setDesconto] = useState("");
  const [aprovador, setAprovador] = useState("");
  const chaveDeEnvio = useChaveDeEnvio();

  const existente = state.alunos.find((a) => a.id === alunoId);
  const pessoa = !pessoaNova
    ? (existente ? { nome: existente.nome, cpf: existente.cpf, telefone: existente.telefone, unidade: existente.unidade } : null)
    : novo.nome.trim().length >= 3 && novo.cpf.length >= 14 && novo.unidade ? { nome: novo.nome, cpf: novo.cpf, telefone: novo.telefone, unidade: novo.unidade } : null;
  const resolvida = resolverComposicao(state, comp, { unidade: pessoa?.unidade, hoje: HOJE, usuarioId: u.id });
  const cargo = state.funcionarios.find((x) => x.id === por)?.cargo ?? "atendente";
  const calc = calcularOrcamento(state, resolvida.itens, parseBrl(desconto), 0, 1, cargo);
  const meuCargo = state.funcionarios.find((x) => x.id === u.id)?.cargo ?? "atendente";
  const precisaAprovacao = calc.precisaAprovacao || calc.desconto > Math.floor((calc.comercial * ALCADA_DESCONTO_PCT[meuCargo]) / 100);

  const bloqueio = !pessoa ? "informe quem está comprando." : resolvida.pendencias[0] ?? (!por ? "selecione quem vendeu." : precisaAprovacao && !aprovador ? "escolha quem aprova o desconto." : undefined);
  const confirmar = (agora: PagoAgora[], depois: ParaDepois[]) => {
    if (!pessoa) return "Informe quem está comprando.";
    const r = run((s) => venderComPagamento(s, {
      tipo: "venda_rapida", aluno: pessoa, itens: resolvida.itens, descontoCents: calc.desconto, negociadorId: por, participantesIds: [], operadorId: u.id, caixaId: u.id,
      hoje: HOJE, unidade: pessoa.unidade, aprovadorId: aprovador || undefined, agora, depois, chave: chaveDeEnvio(),
    }));
    if (!r.ok) return r.erro;
    const venda = r.state.vendas.find((v) => v.id === r.id)!;
    concluida(venda.alunoId, venda.id);
    return null;
  };

  return (
    <div className="space-y-4">
      <PageHeader titulo="Venda rápida" subtitulo="Aulas extras, serviços e taxas. Para abrir processo de habilitação use “Matrícula completa”." />

      <Card title="Quem está comprando?">
        {!pessoaNova ? (
          <div className="space-y-2">
            <SeletorAluno alunoId={alunoId} onChange={setAlunoId} />
            {!alunoId && <button type="button" className="text-sm font-semibold text-orange-700 underline underline-offset-2" onClick={() => setPessoaNova(true)}>Pessoa sem cadastro</button>}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-4">
              <label className="block"><span className={rot}>Nome *</span><input autoFocus className={inputCls} maxLength={80} autoComplete="off" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></label>
              <label className="block"><span className={rot}>CPF *</span><input className={inputCls} {...attrsCpf} value={novo.cpf} onChange={(e) => setNovo({ ...novo, cpf: maskCpf(e.target.value) })} /></label>
              <label className="block"><span className={rot}>Telefone</span><input className={inputCls} {...attrsTelefone} value={novo.telefone} onChange={(e) => setNovo({ ...novo, telefone: maskTelefone(e.target.value) })} /></label>
              <label className="block"><span className={rot}>Unidade *</span><select className={inputCls} value={novo.unidade} onChange={(e) => setNovo({ ...novo, unidade: e.target.value })}><option value="">Selecione…</option>{unidadesLista(state).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            </div>
            <button type="button" className="text-sm font-semibold text-orange-700 underline underline-offset-2" onClick={() => setPessoaNova(false)}>Voltar a pesquisar aluno</button>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <Card title="O que está vendendo?">
          <Montador value={comp} onChange={setComp} resolvida={resolvida} unidade={pessoa?.unidade} modalidades={COMERCIAIS.filter((c) => c === "avulsa")} semAulas />
        </Card>
        <ResumoDaCompra resolvida={resolvida} comercialCents={calc.comercial} descontoCents={calc.desconto} taxasCents={calc.taxas} totalCents={calc.total}>
          <label className="block pt-1"><span className={rot}>Contratado por *</span><select className={inputCls} value={por} onChange={(e) => setPor(e.target.value)}><option value="">Selecione…</option>{vendedores.map((x) => <option key={x.id} value={x.id}>{primeiroNome(x.nome)}</option>)}</select></label>
          {!descAberto
            ? <button type="button" className="text-xs font-semibold text-orange-700 underline" onClick={() => setDescAberto(true)}>Dar desconto</button>
            : (<div className="space-y-2">
                <label className="block"><span className={rot}>Desconto (R$)</span><Dinheiro className={inputCls} inputMode="decimal" placeholder="0,00" value={desconto} onChange={(e) => { setDesconto(e.target.value.replace(/[^\d,]/g, "").slice(0, 10)); setAprovador(""); }} /></label>
                <span className="flex gap-3 text-xs">{[5, 10].map((p) => <button key={p} type="button" className="font-semibold text-orange-700 underline" onClick={() => setDesconto(toInput(Math.round((calc.comercial * p) / 100)))}>{p}% ({brl(Math.round((calc.comercial * p) / 100))})</button>)}<button type="button" className="text-slate-600 underline" onClick={() => { setDesconto(""); setDescAberto(false); setAprovador(""); }}>Sem desconto</button></span>
              </div>)}
          {precisaAprovacao && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
              <p className="mb-2 text-xs text-amber-950">Desconto acima da sua alçada: quem aprova?</p>
              <Chips label="Aprovador" value={aprovador || null} onChange={setAprovador} options={state.funcionarios.filter((x) => x.ativo && (x.cargo === "gerente" || x.cargo === "gestor")).map((x) => ({ id: x.id, label: primeiroNome(x.nome) }))} />
            </div>
          )}
        </ResumoDaCompra>
      </div>

      <PagamentoDireto total={calc.total} bloqueio={bloqueio} onConfirmar={confirmar} />
    </div>
  );
}
