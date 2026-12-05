/** Écran en attente de contenu : titre et phrase d'état vide. */
export function EcranVide({
  titre,
  message,
}: {
  titre: string;
  message: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold leading-tight">{titre}</h1>
      <p className="text-muted-foreground">{message}</p>
    </div>
  );
}
