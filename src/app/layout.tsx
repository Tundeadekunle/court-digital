import type { Metadata } from 'next';
import { Cinzel, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const cinzel = Cinzel({
  subsets: ['latin'],
  variable: '--font-cinzel',
  weight: ['600', '700', '800'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'THE DOCKET — Digital Court',
  description:
    'An interactive holographic virtual courtroom where everyday controversies are argued, cross-examined, judged by AI or human Judges, and immortalized as Digital Case Law.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${cinzel.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#0d0805] text-[#f8f3eb] antialiased selection:bg-[#2dd4bf]/30 selection:text-[#f8f3eb]">
        {children}
      </body>
    </html>
  );
}
