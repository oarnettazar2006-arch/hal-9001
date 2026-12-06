/**
 * Changement d'onglet : fondu en opacité seule, 150 ms (DESIGN.md, J21).
 * Sans `transform` : les barres fixes restent calées sur l'écran.
 */
export default function Fondu({ children }: { children: React.ReactNode }) {
  return <div className="fondu flex flex-1 flex-col">{children}</div>;
}
