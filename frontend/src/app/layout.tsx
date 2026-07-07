import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AI-Powered CSV Importer | GrowEasy CRM',
  description: 'Upload, preview, and map any CSV format into GrowEasy CRM lead structures using advanced Gemini AI mapping.',
  keywords: ['GrowEasy', 'CRM', 'CSV Importer', 'AI Mapping', 'Lead Export', 'Google Ads', 'Facebook Leads'],
  authors: [{ name: 'GrowEasy Engineering' }],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="dark">
      <body>
        <div id="app-root" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          {children}
        </div>
      </body>
    </html>
  );
}
