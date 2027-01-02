"use client";
import { useEffect, useState } from "react";
import { IAS, novaChave } from "../../lib/commandChaves.mjs";
import styles from "./command.module.css";

const api = (method, body) => fetch("/api/command/chaves", {
  method, cache: "no-store", ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
});
const data = iso => new Date(iso).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" });

// A chave vive só nesta página, até «Já guardei». Para o servidor segue apenas o resumo (SHA-256).
export default function Chaves({ preview, onLogin }) {
  const [lista, setLista] = useState(null);
  const [nova, setNova] = useState(null);
  const [ver, setVer] = useState(false);
  const [confirmar, setConfirmar] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");

  async function ler() {
    const res = await api("GET").catch(() => null);
    const dados = await res?.json().catch(() => null);
    if (res?.ok) setLista(dados.chaves); else setErro(dados?.error || "Não foi possível ler as chaves.");
  }
  useEffect(() => { if (!preview) ler(); }, [preview]);

  async function gerar(ia) {
    setOcupado(ia.id); setErro(""); setAviso(""); setConfirmar(""); setVer(false);
    try {
      const { chave, resumo } = await novaChave();
      const res = await api("POST", { provider: ia.id, tokenSha256: resumo });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
      // prova: entra no Command como a própria IA entraria
      const prova = await fetch("/api/command/worker", {
        method: "POST", credentials: "omit", cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}` }, body: '{"type":"ping"}',
      }).then(r => r.ok ? r.json() : null).catch(() => null);
      setNova({ ia, chave, funciona: prova?.provider === ia.id });
      await ler();
    } catch (e) {
      setErro(e.message || "Não foi possível criar a chave. Tenta outra vez.");
    } finally { setOcupado(""); }
  }
  async function revogar(ia) {
    setOcupado(ia.id); setErro(""); setAviso("");
    const res = await api("DELETE", { provider: ia.id }).catch(() => null);
    setConfirmar(""); setOcupado("");
    if (!res?.ok) return setErro("Não foi possível revogar. Tenta outra vez.");
    setAviso(`A chave do ${ia.nome} deixou de funcionar.`); await ler();
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(nova.chave); setAviso("Chave copiada. Cola-a no Bitwarden."); }
    catch { setVer(true); setAviso("Não deu para copiar sozinho. Seleciona a chave e copia."); }
  }

  if (preview) return <article><h2>Chaves protegidas</h2><p>Entra para gerir as chaves das IAs.</p><button onClick={onLogin}>Entrar</button></article>;
  if (nova) return <article className={styles.chaves}>
    <h2>Chave do {nova.ia.nome} criada</h2>
    <p role="status">{nova.funciona ? "Testada agora: o Command aceita-a." : "A chave foi criada, mas o teste não respondeu. Gera outra se não funcionar."}</p>
    <form onSubmit={e => { e.preventDefault(); setNova(null); setVer(false); setAviso(`Chave do ${nova.ia.nome} pronta.`); }}>
      <label htmlFor="chave-nome">Nome no Bitwarden</label>
      <input id="chave-nome" name="username" autoComplete="username" readOnly value={`LRNS Command — ${nova.ia.nome}`} />
      <label htmlFor="chave-valor">Chave</label>
      <input id="chave-valor" name="password" type={ver ? "text" : "password"} autoComplete="new-password" readOnly value={nova.chave} />
      <div className={styles.chavesBotoes}>
        <button type="button" onClick={copiar}>Copiar chave</button>
        <button type="button" onClick={() => setVer(v => !v)}>{ver ? "Esconder" : "Mostrar"}</button>
      </div>
      <p>Guarda-a agora no Bitwarden: só aparece esta vez. Não a coles em conversas com nenhuma IA.</p>
      {aviso && <p role="status"><strong>{aviso}</strong></p>}
      <button className={styles.chavesPrincipal}>Já guardei</button>
    </form>
  </article>;
  return <div className={styles.today}>
    <p>Cada IA tem a sua chave para trabalhar no Command. A chave nasce neste aparelho; o servidor guarda só um resumo, que não serve para entrar.</p>
    {erro && <p role="alert" className={styles.notice}>{erro}</p>}
    {aviso && <p role="status" className={styles.notice}>{aviso}</p>}
    <div className={styles.portfolioGrid}>{IAS.map(ia => {
      const c = lista?.find(x => x.provider === ia.id);
      return <article key={ia.id} className={styles.chaves}>
        <h2>{ia.nome}</h2>
        <p>{!lista ? "A carregar…" : !c ? "Sem chave." : c.antiga ? "Tem uma chave antiga, criada fora daqui." : `Chave ativa desde ${data(c.criada_em)}.`}</p>
        {confirmar === ia.id ? <>
          <p><strong>A chave atual deixa de funcionar.</strong></p>
          <div className={styles.chavesBotoes}>
            <button disabled={!!ocupado} onClick={() => gerar(ia)}>Gerar outra</button>
            {!c?.antiga && <button disabled={!!ocupado} onClick={() => revogar(ia)}>Revogar</button>}
            <button onClick={() => setConfirmar("")}>Cancelar</button>
          </div></>
          : <button className={c ? undefined : styles.chavesPrincipal} disabled={!lista || !!ocupado} onClick={() => c ? setConfirmar(ia.id) : gerar(ia)}>
            {ocupado === ia.id ? "A criar…" : c ? "Trocar ou revogar" : "Gerar chave"}</button>}
      </article>;
    })}</div>
  </div>;
}
