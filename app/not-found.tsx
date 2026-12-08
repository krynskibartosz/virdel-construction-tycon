import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#141B24] text-[#F4F1EA] p-6 text-center space-y-4">
      <h1 className="text-2xl font-bold">Page introuvable</h1>
      <p className="text-sm text-[#A5B3C2]">
        Cette section du chantier n’existe pas. Retournez à la vue principale.
      </p>
      <Link
        href="/"
        className="px-4 py-2 rounded-lg bg-[#E69F24] text-[#111720] font-semibold text-sm"
      >
        Retour au jeu
      </Link>
    </main>
  );
}
