import type { Metadata } from 'next';
import { AdminRoot } from './AdminRoot';

// 3サイト共通の画面なので、タブの名前とアイコンも雨漏りのサイトと分ける
export const metadata: Metadata = {
  title: '管理画面',
  description: '',
  robots: { index: false, follow: false },
  icons: { icon: '/admin-icon.svg' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminRoot>{children}</AdminRoot>;
}
