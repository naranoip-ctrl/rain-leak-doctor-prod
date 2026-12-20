'use client';

import { usePathname } from 'next/navigation';
import { AdminLayout } from '@/components/AdminLayout';
import { ToastProvider } from '@/components/AdminUI';
import styles from '@/components/AdminTheme.module.css';

export function AdminRoot({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // ログインページは、ログインの確認とメニューを付けない
  return (
    <div className={styles.theme}><ToastProvider>
      {pathname === '/admin/login' ? children : <AdminLayout>{children}</AdminLayout>}
    </ToastProvider></div>
  );
}
