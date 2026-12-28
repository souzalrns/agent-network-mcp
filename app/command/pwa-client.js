"use client";
import { useEffect, useState } from "react";

export default function CommandPwa() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    // Installation is progressive; unsupported browsers keep working normally.
    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/command/sw.js", { scope: "/command", updateViaCache: "none" })
        .catch(() => { /* Online application still works; never block authentication. */ });
    }
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);
  return offline ? <div role="status" style={{background:"#fff0c8",color:"#5e4100",padding:"12px 16px",fontFamily:"system-ui",textAlign:"center",fontSize:"14px"}}>
    Sem ligação à internet. As decisões não são guardadas para envio posterior. Volte a ligar-se e confirme o estado antes de repetir.
  </div> : null;
}
