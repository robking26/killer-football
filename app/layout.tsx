import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prem Killer",
  description: "Premier League football trivia — last man standing",
  // Stop iOS Safari auto-linking numbers/dates/etc. in the page text — that
  // mutates the server HTML before React hydrates and crashes on iPhone only.
  formatDetection: { telephone: false, date: false, address: false, email: false },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  interactiveWidget: "resizes-visual",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {/* TEMP diagnostic — surfaces any client JS error (incl. hydration) on
            screen, since iOS-only crashes are invisible to remote debugging. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){function show(m){try{var e=document.getElementById('__diag');if(!e){e=document.createElement('div');e.id='__diag';e.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#7a0014;color:#fff;font:11px/1.45 ui-monospace,monospace;padding:10px 12px;white-space:pre-wrap;max-height:60vh;overflow:auto;-webkit-overflow-scrolling:touch';document.body.appendChild(e);}e.textContent='⚠️ '+m;}catch(_){}}
window.addEventListener('error',function(ev){show((ev.error&&(ev.error.stack||ev.error.message))||ev.message||'error');});
window.addEventListener('unhandledrejection',function(ev){var r=ev.reason;show('promise: '+((r&&(r.stack||r.message))||String(r)));});})();`,
          }}
        />
        <main>{children}</main>
      </body>
    </html>
  );
}
