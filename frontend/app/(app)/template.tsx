/** Changement d'onglet : fondu de 150 ms. */
export default function Fondu({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col animate-in fade-in duration-150 ease-hal">
      {children}
    </div>
  );
}
