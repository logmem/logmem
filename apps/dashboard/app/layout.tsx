import './globals.css';
import { ClerkProvider } from '@clerk/nextjs';
import { PageAnalytics } from '../components/page-analytics';
import { THEME_BOOT } from '../lib/theme.mjs';

export const metadata = { title: 'LogMem', description: 'Shared memory for your agent team.' };

// Clerk draws identity UI only. LogMem still owns membership and space access
// (see lib/server/auth.ts), so nothing here grants access to a space.
const appearance = {
  variables: {
    // The tokens, so the sign-in form and the account menu follow the theme.
    colorPrimary: 'var(--action)',
    colorPrimaryForeground: 'var(--on-action)',
    colorForeground: 'var(--text)',
    colorMutedForeground: 'var(--text-muted)',
    colorBackground: 'var(--surface)',
    colorInput: 'var(--surface)',
    colorInputForeground: 'var(--text)',
    colorNeutral: 'var(--text)',
    colorDanger: 'var(--danger)',
    fontFamily: 'var(--font-sans)',
    borderRadius: 'var(--radius-md)',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider appearance={appearance} afterSignOutUrl="/sign-in">
      {/* The script sets data-theme before React starts, so React must not complain about it. */}
      <html lang="en" data-look="landscape" suppressHydrationWarning>
        <head>
          <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        </head>
        <body>
          {children}
          <PageAnalytics />
        </body>
      </html>
    </ClerkProvider>
  );
}
