/**
 * Changement d'onglet : fondu et légère montée, 280 ms.
 * L'animation finit sans `transform` : les barres fixes restent calées sur l'écran.
 */
export default function Fondu({ children }: { children: React.ReactNode }) {
  return <div className="page flex flex-1 flex-col">{children}</div>;
}
