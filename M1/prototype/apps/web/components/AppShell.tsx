'use client';

import { useState } from 'react';
import TopBar from './TopBar';
import Sidebar from './Sidebar';
import { ToastProvider } from './ui/Toast';

/** Top bar + role-based sidebar + page content. Mounted once in app/layout.tsx. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <ToastProvider>
      <div className="shell">
        <TopBar menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} />
        <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
        {menuOpen && <div className="backdrop" onClick={() => setMenuOpen(false)} />}
        <main className="content">{children}</main>
      </div>
    </ToastProvider>
  );
}
