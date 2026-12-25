import type { Metadata } from 'next';
import { DM_Sans, IBM_Plex_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Papan & Balok — Eksplorasi 2D ke 3D',
  description:
    'Antarmuka 2D interaktif dengan balok 3D yang dapat diputar, animasi menjatuhkan papan berlubang dengan fisika realistis, dan transisi kembali ke mode 2D.',
  openGraph: {
    title: 'Papan & Balok — Eksplorasi 2D ke 3D',
    description:
      'Antarmuka 2D interaktif dengan balok 3D yang dapat diputar, animasi menjatuhkan papan berlubang dengan fisika realistis, dan transisi kembali ke mode 2D.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Papan & Balok — Eksplorasi 2D ke 3D',
    description:
      'Antarmuka 2D interaktif dengan balok 3D yang dapat diputar, animasi menjatuhkan papan berlubang dengan fisika realistis, dan transisi kembali ke mode 2D.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${ibmPlexMono.variable} scroll-smooth`}
    >
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#F1F2F4] text-neutral-900"
      >
        {children}
      </body>
    </html>
  );
}
