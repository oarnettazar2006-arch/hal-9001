/** Mention « Simulé » : petite pastille en haut à droite de chaque écran, jamais masquée. */
export function BandeauSimule() {
  return (
    <div
      role="status"
      title="Données simulées"
      className="pointer-events-none fixed top-3 right-3 z-40 rounded-full px-2.5 py-0.5 text-xs font-semibold text-muted-foreground ring-1 ring-outline/50 ring-inset verre"
    >
      <span className="sr-only">Données simulées</span>
      <span aria-hidden>Simulé</span>
    </div>
  );
}
