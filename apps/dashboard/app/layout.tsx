import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Nexa Backend', description: 'Your backend platform, in one place.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body>{children}</body></html>;
}
