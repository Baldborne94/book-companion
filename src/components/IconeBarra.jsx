import { F } from "../data/constants.js";

// LE ICONE DELLE BARRE DEI LETTORI, disegnate e non prese da un carattere
// (il giro di controllo alla misura del tablet: accanto a ☰ e ⛶ c'erano
// 🔍 📑 🖍️ 🧭 🔊 📖 ✨ 🌙, che su Android sono le emoji colorate di Samsung,
// e i tasti non sembravano una famiglia; la musica aveva gia' i suoi tasti
// disegnati per la stessa ragione). Un tratto solo, il colore del tasto
// (`currentColor`: oro quando e' acceso), e la misura della scrittura.
const Tratto = ({ misura, children }) => {
  const m = misura ?? F.titoletto;
  return (
    <svg
      viewBox="0 0 24 24"
      width={m}
      height={m}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: "block" }}
    >
      {children}
    </svg>
  );
};

export const IconaCerca = (p) => (
  <Tratto {...p}>
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="M15 15l5.5 5.5" />
  </Tratto>
);

export const IconaIndice = (p) => (
  <Tratto {...p}>
    <path d="M9 6.5h11M9 12h11M9 17.5h11" />
    <circle cx="4.5" cy="6.5" r="0.9" fill="currentColor" />
    <circle cx="4.5" cy="12" r="0.9" fill="currentColor" />
    <circle cx="4.5" cy="17.5" r="0.9" fill="currentColor" />
  </Tratto>
);

export const IconaSegnalibri = (p) => (
  <Tratto {...p}>
    <path d="M7 3.5h10a1 1 0 0 1 1 1v16l-6-4.2-6 4.2v-16a1 1 0 0 1 1-1z" />
  </Tratto>
);

// l'evidenziatore: la punta a scalpello e la riga che lascia
export const IconaEvidenzia = (p) => (
  <Tratto {...p}>
    <path d="M14.5 4.5l5 5-8.5 8.5H6v-5z" />
    <path d="M12.5 6.5l5 5" />
    <path d="M3.5 21h17" opacity="0.6" />
  </Tratto>
);

// la bussola di «Dove eravamo rimasti»
export const IconaBussola = (p) => (
  <Tratto {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8z" fill="currentColor" fillOpacity="0.25" />
  </Tratto>
);

export const IconaAscolta = (p) => (
  <Tratto {...p}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Tratto>
);

export const IconaMuto = (p) => (
  <Tratto {...p}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M16 9.5l5 5M21 9.5l-5 5" />
  </Tratto>
);

// a tutto schermo i quattro angoli, e per uscire gli angoli rientrano
export const IconaSchermo = ({ esci = false, ...p }) => (
  <Tratto {...p}>
    {esci ? (
      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
    ) : (
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    )}
  </Tratto>
);

// la pagina come la vuoi: luce, caldo, bordi da togliere. Tre cursori,
// perche' la luna e' del timer della musica e diceva un'altra cosa
export const IconaPagina = (p) => (
  <Tratto {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" opacity="0.55" />
    <circle cx="9" cy="7" r="2" fill="currentColor" fillOpacity="0.25" />
    <circle cx="15" cy="12" r="2" fill="currentColor" fillOpacity="0.25" />
    <circle cx="7" cy="17" r="2" fill="currentColor" fillOpacity="0.25" />
  </Tratto>
);

// la luna del timer della musica: quanto manca allo spegnimento
export const IconaLuna = (p) => (
  <Tratto {...p}>
    <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />
  </Tratto>
);

// la doppia pagina: un libro aperto
export const IconaDoppia = (p) => (
  <Tratto {...p}>
    <path d="M12 6.5c-2-1.6-5-2-8-1.5v13c3-.5 6-.1 8 1.5 2-1.6 5-2 8-1.5V5c-3-.5-6-.1-8 1.5z" />
    <path d="M12 6.5V19.5" />
  </Tratto>
);

export const IconaScorri = (p) => (
  <Tratto {...p}>
    <path d="M12 3.5v17M8 7.5l4-4 4 4M8 16.5l4 4 4-4" />
  </Tratto>
);

// il verso di lettura: la freccia punta dove si va avanti
export const IconaVerso = ({ indietro = false, ...p }) => (
  <Tratto {...p}>
    {indietro ? <path d="M20 12H4M10 6l-6 6 6 6" /> : <path d="M4 12h16M14 6l6 6-6 6" />}
  </Tratto>
);

// l'Oracolo: una scintilla a quattro punte e una piccola accanto
export const IconaOracolo = (p) => (
  <Tratto {...p}>
    <path d="M10 3.5l1.6 4.9 4.9 1.6-4.9 1.6L10 16.5l-1.6-4.9L3.5 10l4.9-1.6z" />
    <path d="M18 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
  </Tratto>
);
