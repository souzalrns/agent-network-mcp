"use client";
import { useEffect, useState } from "react";
import { porDecidir, separar } from "../../lib/commandAprovacoes.mjs";
import styles from "./command.module.css";

const nomes = { aprovada: "Aprovada por ti", alterar: "Pediste alterações", recusada: "Recusada por ti" };
const ler = async () => {
  const res = await fetch("/api/command/aprovacoes", { cache: "no-store" }).catch(() => null);
  const dados = await res?.json().catch(() => null);
  return res?.ok && dados ? { lista: dados.aprovacoes } : { erro: dados?.error || "Não foi possível ler as aprovações." };
};

/** Aviso no «Hoje»: só aparece se houver algo à espera ou se a leitura falhar. */
export function AvisoAprovacoes({ preview, onAbrir }) {
  const [estado, setEstado] = useState({});
  useEffect(() => { if (!preview) ler().then(setEstado); }, [preview]);
  const n = porDecidir(estado.lista).length;
  if (estado.erro) return <p role="alert" className={styles.notice}>{estado.erro}</p>;
  if (!n) return null;
  return <article className={styles.aprovacoesAviso}><h2>{n === 1 ? "1 peça espera" : `${n} peças esperam`} a tua aprovação</h2><button className={styles.chavesPrincipal} onClick={onAbrir}>Ver e decidir</button></article>;
}

function Peca({ a, ocupado, onDecidir }) {
  const [pedir, setPedir] = useState("");
  const [mudar, setMudar] = useState(false);
  const podeDecidir = !a.por_conferir && (!a.decisao || mudar);
  return <article className={styles.aprovacao} data-peca={a.id}>
    <h3>{a.titulo}</h3>
    <p>{a.onde}</p>
    {a.por_conferir && <p className={styles.notice}><strong>Ainda em conferência.</strong> {a.por_conferir}</p>}
    {a.decisao && <p role="status"><strong>{nomes[a.decisao]}</strong> em {new Date(a.decidida_em).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" })}{a.comentario ? `: ${a.comentario}` : "."}</p>}
    {a.imagens.length > 0 && <div className={styles.aprovacaoImagens} tabIndex={0} role="group" aria-label={`${a.imagens.length} imagens de ${a.titulo}`}>
      {a.imagens.map((i, n) => <a key={i.url} href={i.url} target="_blank" rel="noreferrer"><img src={i.url} alt={i.alt || `Imagem ${n + 1}`} loading="lazy" referrerPolicy="no-referrer" /><small>{n + 1} de {a.imagens.length}</small></a>)}
    </div>}
    <h4>Texto que sai com a publicação</h4>
    <p className={styles.aprovacaoTexto}>{a.texto}</p>
    {a.falta.length > 0 && <><h4>Ainda falta, além da tua decisão</h4><ul>{a.falta.map(f => <li key={f}>{f}</li>)}</ul></>}
    {podeDecidir && (pedir ? <form onSubmit={e => { e.preventDefault(); onDecidir(a, pedir, new FormData(e.currentTarget).get("comentario")); }}>
      <label>{pedir === "alterar" ? "O que queres mudar?" : "Porquê? (opcional)"}<textarea name="comentario" required={pedir === "alterar"} maxLength={2000} autoFocus /></label>
      <div className={styles.chavesBotoes}><button disabled={ocupado} className={styles.chavesPrincipal}>{pedir === "alterar" ? "Pedir alterações" : "Recusar peça"}</button><button type="button" onClick={() => setPedir("")}>Voltar</button></div>
    </form> : <>
      <button disabled={ocupado} className={styles.chavesPrincipal} onClick={() => onDecidir(a, "aprovada", "")}>Aprovar</button>
      <div className={styles.chavesBotoes}><button disabled={ocupado} onClick={() => setPedir("alterar")}>Pedir alterações</button><button disabled={ocupado} onClick={() => setPedir("recusada")}>Recusar</button></div>
    </>)}
    {a.decisao && !mudar && <button onClick={() => setMudar(true)}>Mudar a decisão</button>}
  </article>;
}

export default function Aprovacoes({ preview, onLogin }) {
  const [estado, setEstado] = useState({});
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  useEffect(() => { if (!preview) ler().then(setEstado); }, [preview]);

  async function decidir(a, decisao, comentario) {
    setOcupado(true); setErro(""); setAviso("");
    const res = await fetch("/api/command/aprovacoes", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: a.id, versao: a.versao, decisao, comentario: comentario ?? "" }) }).catch(() => null);
    if (res?.ok) setAviso(`${a.titulo}: decisão guardada. Nada foi publicado.`);
    else setErro((await res?.json().catch(() => null))?.error || "Não foi possível guardar. Tenta outra vez.");
    if (res?.ok || res?.status === 409) setEstado(await ler());
    setOcupado(false);
    window.scrollTo(0, 0);
  }

  if (preview) return <article><h2>Aprovações protegidas</h2><p>Entra para veres e aprovares as peças.</p><button onClick={onLogin}>Entrar</button></article>;
  const { decidir: abertas, conferir, decididas } = separar(estado.lista);
  const bloco = (titulo, pecas) => pecas.length > 0 && <section aria-label={titulo} className={styles.today}><h2>{titulo} ({pecas.length})</h2>
    {pecas.map((a, n) => <div key={`${a.id}-${a.versao}-${a.decidida_em}`}>{a.grupo !== pecas[n - 1]?.grupo && <p className={styles.aprovacaoGrupo}>{a.grupo}</p>}<Peca a={a} ocupado={ocupado} onDecidir={decidir} /></div>)}</section>;
  return <div className={styles.today}>
    <p>Vê a peça como vai sair e decide. Aprovar regista a tua decisão; não publica nada.</p>
    {(erro || estado.erro) && <p role="alert" className={styles.notice}>{erro || estado.erro}</p>}
    {aviso && <p role="status" className={styles.notice}>{aviso}</p>}
    {!estado.lista && !estado.erro && <p role="status">A carregar…</p>}
    {estado.lista && !abertas.length && <p>Nada à espera da tua decisão.</p>}
    {bloco("À espera da tua decisão", abertas)}
    {bloco("Em conferência, ainda não pedem decisão", conferir)}
    {bloco("Já decididas", decididas)}
  </div>;
}
