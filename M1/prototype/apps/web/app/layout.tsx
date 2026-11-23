import './globals.css';
import { AuthProvider } from '@/lib/auth';
import Header from '@/components/Header';

export const metadata = { title: 'MakerLoan' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <Header />
          <main>{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
