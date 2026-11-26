"use client";
// Formulários curtos usados dentro da ficha da oportunidade: contato, retorno, encerramento, envio e conversão em venda.
import { useState } from "react";
import { Chips } from "@/components/ui";
import { DefinirPagamento } from "@/components/ficha/FichaFinanceira";
import { btn2Cls, btnCls, inputCls, useIniciarMatricula, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { converterOrcamento, mensagemWhatsApp } from "@/domain/engine";
import {
  CANAIS, RESULTADOS, agendarRetorno, apresentarProposta, aprovarProposta, encerrarOportunidade, historicoDaPessoa, registrarContato, regrasComerciais,
  somarDiasUteis, sugerirRetorno, valoresDaVersao, versaoVigente, type ResultadoContato,
} from "@/domain/propostas";
import { HOJE, agoraTexto } from "@/domain/relogio";
import type { Lead, Orcamento, Resultado } from "@/domain/types";
import { rascunhoDeOrcamento } from "@/domain/wizard";
import { attrsCpf, maskCpf } from "@/lib/mask";
import { addDays, brl } from "@/lib/money";
import { esc, janelaImpressao, NOTA_MODELO } from "@/lib/impressao";
import { dm, linkCls, rotulo } from "./comum";

export type Feito = (r: Resultado, texto: string) => boolean;
const caixa = "space-y-3 rounded-xl border border-orange-300 bg-slate-50 p-4";
const wa = (tel: string, texto: string) => `https://wa.me/55${tel.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
export const MSG_RETORNO = "Olá, tudo bem? Estou entrando em contato para saber se conseguiu avaliar o orçamento que enviamos para sua habilitação. Ficamos à disposição para esclarecer suas dúvidas.";

export function ContatoForm({ lead, feito, onPerda, onAprovar }: { lead: Lead; feito: Feito; onPerda: () => void; onAprovar: () => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const sugestao = sugerirRetorno(state, lead, HOJE);
  const [f, setF] = useState({ data: HOJE, hora: agoraTexto().slice(11, 16), quem: u.id, canal: "WhatsApp", resultado: "" as ResultadoContato | "", obs: "", acao: "", proximo: sugestao ?? "", naoContatar: false });
  const [mensagem, setMensagem] = useState(MSG_RETORNO);
  const salvar = () => {
    if (!f.resultado) return;
    const resultado = f.resultado;
    const ok = feito(run((s) => registrarContato(s, { leadId: lead.id, usuarioId: u.id, hoje: HOJE, data: f.data, hora: f.hora, contatadoPorId: f.quem, canal: f.canal, resultado, obs: f.obs, proximaAcao: f.acao, proximoContato: f.proximo || undefined, semProximo: !f.proximo, naoContatar: f.naoContatar })), "Contato registrado.");
    if (ok && resultado === "recusou") onPerda();
    if (ok && resultado === "aprovou") onAprovar();
  };
  return (
    <div className={caixa} role="group" aria-label="Registrar contato">
      <h3 className="font-semibold text-slate-900">Registrar contato</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block"><span className={rotulo}>Canal</span><select className={inputCls} value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value })}>{CANAIS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="block"><span className={rotulo}>Resultado *</span><select className={inputCls} value={f.resultado} onChange={(e) => setF({ ...f, resultado: e.target.value as ResultadoContato })}><option value="">Selecione…</option>{RESULTADOS.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}</select></label>
        <label className="block"><span className={rotulo}>Quem fez o contato</span><select className={inputCls} value={f.quem} onChange={(e) => setF({ ...f, quem: e.target.value })}>{state.funcionarios.filter((x) => x.ativo && x.cargo !== "instrutor").map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      </div>
      <label className="block"><span className={rotulo}>Observação</span><textarea className={`${inputCls} h-16 resize-none`} maxLength={300} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></label>
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="block"><span className={rotulo}>Data do contato</span><input type="date" className={inputCls} min={u.pode("retroativo") ? undefined : HOJE} max={HOJE} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></label>
        <label className="block"><span className={rotulo}>Horário</span><input type="time" className={inputCls} value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></label>
        <label className="block"><span className={rotulo}>Próximo contato</span><input type="date" className={inputCls} min={HOJE} value={f.proximo} disabled={f.naoContatar} onChange={(e) => setF({ ...f, proximo: e.target.value })} /></label>
        <label className="block"><span className={rotulo}>Próximo passo</span><input className={inputCls} maxLength={80} placeholder="Retornar contato" value={f.acao} onChange={(e) => setF({ ...f, acao: e.target.value })} /></label>
      </div>
      {!sugestao && !f.naoContatar && <p className="text-xs text-slate-600">Os prazos de retorno configurados já foram usados. Marque uma nova data só se fizer sentido, ou encerre como “sem resposta”.</p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.naoContatar} onChange={(e) => setF({ ...f, naoContatar: e.target.checked, proximo: "" })} /> O cliente pediu para não receber retornos</label>
      {f.canal === "WhatsApp" && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-orange-700">Abrir conversa no WhatsApp com mensagem pronta</summary>
          <textarea aria-label="Mensagem do WhatsApp" className={`${inputCls} mt-2 h-24`} value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
          <a className={`${btn2Cls} mt-2`} href={wa(lead.whatsapp, mensagem)} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
          <p className="mt-1 text-xs text-slate-500">Abrir o WhatsApp não registra envio nem resposta: salve o contato acima com o que aconteceu.</p>
        </details>
      )}
      <button type="button" className={btnCls} disabled={!f.resultado} onClick={salvar}>Salvar contato</button>
    </div>
  );
}

export function RetornoForm({ lead, feito }: { lead: Lead; feito: Feito }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [data, setData] = useState(somarDiasUteis(state, HOJE, 1));
  const [acao, setAcao] = useState("");
  return (
    <div className={caixa} role="group" aria-label="Agendar retorno">
      <h3 className="font-semibold text-slate-900">Agendar retorno</h3>
      <Chips small label="Atalho" value={null} onChange={(n) => setData(n === "0" ? HOJE : somarDiasUteis(state, HOJE, Number(n)))} options={[{ id: "0", label: "Hoje" }, ...regrasComerciais(state).retornoDias.map((n) => ({ id: String(n), label: n === 1 ? "Em 1 dia útil" : `Em ${n} dias úteis` })).filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i)]} />
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <label className="block"><span className={rotulo}>Data do retorno</span><input type="date" className={inputCls} min={HOJE} value={data} onChange={(e) => setData(e.target.value)} /></label>
        <label className="block"><span className={rotulo}>O que fazer</span><input className={inputCls} maxLength={80} placeholder="Retornar contato" value={acao} onChange={(e) => setAcao(e.target.value)} /></label>
      </div>
      <button type="button" className={btnCls} onClick={() => feito(run((s) => agendarRetorno(s, { leadId: lead.id, usuarioId: u.id, hoje: HOJE, data, acao })), "Retorno agendado. Ele aparece nas pendências na data.")}>Agendar</button>
    </div>
  );
}

export function EncerrarForm({ lead, feito }: { lead: Lead; feito: Feito }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [tipo, setTipo] = useState<"perdida" | "sem_resposta" | "arquivada">("perdida");
  const [motivo, setMotivo] = useState("");
  const [obs, setObs] = useState("");
  return (
    <div className={caixa} role="group" aria-label="Encerrar sem venda">
      <h3 className="font-semibold text-slate-900">Encerrar sem venda</h3>
      <Chips small label="Como terminou" value={tipo} onChange={setTipo} options={[{ id: "perdida", label: "O cliente disse que não vai fechar" }, { id: "sem_resposta", label: "Não respondeu às tentativas" }, { id: "arquivada", label: "Arquivar" }]} />
      {tipo === "perdida" && <label className="block"><span className={rotulo}>Motivo da perda *</span><select className={inputCls} value={motivo} onChange={(e) => setMotivo(e.target.value)}><option value="">Selecione…</option>{regrasComerciais(state).motivosPerda.map((m) => <option key={m}>{m}</option>)}</select></label>}
      <label className="block"><span className={rotulo}>Observação (opcional)</span><input className={inputCls} maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} /></label>
      <button type="button" className={btnCls} disabled={tipo === "perdida" && !motivo} onClick={() => feito(run((s) => encerrarOportunidade(s, { leadId: lead.id, usuarioId: u.id, hoje: HOJE, tipo, motivo, obs })), "Oportunidade encerrada. O histórico foi mantido e ela pode ser reaberta.")}>Encerrar</button>
    </div>
  );
}

const textoProposta = (itens: { nome: string; qtd: number; unit: number }[]) => itens.map((i) => `<tr><td>${esc(i.nome)}</td><td>${i.qtd}</td><td>${esc(brl(i.unit))}</td><td>${esc(brl(i.unit * i.qtd))}</td></tr>`).join("");

/** Ver, imprimir e enviar a proposta. O envio pelo WhatsApp é manual: só vira "apresentada" quando a pessoa confirma. */
export function EnviarForm({ lead, orc, feito }: { lead: Lead; orc: Orcamento; feito: Feito }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const v = versaoVigente(orc);
  const c = valoresDaVersao(state, orc);
  const [mensagem, setMensagem] = useState(() => mensagemWhatsApp(state, orc));
  const imprimir = () => janelaImpressao(`Orçamento ${orc.id}`, `<h1>Orçamento ${esc(orc.id)} (versão ${v.n})</h1><p><strong>${esc(lead.nome)}</strong><br>Válido até ${esc(dm(v.validade))}</p><table><thead><tr><th>Serviço</th><th>Qtd.</th><th>Unitário</th><th>Total</th></tr></thead><tbody>${textoProposta(v.itens.map((i) => { const x = state.catalogo.find((y) => y.id === i.itemId); return { nome: x?.nome ?? i.itemId, qtd: i.qtd, unit: v.precos?.[i.itemId] ?? x?.precoCents ?? 0 }; }))}</tbody></table><p>${c.desconto ? `Desconto: ${esc(brl(c.desconto))}<br>` : ""}${c.taxas ? `Taxas estaduais (repassadas ao órgão): ${esc(brl(c.taxas))}<br>` : ""}<strong>Total: ${esc(brl(c.total))}</strong>${c.entrada ? `<br>Entrada: ${esc(brl(c.entrada))}` : ""}${c.valoresParcelas.length ? `<br>Restante em ${c.valoresParcelas.length}x` : ""}</p>${NOTA_MODELO}`);
  return (
    <div className={caixa} role="group" aria-label="Ver e enviar proposta">
      <h3 className="text-base font-bold text-slate-900">{orc.status === "rascunho" ? "Envie o orçamento ao cliente" : "Compartilhar o orçamento"}</h3>
      <p className="text-sm text-slate-700">{orc.id}: <strong>{brl(c.total)}</strong>, válido até {dm(v.validade)}.</p>
      <ol className="space-y-3">
        <li className="flex flex-wrap items-center gap-2">
          {orc.status === "rascunho" && <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-orange-600 text-xs font-bold text-white">1</span>}
          <a className={btnCls} href={wa(lead.whatsapp, mensagem)} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
          <button type="button" className={linkCls + " text-sm"} onClick={imprimir}>ou imprimir / salvar PDF</button>
        </li>
        {orc.status === "rascunho" && (
          <li className="flex flex-wrap items-center gap-2">
            <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-orange-600 text-xs font-bold text-white">2</span>
            <button type="button" className={btn2Cls} onClick={() => feito(run((s) => apresentarProposta(s, orc.id, { usuarioId: u.id, hoje: HOJE, confirmado: true })), "Proposta apresentada. O primeiro retorno já está agendado.")}>Já enviei ao cliente</button>
            <span className="text-xs text-slate-500">Marque depois de enviar: o sistema não confirma a entrega.</span>
          </li>
        )}
      </ol>
      <details>
        <summary className="cursor-pointer text-xs font-semibold text-orange-700">Ver ou editar a mensagem</summary>
        <textarea aria-label="Mensagem do WhatsApp" className={`${inputCls} mt-2 h-40`} value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
      </details>
    </div>
  );
}

/**
 * Conversão em venda pelos fluxos que já existem: pacote segue para a Matrícula completa (já preenchida);
 * serviço avulso é registrado como na Venda rápida e o pagamento é definido em seguida.
 */
export function ConverterForm({ lead, propostas, inicial, feito, onRevalidar }: { lead: Lead; propostas: Orcamento[]; inicial?: string; feito: Feito; onRevalidar: (orcId: string) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const iniciarMatricula = useIniciarMatricula();
  const vivas = propostas.filter((o) => o.status !== "recusado" && o.status !== "cancelado");
  const aprovada = vivas.find((o) => o.status === "aprovado");
  const [orcId, setOrcId] = useState(aprovada?.id ?? inicial ?? vivas[0]?.id ?? "");
  const [aceitou, setAceitou] = useState(false);
  const [pessoa, setPessoa] = useState({ nome: lead.nome, cpf: lead.cpf ? maskCpf(lead.cpf) : "" });
  const [vendaId, setVendaId] = useState("");
  const venda = state.vendas.find((v) => v.id === vendaId);
  const orc = vivas.find((o) => o.id === orcId);

  if (venda) {
    return (
      <div className={caixa}>
        <p role="status" className="font-semibold text-emerald-700">Venda {venda.id} registrada e ligada à proposta.</p>
        {venda.pagamentoPendente ? <><p className="text-sm">Agora defina como será paga (o mesmo passo da venda rápida):</p><DefinirPagamento venda={venda} /></> : <p className="text-sm">Pagamento definido. O recebimento é confirmado no caixa.</p>}
      </div>
    );
  }
  if (!orc) return <div className={caixa}><p className="text-sm">Não há proposta disponível para converter. Faça um orçamento primeiro.</p></div>;

  const v = versaoVigente(orc);
  const c = valoresDaVersao(state, orc);
  const vencida = v.validade < HOJE;
  const temPacote = v.itens.some((l) => state.catalogo.find((x) => x.id === l.itemId)?.grupo === "pacote");
  const aluno = historicoDaPessoa(state, { cpf: pessoa.cpf, whatsapp: lead.whatsapp }).aluno;
  const aceitar = () => feito(run((s) => {
    let st = s;
    if (orc.status === "rascunho") { const a = apresentarProposta(st, orc.id, { usuarioId: u.id, hoje: HOJE, confirmado: true }); if (!a.ok) return a; st = a.state; }
    return aprovarProposta(st, orc.id, { usuarioId: u.id, hoje: HOJE });
  }), "Aceite registrado. Ainda não é venda.");

  return (
    <div className={caixa} role="group" aria-label="Converter em venda">
      <h3 className="font-semibold text-slate-900">Converter em venda</h3>
      {vivas.length > 1 && <label className="block"><span className={rotulo}>Qual proposta o cliente aceitou?</span><select className={inputCls} value={orc.id} disabled={!!aprovada} onChange={(e) => { setOrcId(e.target.value); setAceitou(false); }}>{vivas.map((o) => <option key={o.id} value={o.id}>{o.id}: {brl(valoresDaVersao(state, o).total)}</option>)}</select></label>}
      <p className="text-sm">{orc.id}, versão {v.n}: <strong>{brl(c.total)}</strong>{c.desconto ? ` (desconto de ${brl(c.desconto)})` : ""}, válida até {dm(v.validade)}.</p>
      {orc.status === "indefinido" ? <p className="text-sm text-amber-800">Este orçamento antigo está sem situação. Classifique-o antes de converter.</p>
        : vencida ? (<>
          <p className="text-sm text-red-700">A proposta venceu. Revise para conferir os preços e dar nova validade antes de fechar: o valor negociado não muda sozinho.</p>
          <button type="button" className={btnCls} onClick={() => onRevalidar(orc.id)}>Revisar e revalidar</button>
        </>) : orc.status !== "aprovado" ? (<>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={aceitou} onChange={(e) => setAceitou(e.target.checked)} /> O cliente viu esta proposta e aceitou.</label>
          <button type="button" className={btnCls} disabled={!aceitou} onClick={aceitar}>Registrar aceite</button>
        </>) : (<>
          {aluno && <p className="text-sm text-sky-900">Já existe cadastro de aluno ({aluno.nome}, {aluno.codigo}): ele será reaproveitado.</p>}
          {temPacote ? (<>
            <p className="text-sm">Tem pacote: segue para a <strong>Matrícula completa</strong> com pessoa, serviços, preços, desconto e responsável preenchidos. Você completa só o que falta e define o pagamento.</p>
            <button type="button" className={btnCls} onClick={() => iniciarMatricula(rascunhoDeOrcamento(state, orc.id))}>Abrir a matrícula preenchida</button>
          </>) : (<>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className={rotulo}>Nome</span><input className={inputCls} value={aluno?.nome ?? pessoa.nome} disabled={!!aluno} onChange={(e) => setPessoa({ ...pessoa, nome: e.target.value })} /></label>
              <label className="block"><span className={rotulo}>CPF * (obrigatório para a venda)</span><input className={inputCls} {...attrsCpf} value={pessoa.cpf} onChange={(e) => setPessoa({ ...pessoa, cpf: maskCpf(e.target.value) })} /></label>
            </div>
            <button type="button" className={btnCls} onClick={() => {
              let nova = "";
              const ok = feito(run((s) => { const r = converterOrcamento(s, orc.id, { aluno: { nome: aluno?.nome ?? pessoa.nome, cpf: pessoa.cpf, telefone: lead.whatsapp, unidade: lead.unidade }, operadorId: u.id, caixaId: u.id, categoria: lead.categoria, tipoProcesso: "Primeira habilitação", hoje: HOJE, unidade: lead.unidade, aguardarPagamento: true }); if (r.ok) nova = r.id ?? ""; return r; }), "Venda registrada sem redigitar a proposta.");
              if (ok) setVendaId(nova);
            }}>Confirmar a venda</button>
          </>)}
        </>)}
      <p className="text-xs text-slate-500">Aceite não é venda nem recebimento. Hoje é {dm(HOJE)}; propostas valem por {regrasComerciais(state).validadeDias} dias por padrão (até {dm(addDays(HOJE, regrasComerciais(state).validadeDias))}).</p>
    </div>
  );
}
