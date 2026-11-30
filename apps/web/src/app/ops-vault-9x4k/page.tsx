import type { Metadata } from 'next';
import AdminConsoleApp from '../admin/AdminConsoleApp';

export const metadata: Metadata = {
  title: 'Operations Console | Avora Bank',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function SecureAdminConsolePage() {
  return <AdminConsoleApp />;
}
