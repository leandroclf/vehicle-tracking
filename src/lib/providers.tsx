'use client';

import { AuthProvider } from '@/lib/auth';
import { AlertProvider } from '@/lib/alerts';
import { SettingsProvider } from '@/lib/settings';
import { ThemeProvider } from '@/components/ui/theme-provider';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SettingsProvider>
          <AlertProvider>
            {children}
          </AlertProvider>
        </SettingsProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
