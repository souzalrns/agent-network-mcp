/** Só imagens por HTTPS, sem credenciais no endereço. O resto não chega ao ecrã. */
export function imagensSeguras(imagens) {
  return (Array.isArray(imagens) ? imagens : []).flatMap(i => {
    let url;
    try { url = new URL(i?.url); } catch { return []; }
    return url.protocol === "https:" && !url.username && !url.password ? [{ url: url.href, alt: String(i.alt ?? "") }] : [];
  });
}
export const porDecidir = lista => (lista ?? []).filter(a => !a.decisao && !a.por_conferir);
/** Agrupa pela ordem recebida: por decidir, em conferência, decididas. */
export const separar = lista => ({
  decidir: porDecidir(lista),
  conferir: (lista ?? []).filter(a => a.por_conferir),
  decididas: (lista ?? []).filter(a => a.decisao),
});
