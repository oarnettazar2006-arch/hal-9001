/**
 * Changement d'onglet : fondu de 150 ms, en opacité seule.
 * Sans `transform`, les barres fixes (saisie du Journal) restent calées sur l'écran.
 */
export default function Fondu({ children }: { children: React.ReactNode }) {
  return <div className="fondu flex flex-1 flex-col">{children}</div>;
}
