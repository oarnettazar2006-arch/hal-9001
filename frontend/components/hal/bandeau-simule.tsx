/** Bandeau « Données simulées » : en haut de chaque écran, jamais masqué. */
export function BandeauSimule() {
  return (
    <div
      role="status"
      className="w-full bg-surface-raised px-4 py-2 text-center text-sm text-muted-foreground"
    >
      Données simulées
    </div>
  );
}
