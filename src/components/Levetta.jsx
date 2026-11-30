import { useRef, useState } from "react";
import { C } from "../data/constants.js";
import { spintaDellaLevetta, pomello } from "../lib/levetta.js";

// UNA LEVETTA DELLA SALA A DITO (`lib/levetta.js`): un cerchio in basso, il
// pomello segue il pollice. A sinistra cammina (`spintaDellaLevetta`), a
// destra guarda (`conta` = `sguardoDellaLevetta`). Lasciata, si ferma.
export default function Levetta({ raggio, onSpinta, conta = spintaDellaLevetta, lato = "sinistra", nome = "Levetta: cammina" }) {
  const centro = useRef(null);
  const [dove, setDove] = useState({ x: 0, y: 0 });
  const dito = useRef(null);
  const segui = (e) => {
    const c = centro.current;
    if (!c) return;
    const dx = e.clientX - c.x;
    const dy = e.clientY - c.y;
    setDove(pomello(dx, dy, raggio));
    onSpinta(conta(dx, dy, raggio));
  };
  const lascia = (e) => {
    if (dito.current !== e.pointerId) return;
    dito.current = null;
    setDove({ x: 0, y: 0 });
    onSpinta(null);
  };
  const diametro = raggio * 2;
  const pomo = raggio * 0.9;
  return (
    <div
      role="slider"
      aria-label={nome}
      aria-valuenow={Math.round(-dove.y)}
      onPointerDown={(e) => {
        if (dito.current != null) return;
        e.preventDefault();
        dito.current = e.pointerId;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const r = e.currentTarget.getBoundingClientRect();
        centro.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        segui(e);
      }}
      onPointerMove={(e) => dito.current === e.pointerId && segui(e)}
      onPointerUp={lascia}
      onPointerCancel={lascia}
      style={{
        position: "absolute",
        [lato === "destra" ? "right" : "left"]: 24,
        bottom: 24,
        width: diametro,
        height: diametro,
        borderRadius: "50%",
        border: `2px solid ${C.accent}66`,
        background: "#07060d88",
        touchAction: "none",
      }}
    >
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: raggio - pomo / 2,
          top: raggio - pomo / 2,
          width: pomo,
          height: pomo,
          borderRadius: "50%",
          background: `radial-gradient(circle at 35% 35%, ${C.accent}, ${C.accentDeep})`,
          boxShadow: "0 2px 10px #000a",
          transform: `translate(${dove.x}px, ${dove.y}px)`,
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
