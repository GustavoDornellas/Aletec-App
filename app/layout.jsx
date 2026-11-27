import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { ThemeProvider } from '@/components/ThemeProvider';

export const metadata = {
  title: 'Aletec | Gestao comercial e estoque',
  description:
    'Gestao de estoque, vendas, devolucoes e integracao com o Mercado Livre para placas eletronicas.',
};

export const viewport = {
  themeColor: '#0c0e12',
  colorScheme: 'dark',
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <body suppressHydrationWarning className="bg-canvas text-fg antialiased">
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
