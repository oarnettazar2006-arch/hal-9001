function formatBuildTime(iso: string | undefined) {
  if (!iso) return "inconnue";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Paris",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.day}.${parts.month}.${parts.year} ${parts.hour}h${parts.minute}`;
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-8">
      <h1 className="text-2xl font-semibold tracking-tight">HAL 9001</h1>
      <p className="text-sm text-muted-foreground">
        Build du {formatBuildTime(process.env.BUILD_TIME)}
      </p>
    </main>
  );
}
