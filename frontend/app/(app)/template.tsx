import { ViewTransition } from "react";

/**
 * Changement d'onglet (DESIGN.md, J21).
 * Sur ordinateur : la page glisse sur le côté, dans le sens des onglets (`onglet-avant`,
 * `onglet-arriere`, posés par le dock). Sur téléphone : fondu en opacité seule, 150 ms.
 * Sans `transform` sur la page : les barres fixes restent calées sur l'écran.
 */
export default function Fondu({ children }: { children: React.ReactNode }) {
  const sens = {
    "onglet-avant": "onglet-avant",
    "onglet-arriere": "onglet-arriere",
    default: "none",
  };
  return (
    <ViewTransition enter={sens} exit={sens} default="none">
      <div className="fondu flex flex-1 flex-col">{children}</div>
    </ViewTransition>
  );
}
