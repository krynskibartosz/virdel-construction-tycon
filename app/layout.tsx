import type { Metadata } from 'next';
import { IBM_Plex_Mono, Outfit, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const ibmMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'Virdel Construction Tycoon — Simulation 3D de Chantier',
  description:
    'Simulation 3D isométrique de gestion d’entreprise de construction en Belgique : chantiers évolutifs, devis, équipes, matériaux, trésorerie et aléas.',
  openGraph: {
    title: 'Virdel Construction Tycoon',
    description:
      'Simulation 3D isométrique de gestion d’entreprise de construction en Belgique.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Virdel Construction Tycoon',
    description:
      'Simulation 3D isométrique de gestion d’entreprise de construction en Belgique.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${outfit.variable} ${jakarta.variable} ${ibmMono.variable}`}>
      <body
        className="font-sans antialiased bg-[#141B24] text-[#F4F1EA] overflow-hidden select-none"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
