'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { SessionProvider } from 'next-auth/react';
import { Toaster } from 'sonner';
import Script from 'next/script';
import Header from './Header';
import Footer from './Footer';
import PageTransition from './PageTransition';
import SkipLink from '../ui/SkipLink';

interface LayoutProps {
  children: React.ReactNode;
  umamiWebsiteId?: string;
  umamiScriptUrl?: string;
}

const Layout: React.FC<LayoutProps> = ({
  children,
  umamiWebsiteId,
  umamiScriptUrl,
}) => {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith('/admin');

  // Admin routes have their own layout
  if (isAdminRoute) {
    return (
      <SessionProvider>
        <div className="min-h-screen bg-[var(--bg-primary)]">
          {children}
          
          {/* Toast Notifications */}
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: 'var(--bg-secondary)',
                border: '2px solid var(--border-primary)',
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-pixel)',
              },
              className: 'pixel-text',
            }}
          />

          {/* Umami Analytics */}
          {umamiWebsiteId && umamiScriptUrl ? (
            <Script
              src={umamiScriptUrl}
              data-website-id={umamiWebsiteId}
              strategy="afterInteractive"
            />
          ) : null}
        </div>
      </SessionProvider>
    );
  }

  return (
    <SessionProvider>
      <div className="min-h-screen flex flex-col bg-[var(--bg-primary)]">
        {/* Skip Links for Accessibility */}
        <SkipLink href="#main-content">Skip to main content</SkipLink>
        <SkipLink href="#navigation">Skip to navigation</SkipLink>
        
        <Header />
        
        <main id="main-content" className="flex-1">
          <PageTransition>
            {children}
          </PageTransition>
        </main>
        
        <Footer />
        
        {/* Toast Notifications */}
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: 'var(--bg-secondary)',
              border: '2px solid var(--border-primary)',
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-pixel)',
            },
            className: 'pixel-text',
          }}
        />

        {/* Umami Analytics */}
        {umamiWebsiteId && umamiScriptUrl ? (
          <Script
            src={umamiScriptUrl}
            data-website-id={umamiWebsiteId}
            strategy="afterInteractive"
          />
        ) : null}
      </div>
    </SessionProvider>
  );
};

export default Layout;
