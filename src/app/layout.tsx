import type { Metadata } from 'next';
import {
  Bricolage_Grotesque,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
} from 'next/font/google';
import './globals.css';
import { FirebaseProvider } from '@/components/FirebaseProvider';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-bricolage',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Tadka & Table — Smart QR Canteen Ordering',
  description:
    'Smart QR table ordering, live kitchen display system (KDS), and manager QR hub for modern Indian canteens and cafes.',
  openGraph: {
    title: 'Tadka & Table — Smart QR Canteen Ordering',
    description:
      'Smart QR table ordering, live kitchen display system (KDS), and manager QR hub for modern Indian canteens and cafes.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#FAF9F6] text-zinc-900 selection:bg-orange-100 selection:text-orange-900">
        <FirebaseProvider>{children}</FirebaseProvider>
      </body>
    </html>
  );
}
