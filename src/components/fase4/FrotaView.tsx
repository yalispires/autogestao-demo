"use client";

import { IconeVeiculo, NOME_DESENHO, SeloVeiculo, desenhoDe } from "@/components/IconeVeiculo";
import { Icone } from "@/components/Icone";
import { useEffect, useRef, useState } from "react";
import { Badge, Card, Chips, Mais, Secao, Simulado, PageHeader, Abas } from "@/components/ui";
import { ativarVeiculo, bloquearGrade, cadastrarVeiculo, conflitosViagem, editarGrade, editarVeiculo, horariosDaConfig, cancelarPrograma, cancelarViagem, concluirPrograma, concluirViagem, distanciaKm, fmtDuracao, localizacaoVeiculo, programarViagem, registrarKm, resumoDeslocamento, type DadosPrograma } from "@/domain/frota";
import { HOJE, agoraTexto } from "@/domain/relogio";
import { cidadesComUnidade, definirDistancia, todasCidades } from "@/domain/cadastro";
import type { Cidade, MeioRetorno, TipoVeiculo, Viagem } from "@/domain/types";
import { addMin, tsDe } from "@/lib/tempo";
import type { ReactNode } from "react";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { CombustivelGerencia, ManutencaoGerencia } from "./FrotaPortal";
import { ResolverViagem } from "./ResolverViagem";
import { AlterarViagem } from "./AlterarViagem";
import { TIPOS_DE_VEICULO, diaLabel, nomeCurto, nomeInstrutor, nomeVeiculo } from "./shared";

const MEIOS: { id: MeioRetorno; label: string }[] = [{ id: "rodoviario", label: "Ônibus / rodoviário" }, { id: "carona", label: "Carona" }, { id: "outro_veiculo", label: "Outro veículo da empresa" }, { id: "volta_no_veiculo", label: "Volta no mesmo veículo" }];
const MOTIVOS: { id: Viagem["motivo"]; label: string }[] = [{ id: "prova", label: "Prova (vai e volta)" }, { id: "aulas", label: "Aulas em outra cidade" }, { id: "treinamento", label: "Treinamento" }, { id: "operacional", label: "Operacional / levar o veículo" }];
const TOM = { planejada: "info", concluida: "ok", cancelada: "baixa" } as const;
const fmt = (s: string) => `${diaLabel(s.slice(0, 10))} ${s.slice(11, 16)}`;

export function FrotaView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [aba, setAba] = useState<"veiculos" | "viagens" | "nova" | "combustivel" | "manutencao">("veiculos");
  const [toast, setToast] = useState<{ t: string; ok: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avisar = (ok: boolean, texto: string) => { setToast({ t: texto, ok }); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 7000); };
  const out = (r: { ok: boolean; erro?: string }, t: string) => avisar(r.ok, r.ok ? t : (r as { erro: string }).erro);
  const instrutores = state.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor");

  // KM
  const [kmId, setKmId] = useState<string | null>(null);
  const [km, setKm] = useState("");
  // novo veículo
  const [novoV, setNovoV] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nv, setNv] = useState({ tipo: "carro" as TipoVeiculo, categoria: "B", marca: "", modelo: "", placa: "", cidadeBase: "" as Cidade, automatico: false });
  // programar viagem: ida, o que acontece no destino e a volta (o sistema calcula os horários e bloqueia o período)
  const [vg, setVg] = useState({ veiculoId: "", motivo: "prova" as Viagem["motivo"], data: HOJE, hora: "07:30", origem: "" as "" | Cidade, destino: "" as "" | Cidade, ativIni: "", ativFim: "", voltaData: "", voltaHora: "", semVolta: false, ida: "", volta: "", meio: "rodoviario" as MeioRetorno, obs: "" });
  const [kmModal, setKmModal] = useState<{ de: Cidade; para: Cidade; km: string } | null>(null);
  const veic = state.frota.veiculos.find((v) => v.id === vg.veiculoId);
  const loc = veic ? localizacaoVeiculo(state, veic.id, vg.data, vg.hora) : null;
  const origem: "" | Cidade = vg.origem || (loc && !loc.emTransito ? loc.cidade : "");
  const resumo = origem && vg.destino && origem !== vg.destino ? resumoDeslocamento(state, origem, vg.destino) : null;
  const chegada = resumo ? addMin(vg.data, vg.hora, resumo.minutos) : null;
  const ehProva = vg.motivo === "prova";
  const retorno = vg.semVolta || !chegada ? undefined : ehProva ? (vg.ativFim ? `${chegada.data} ${vg.ativFim}` : undefined) : vg.voltaData && vg.voltaHora ? `${vg.voltaData} ${vg.voltaHora}` : undefined;
  const chegadaVolta = retorno && resumo ? addMin(retorno.slice(0, 10), retorno.slice(11, 16), resumo.minutos) : null;
  const atividade = ehProva ? (vg.ativIni && vg.ativFim ? `Prova ${vg.ativIni}–${vg.ativFim}` : "Prova") : vg.motivo === "aulas" ? `Aulas em ${vg.destino}` : vg.obs.trim() || undefined;
  const dados: DadosPrograma | null = veic && origem && vg.destino && vg.ida
    ? { veiculoId: veic.id, origem, destino: vg.destino, saida: `${vg.data} ${vg.hora}`, retorno, motoristaIdaId: vg.ida, motoristaVoltaId: vg.volta || undefined, meioRetorno: retorno && retorno.slice(0, 10) !== vg.data ? vg.meio : undefined, motivo: vg.motivo, atividade, obs: vg.obs || undefined, usuarioId: u.id }
    : null;
  const pronto = !!(dados && resumo && (vg.semVolta || retorno));
  const conferencia = pronto && dados ? programarViagem(state, { ...dados, ignorarAulas: true }) : null; // só confere, não grava (as aulas em conflito têm janela própria)
  const conflitos = pronto && dados ? conflitosViagem(state, dados) : [];
  const [resolver, setResolver] = useState(false);
  const [alterando, setAlterando] = useState<string | null>(null);
  // A hora atual só existe no navegador (não na pré-renderização do servidor): começa vazia e atualiza a cada 30 s.
  const [agora, setAgora] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAgora(agoraTexto());
    const t = setInterval(() => setAgora(agoraTexto()), 30000);
    return () => clearInterval(t);
  }, []);
  const quando = (dt: string) => `${dt.slice(8, 10)}/${dt.slice(5, 7)} às ${dt.slice(11, 16)}`;
  const faltam = [!veic && "veículo", !vg.destino && "destino", vg.destino && !resumo && "distância (km)", !vg.ida && "motorista", !vg.semVolta && !retorno && (ehProva ? "horário da prova" : "quando volta")].filter(Boolean) as string[];
  const escolherDestino = (de: Cidade | "", para: Cidade | "") => { if (de && para && de !== para) setKmModal({ de, para, km: String(distanciaKm(state, de, para) ?? "") }); };
  const salvarKm = () => {
    if (!kmModal) return;
    const r = run((s) => definirDistancia(s, kmModal.de, kmModal.para, Number(kmModal.km)));
    if (r.ok) { setKmModal(null); avisar(true, `Distância salva: ${kmModal.de} ↔ ${kmModal.para}, ${kmModal.km} km.`); } else avisar(false, r.erro);
  };

  const criar = () => {
    if (!dados) return;
    const r = run((s) => programarViagem(s, dados));
    out(r, `Viagem programada. ${veic ? nomeCurto(veic) : "O veículo"} sai da agenda de ${origem} durante o período.`);
    if (r.ok) { setAba("viagens"); setVg({ ...vg, destino: "", origem: "", ativIni: "", ativFim: "", voltaData: "", voltaHora: "", obs: "" }); }
  };

  const viagens = [...state.frota.viagens].sort((a, b) => b.saida.localeCompare(a.saida));
  // viagens programadas aparecem juntas (ida + volta); as antigas, uma a uma
  const grupos = viagens.reduce<Viagem[][]>((acc, g) => { if (!g.programaId) acc.push([g]); else if (!acc.some((x) => x[0].programaId === g.programaId)) acc.push(viagens.filter((x) => x.programaId === g.programaId).sort((a, b) => a.saida.localeCompare(b.saida))); return acc; }, []);

  return (
    <div className="space-y-4">
      <PageHeader titulo="Frota e viagens" />
      <Abas label="Seção" value={aba} onChange={setAba} options={[{ id: "veiculos", label: <><Icone nome="car" className="h-4 w-4 shrink-0" /> Veículos</> }, { id: "viagens", label: <><Icone nome="truck" className="h-4 w-4" /> Viagens ({new Set(state.frota.viagens.filter((v) => v.status === "planejada").map((v) => v.programaId ?? v.id)).size})</> }, { id: "nova", label: <><Icone nome="send" className="h-4 w-4 shrink-0" /> Nova viagem</> }, { id: "combustivel", label: <><Icone nome="gauge" className="h-4 w-4 shrink-0" /> Combustível</> }, { id: "manutencao", label: <><Icone nome="settings" className="h-4 w-4 shrink-0" /> Manutenção{(state.frota.manutencoes ?? []).filter((m) => m.status !== "resolvida").length ? ` (${(state.frota.manutencoes ?? []).filter((m) => m.status !== "resolvida").length})` : ""}</> }]} />
      {toast && <Aviso msg={toast.t} ok={toast.ok} />}

      {aba === "veiculos" && (<>
        {u.gerencia && <div className="flex justify-end"><button className={btn2Cls} onClick={() => { setEditId(null); setNovoV(!novoV); }}>{novoV ? "Fechar" : "+ Novo veículo"}</button></div>}
        {novoV && (
          <Card title={editId ? "Editar veículo" : "Novo veículo"}>
            <div className="space-y-4">
              <Secao titulo="Tipo">
                <div role="group" aria-label="Tipo de veículo" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {TIPOS_DE_VEICULO.map((t) => (
                    <button key={t} type="button" aria-pressed={nv.tipo === t} onClick={() => setNv({ ...nv, tipo: t, categoria: t === "moto" ? "A" : t === "onibus" ? "D" : t === "carreta" ? "E" : t === "simulador" ? "SIMULADOR" : "B" })} className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 ${nv.tipo === t ? "border-orange-600 bg-orange-100 text-orange-800 [--roda:#fff]" : "border-slate-300 bg-white text-slate-700 hover:border-orange-400 hover:text-orange-800"}`}>
                      <IconeVeiculo tipo={t} className="h-10 w-[3.75rem]" />
                      {NOME_DESENHO[t]}
                    </button>
                  ))}
                </div>
              </Secao>
              <div className="grid gap-2 sm:grid-cols-3"><input className={inputCls} placeholder="Marca" maxLength={20} value={nv.marca} onChange={(e) => setNv({ ...nv, marca: e.target.value })} /><input className={inputCls} placeholder="Modelo" maxLength={30} value={nv.modelo} onChange={(e) => setNv({ ...nv, modelo: e.target.value })} /><input className={inputCls} placeholder="Placa (ABC-1D23)" maxLength={8} value={nv.placa} onChange={(e) => setNv({ ...nv, placa: e.target.value.toUpperCase() })} /></div>
              <Secao titulo="Cidade base"><Chips small label="Cidade base" value={nv.cidadeBase} onChange={(c) => setNv({ ...nv, cidadeBase: c })} options={cidadesComUnidade(state).map((c) => ({ id: c, label: c }))} /></Secao>
              <Secao titulo="Câmbio (vale para qualquer categoria: carro, moto…)"><Chips small label="Câmbio" value={nv.automatico ? "a" : "m"} onChange={(v) => setNv({ ...nv, automatico: v === "a" })} options={[{ id: "m", label: "Manual" }, { id: "a", label: "Automático" }]} /></Secao>
              <button className={btnCls} onClick={() => { const r = editId ? run((s) => editarVeiculo(s, editId, { ...nv, usuarioId: u.id })) : run((s) => cadastrarVeiculo(s, { ...nv, usuarioId: u.id })); out(r, editId ? "Veículo atualizado." : "Veículo cadastrado com a grade padrão (07:00 às 18:00, 50 min + 10)."); if (r.ok) { setNovoV(false); setEditId(null); setNv({ ...nv, marca: "", modelo: "", placa: "" }); } }}>{editId ? "Salvar alterações" : "Cadastrar"}</button>
            </div>
          </Card>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {state.frota.veiculos.map((v) => {
            const loc = localizacaoVeiculo(state, v.id, HOJE, "12:00");
            const g = state.frota.grades.find((x) => x.veiculoId === v.id);
            const prox = state.frota.viagens.filter((x) => x.veiculoId === v.id && x.status === "planejada").sort((a, b) => a.saida.localeCompare(b.saida))[0];
            return (
              <Card key={v.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3"><SeloVeiculo tipo={v.tipo} categoria={v.categoria} /><div className="min-w-0"><p className="font-semibold">{nomeVeiculo(v)}</p><p className="text-xs text-slate-500">{v.marca} · cat. {v.categoria}{v.categoria !== "SIMULADOR" ? ` · ${v.automatico ? "automático" : "manual"}` : ""} · padrão: {nomeInstrutor(state, state.frota.vinculos.find((x) => x.veiculoId === v.id)?.instrutorId ?? "")}</p></div></div>
                  <div className="flex gap-1">{!v.ativo && <Badge tom="alta">inativo</Badge>}<Badge tom={loc.emTransito ? "media" : "info"}>hoje em {loc.cidade}</Badge></div>
                </div>
                <p className="mt-2 text-sm">{v.kmAtual.toLocaleString("pt-BR")} km {g?.bloqueada && <Badge tom="alta">grade bloqueada</Badge>}</p>
                {prox && <p className="text-xs text-slate-600">Próxima viagem: {prox.origem} → {prox.destino}, {fmt(prox.saida)}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btn2Cls} onClick={() => { setKmId(kmId === v.id ? null : v.id); setKm(String(v.kmAtual)); }}><Icone nome="gauge" className="h-4 w-4 shrink-0" /> Informar KM</button>
                  {u.gerencia && <button className={btn2Cls} onClick={() => { setEditId(v.id); setNv({ tipo: v.tipo, categoria: v.categoria, marca: v.marca, modelo: v.modelo, placa: v.placa, cidadeBase: v.cidadeBase, automatico: v.automatico }); setNovoV(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Icone nome="pencil" className="h-4 w-4 shrink-0" /> Editar</button>}
                  {u.gerencia && <button className={btn2Cls} onClick={() => out(run((s) => ativarVeiculo(s, v.id, !v.ativo, u.id)), v.ativo ? "Veículo desativado." : "Veículo reativado.")}>{v.ativo ? "Desativar" : "Reativar"}</button>}
                  {u.gerencia && g && <button className={btn2Cls} onClick={() => out(run((s) => bloquearGrade(s, v.id, !g.bloqueada, u.id)), g.bloqueada ? "Grade liberada." : "Grade bloqueada: sem novos agendamentos.")}>{g.bloqueada ? <><Icone nome="unlock" className="h-4 w-4 shrink-0" /> Liberar grade</> : <><Icone nome="lock" className="h-4 w-4 shrink-0" /> Bloquear grade</>}</button>}
                </div>
                {kmId === v.id && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input className={`${inputCls} !w-36`} inputMode="numeric" aria-label="KM atual" value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, "").slice(0, 7))} />
                    <button className={btnCls} onClick={() => { const r = run((s) => registrarKm(s, { veiculoId: v.id, km: Number(km), data: HOJE, porId: u.id })); out(r, "KM registrado."); if (r.ok) setKmId(null); }}>Salvar KM</button>
                  </div>
                )}
                {g && <div className="mt-2"><Mais resumo={`Grade de horários · ${g.horaInicio} às ${g.horaFim} · ${g.intervaloMin === 0 ? "corrido" : `intervalo de ${g.intervaloMin} min`}`}>{u.gerencia ? <EditorGrade veiculoId={v.id} onSalvar={out} /> : <p className="text-xs">Horário {g.horaInicio} às {g.horaFim} · aula de {g.duracaoMin} min · {g.intervaloMin === 0 ? "horário corrido" : `intervalo de ${g.intervaloMin} min`}</p>}</Mais></div>}
              </Card>
            );
          })}
        </div>
      </>)}

      {aba === "viagens" && (
        <Card title="Viagens">
          {viagens.length === 0 && <p className="text-sm text-slate-500">Nenhuma viagem.</p>}
          <ul className="divide-y divide-slate-100">
            {grupos.filter((gr) => gr[0].programaId).map((gr) => {
              const ida = gr.find((x) => x.perna === "ida") ?? gr[0];
              const volta = gr.find((x) => x.perna === "volta");
              const st = gr.some((x) => x.status === "planejada") ? "planejada" : gr.every((x) => x.status === "cancelada") ? "cancelada" : "concluida";
              const v = state.frota.veiculos.find((x) => x.id === ida.veiculoId);
              return (
                <li key={ida.programaId} className="py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{v ? nomeCurto(v) : "—"} · {ida.origem} → {ida.destino} <span className="text-xs font-normal text-slate-500">{distanciaKm(state, ida.origem, ida.destino) ?? "?"} km</span></p>
                    <div className="flex gap-1.5"><Badge>{MOTIVOS.find((m) => m.id === ida.motivo)?.label ?? ida.motivo}</Badge><Badge tom={TOM[st]}>{st}</Badge></div>
                  </div>
                  <Linha itens={[
                    { h: fmt(ida.saida), t: `Sai de ${ida.origem} (${nomeInstrutor(state, ida.motoristaIdaId)})` },
                    { h: fmt(ida.chegada), t: `Chega em ${ida.destino}` },
                    ...(ida.atividade ? [{ h: "", t: ida.atividade }] : []),
                    ...(volta ? [{ h: fmt(volta.saida), t: `Sai de ${volta.origem} (${nomeInstrutor(state, volta.motoristaIdaId)})` }, { h: fmt(volta.chegada), t: `Chega em ${volta.destino}` }] : [{ h: "", t: "Sem volta programada: o veículo fica no destino." }]),
                  ]} />
                  <p className="mt-1 text-xs text-slate-500">Fora da agenda de {ida.origem}: {fmt(ida.saida)} até {volta ? fmt(volta.chegada) : "a próxima viagem"}.</p>
                  {st === "planejada" && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button className={btnCls} disabled={ida.saida > agora} title={ida.saida > agora ? `Libera em ${quando(ida.saida)}` : undefined} onClick={() => out(run((s) => concluirPrograma(s, ida.programaId!, { agora: agoraTexto(), usuarioId: u.id })), "Viagem concluída.")}>✓ Concluir</button>
                      <button className={btn2Cls} onClick={() => setAlterando(ida.programaId!)}><Icone nome="pencil" className="h-4 w-4 shrink-0" /> Alterar</button>
                      <button className={btn2Cls} onClick={() => out(run((s) => cancelarPrograma(s, ida.programaId!, u.id)), "Viagem cancelada.")}>Cancelar</button>
                      {ida.saida > agora && <span className="text-xs text-slate-500">Concluir libera em {quando(ida.saida)}.</span>}
                    </div>
                  )}
                </li>
              );
            })}
            {grupos.filter((gr) => !gr[0].programaId).map(([g]) => (
              <li key={g.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{nomeCurto(state.frota.veiculos.find((v) => v.id === g.veiculoId)!)} · {g.origem} → {g.destino} <span className="text-xs font-normal text-slate-500">{distanciaKm(state, g.origem, g.destino) ?? "?"} km</span></p>
                  <div className="flex gap-1.5"><Badge>{g.motivo}</Badge><Badge tom={TOM[g.status]}>{g.status}</Badge></div>
                </div>
                <p className="text-xs text-slate-600">Saída {fmt(g.saida)} · chegada {fmt(g.chegada)} ({Math.round((tsDe(g.chegada) - tsDe(g.saida)) / 60 * 10) / 10} h)</p>
                <p className="text-xs text-slate-600">Leva: {nomeInstrutor(state, g.motoristaIdaId)} · {g.motoristaVoltaId ? `busca: ${nomeInstrutor(state, g.motoristaVoltaId)} · ` : ""}retorno: {MEIOS.find((m) => m.id === g.meioRetorno)!.label}</p>
                {g.status === "planejada" && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button className={btnCls} disabled={g.saida > agora} title={g.saida > agora ? `Libera em ${quando(g.saida)}` : undefined} onClick={() => out(run((s) => concluirViagem(s, g.id, { agora: agoraTexto(), usuarioId: u.id })), "Viagem concluída.")}>✓ Concluir</button>
                    <button className={btn2Cls} onClick={() => out(run((s) => cancelarViagem(s, g.id, u.id)), "Viagem cancelada.")}>Cancelar</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">O instrutor que leva o veículo pode ser outro que dá a aula. Durante a viagem ele fica indisponível, e o veículo some da agenda até chegar.</p>
        </Card>
      )}

      {alterando && <AlterarViagem programaId={alterando} onFechar={() => setAlterando(null)} onSalvo={(t) => avisar(true, t)} />}
      {aba === "combustivel" && <CombustivelGerencia />}
      {aba === "manutencao" && <ManutencaoGerencia />}
      {aba === "nova" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Card title="Programar viagem">
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Veículo">
                  <select className={inputCls} value={vg.veiculoId} onChange={(e) => setVg({ ...vg, veiculoId: e.target.value, origem: "", destino: "" })}>
                    <option value="">Selecione…</option>
                    {state.frota.veiculos.filter((v) => v.ativo).map((v) => <option key={v.id} value={v.id}>{NOME_DESENHO[desenhoDe(v)]}: {nomeCurto(v)} · {v.categoria}</option>)}
                  </select>
                </Campo>
                <Campo rotulo="Motivo">
                  <select className={inputCls} value={vg.motivo} onChange={(e) => setVg({ ...vg, motivo: e.target.value as Viagem["motivo"] })}>
                    {MOTIVOS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </Campo>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Campo rotulo="Dia da saída"><input type="date" className={inputCls} value={vg.data} min={u.pode("retroativo") ? undefined : HOJE} onChange={(e) => setVg({ ...vg, data: e.target.value, origem: "" })} /></Campo>
                <Campo rotulo="Hora da saída"><input type="time" className={inputCls} value={vg.hora} onChange={(e) => setVg({ ...vg, hora: e.target.value, origem: "" })} /></Campo>
                <Campo rotulo="Sai de">
                  <select className={inputCls} value={origem} disabled={!veic || loc?.emTransito} onChange={(e) => { setVg({ ...vg, origem: e.target.value }); escolherDestino(e.target.value, vg.destino); }}>
                    <option value="">{veic ? "Selecione…" : "Escolha o veículo"}</option>
                    {todasCidades(state).map((c) => <option key={c} value={c}>{c}{loc?.cidade === c ? " (onde o veículo estará)" : ""}</option>)}
                  </select>
                </Campo>
                <Campo rotulo="Vai para">
                  <select className={inputCls} value={vg.destino} disabled={!origem} onChange={(e) => { setVg({ ...vg, destino: e.target.value }); escolherDestino(origem, e.target.value); }}>
                    <option value="">Selecione…</option>
                    {todasCidades(state).filter((c) => c !== origem).map((c) => { const km = origem ? distanciaKm(state, origem, c) : null; return <option key={c} value={c}>{c}{km !== null ? ` · ${km} km` : ""}</option>; })}
                  </select>
                </Campo>
              </div>
              {veic && loc?.emTransito && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Nesse horário o veículo já está em viagem. Escolha outro dia ou hora.</p>}
              {origem && vg.destino && (resumo
                ? <p className="text-sm text-slate-600"><strong>{resumo.km} km</strong> · tempo médio {fmtDuracao(resumo.minutos)} <button type="button" className="ml-1 text-xs font-medium text-orange-700 underline" onClick={() => escolherDestino(origem, vg.destino)}>alterar km</button></p>
                : <button type="button" className={btn2Cls} onClick={() => escolherDestino(origem, vg.destino)}>Informar a distância até {vg.destino}</button>)}

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <p className="text-xs font-semibold text-slate-500">{ehProva ? "Horário da prova" : "Até quando o veículo fica lá"}</p>
                {ehProva ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Campo rotulo="Prova começa"><input type="time" className={inputCls} value={vg.ativIni} onChange={(e) => setVg({ ...vg, ativIni: e.target.value })} /></Campo>
                    <Campo rotulo="Prova termina (volta logo depois)"><input type="time" className={inputCls} value={vg.ativFim} onChange={(e) => setVg({ ...vg, ativFim: e.target.value })} /></Campo>
                  </div>
                ) : (<>
                  <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={vg.semVolta} onChange={(e) => setVg({ ...vg, semVolta: e.target.checked })} /> O veículo fica lá (sem volta programada)</label>
                  {!vg.semVolta && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Campo rotulo="Volta: dia"><input type="date" className={inputCls} value={vg.voltaData} min={vg.data} onChange={(e) => setVg({ ...vg, voltaData: e.target.value })} /></Campo>
                      <Campo rotulo={vg.motivo === "aulas" ? "Volta: sai depois da última aula, às" : "Volta: sai às"}><input type="time" className={inputCls} value={vg.voltaHora} onChange={(e) => setVg({ ...vg, voltaHora: e.target.value })} /></Campo>
                    </div>
                  )}
                </>)}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Campo rotulo="Quem leva">
                  <select className={inputCls} value={vg.ida} onChange={(e) => setVg({ ...vg, ida: e.target.value })}>
                    <option value="">Selecione…</option>
                    {instrutores.map((i) => <option key={i.id} value={i.id}>{i.nome.split(" ").slice(0, 2).join(" ")}</option>)}
                  </select>
                </Campo>
                {!vg.semVolta && (
                  <Campo rotulo="Quem traz de volta">
                    <select className={inputCls} value={vg.volta} onChange={(e) => setVg({ ...vg, volta: e.target.value })}>
                      <option value="">O mesmo</option>
                      {instrutores.map((i) => <option key={i.id} value={i.id}>{i.nome.split(" ").slice(0, 2).join(" ")}</option>)}
                    </select>
                  </Campo>
                )}
                {(vg.semVolta || (retorno && retorno.slice(0, 10) !== vg.data)) && (
                  <Campo rotulo="Como o motorista volta">
                    <select className={inputCls} value={vg.meio} onChange={(e) => setVg({ ...vg, meio: e.target.value as MeioRetorno })}>
                      {MEIOS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </select>
                  </Campo>
                )}
              </div>
              <Campo rotulo="Observação (opcional)"><input className={inputCls} maxLength={120} value={vg.obs} onChange={(e) => setVg({ ...vg, obs: e.target.value })} placeholder={vg.motivo === "aulas" ? "Ex.: aulas da turma de Patos" : "Ex.: levar documentos dos alunos"} /></Campo>
            </div>
          </Card>

          <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
            <Card title="Como fica a viagem">
              {!resumo || !chegada ? <p className="text-sm text-slate-500">Escolha veículo, saída e destino para ver os horários.</p> : (
                <div className="space-y-3">
                  <Linha itens={[
                    { h: `${diaLabel(vg.data)} ${vg.hora}`, t: `Sai de ${origem}` },
                    { h: `${chegada.data !== vg.data ? diaLabel(chegada.data) + " " : ""}${chegada.hora}`, t: `Chega em ${vg.destino} · ${resumo.km} km` },
                    ...(ehProva && vg.ativIni ? [{ h: `${vg.ativIni}–${vg.ativFim || "?"}`, t: "Prova" }] : []),
                    ...(retorno && chegadaVolta ? [{ h: `${retorno.slice(0, 10) !== vg.data ? diaLabel(retorno.slice(0, 10)) + " " : ""}${retorno.slice(11, 16)}`, t: `Sai de ${vg.destino}` }, { h: `${chegadaVolta.data !== retorno.slice(0, 10) ? diaLabel(chegadaVolta.data) + " " : ""}${chegadaVolta.hora}`, t: `Chega em ${origem}` }] : []),
                  ]} />
                  {retorno && chegadaVolta && <p className="rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-900">Veículo fora da agenda de {origem} de <strong>{vg.hora}</strong> até <strong>{chegadaVolta.hora}</strong>{chegadaVolta.data !== vg.data ? ` de ${diaLabel(chegadaVolta.data)}` : ""}.</p>}
                  {vg.semVolta && <p className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">O veículo fica em {vg.destino}: as aulas dele passam a ser lá.</p>}
                </div>
              )}
            </Card>
            {conferencia ? (conferencia.ok
              ? (conflitos.length
                ? <div role="alert" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-3 text-sm text-amber-900"><p className="flex items-start gap-2"><Icone nome="ban" className="mt-0.5 h-4 w-4 shrink-0" /> <span>{conflitos.some((c) => c.motivo !== "veiculo") ? <><strong>{nomeInstrutor(state, (conflitos.find((c) => c.motivo !== "veiculo") ?? conflitos[0]).instrutorId)}</strong> tem aula nesse período e não consegue ir.</> : <>O carro tem {conflitos.length} aula(s) marcada(s) nesse período.</>} {conflitos.length} impedimento(s).</span></p><button type="button" className={btnCls} onClick={() => setResolver(true)}>Resolver agora</button></div>
                : <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">✓ Tudo certo para programar.</p>)
              : <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700"><Icone nome="ban" className="mt-0.5 h-4 w-4 shrink-0" /> {conferencia.erro}</p>)
              : <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">Falta: {faltam.join(", ") || "—"}.</p>}
            <button className={`${btnCls} w-full justify-center`} disabled={!conferencia?.ok} onClick={() => (conflitos.length ? setResolver(true) : criar())}>{conflitos.length ? "Ver impedimentos e resolver" : "Programar viagem"}</button>
            {resolver && dados && <ResolverViagem dados={dados} onFechar={() => setResolver(false)} onTrocarMotorista={(id) => setVg({ ...vg, ida: id, volta: "" })} onPronto={() => { setResolver(false); criar(); }} />}
          </div>

          {kmModal && (
            <div className="fixed inset-0 z-[65] flex items-start justify-center bg-slate-900/40 p-4 pt-[14vh] backdrop-blur-[2px]" role="dialog" aria-modal aria-label="Distância" onMouseDown={(e) => { if (e.target === e.currentTarget) setKmModal(null); }}>
              <form className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl" onSubmit={(e) => { e.preventDefault(); salvarKm(); }}>
                <div>
                  <p className="text-base font-semibold text-slate-900">Qual a distância?</p>
                  <p className="text-sm text-slate-600">De <strong>{kmModal.de}</strong> até <strong>{kmModal.para}</strong></p>
                </div>
                <div className="flex items-center gap-2">
                  <input autoFocus className={`${inputCls} !w-32 text-lg`} inputMode="numeric" aria-label="Distância em km" value={kmModal.km} onChange={(e) => setKmModal({ ...kmModal, km: e.target.value.replace(/\D/g, "").slice(0, 4) })} />
                  <span className="text-sm text-slate-600">km</span>
                  {Number(kmModal.km) > 0 && <span className="text-xs text-slate-500">≈ {fmtDuracao(Math.max(10, Math.ceil(((Number(kmModal.km) / (state.cadastro.velocidadeMediaKmH || 60)) * 60) / 10) * 10))} de viagem</span>}
                </div>
                <p className="text-xs text-slate-500">Fica salva para as próximas viagens (ida e volta iguais).</p>
                <div className="flex justify-end gap-2">
                  <button type="button" className={btn2Cls} onClick={() => setKmModal(null)}>Agora não</button>
                  <button type="submit" className={btnCls} disabled={!Number(kmModal.km)}>Salvar km</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
      <Mais resumo="Distâncias e tempos médios entre as cidades">
        <table className="w-full max-w-md text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 font-medium">Trecho</th><th className="py-1 font-medium">Distância</th><th className="py-1 font-medium">Tempo médio</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {todasCidades(state).flatMap((a, i) => todasCidades(state).slice(i + 1).map((b) => ({ a, b, r: resumoDeslocamento(state, a, b) }))).filter((x) => x.r).map(({ a, b, r }) => <tr key={a + b}><td className="py-1.5">{a} ↔ {b}</td><td>{r!.km} km</td><td>{fmtDuracao(r!.minutos)}</td></tr>)}
          </tbody>
        </table>
        <p className="text-xs text-slate-500">Só aparecem as distâncias já cadastradas (em Cadastros). Tempo pela velocidade média cadastrada; ida e volta iguais.</p>
      </Mais>
      <Simulado>Distâncias vêm do cadastro de cidades; tempo pela velocidade média cadastrada. O sistema recusa viagem que deixaria aula ou exame já marcado impossível.</Simulado>
    </div>
  );
}

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">{rotulo}</span>{children}</label>;
}

/** Linha do tempo da viagem: hora à esquerda, o que acontece à direita. */
function Linha({ itens }: { itens: { h: string; t: string }[] }) {
  return (
    <ol className="mt-1 space-y-1.5 border-l-2 border-orange-200 pl-3">
      {itens.map((x, i) => <li key={i} className="relative text-sm"><span className="absolute -left-[17px] top-1.5 h-2 w-2 rounded-full bg-orange-500" aria-hidden /><span className="inline-block min-w-24 font-semibold tabular-nums text-slate-900">{x.h}</span> <span className="text-slate-700">{x.t}</span></li>)}
    </ol>
  );
}

/** Editar a grade do veículo: início, fim, duração da aula e intervalo. Intervalo 0 = horário corrido (07:00, 07:50, 08:40...). */
function EditorGrade({ veiculoId, onSalvar }: { veiculoId: string; onSalvar: (r: { ok: boolean; erro?: string }, t: string) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const g = state.frota.grades.find((x) => x.veiculoId === veiculoId)!;
  const [f, setF] = useState({ horaInicio: g.horaInicio, horaFim: g.horaFim, duracaoMin: String(g.duracaoMin), intervaloMin: String(g.intervaloMin) });
  const num = { duracaoMin: Number(f.duracaoMin) || 0, intervaloMin: f.intervaloMin === "" ? -1 : Number(f.intervaloMin) };
  const cfg = { horaInicio: f.horaInicio, horaFim: f.horaFim, ...num };
  const valido = num.duracaoMin >= 20 && num.intervaloMin >= 0 && f.horaInicio < f.horaFim;
  const horas = valido ? horariosDaConfig(cfg) : [];
  const modo = num.intervaloMin === 0 ? "corrido" : "intervalo";
  const mudou = f.horaInicio !== g.horaInicio || f.horaFim !== g.horaFim || num.duracaoMin !== g.duracaoMin || num.intervaloMin !== g.intervaloMin;
  const rot = (x: string) => <span className="mb-1 block text-xs font-medium text-slate-600">{x}</span>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de horário">
        <button type="button" aria-pressed={modo === "intervalo"} onClick={() => setF({ ...f, intervaloMin: num.intervaloMin > 0 ? f.intervaloMin : "10" })} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${modo === "intervalo" ? "border-orange-500 bg-orange-700 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>Com intervalo (07:00, 08:00…)</button>
        <button type="button" aria-pressed={modo === "corrido"} onClick={() => setF({ ...f, intervaloMin: "0" })} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${modo === "corrido" ? "border-orange-500 bg-orange-700 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>Corrido (07:00, 07:50, 08:40…)</button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="block">{rot("Primeira aula")}<input type="time" className={inputCls} value={f.horaInicio} onChange={(e) => setF({ ...f, horaInicio: e.target.value })} /></label>
        <label className="block">{rot("Última termina às")}<input type="time" className={inputCls} value={f.horaFim} onChange={(e) => setF({ ...f, horaFim: e.target.value })} /></label>
        <label className="block">{rot("Duração da aula (min)")}<input className={inputCls} inputMode="numeric" value={f.duracaoMin} onChange={(e) => setF({ ...f, duracaoMin: e.target.value.replace(/\D/g, "").slice(0, 3) })} /></label>
        <label className="block">{rot("Intervalo (min)")}<input className={inputCls} inputMode="numeric" value={f.intervaloMin} onChange={(e) => setF({ ...f, intervaloMin: e.target.value.replace(/\D/g, "").slice(0, 2) })} /></label>
      </div>
      {horas.length > 0 && <div><p className="mb-1 text-xs text-slate-500">{horas.length} horários por dia:</p><div className="flex flex-wrap gap-1">{horas.map((h) => <span key={h} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs tabular-nums text-slate-700">{h}</span>)}</div></div>}
      <button className={btnCls} disabled={!valido || !mudou} onClick={() => onSalvar(run((s) => editarGrade(s, veiculoId, { ...cfg, usuarioId: u.id })), "Grade atualizada.")}>Salvar grade</button>
      <p className="text-[11px] text-slate-500">Só dá para mudar se as aulas já marcadas continuarem existindo nos novos horários.</p>
    </div>
  );
}
