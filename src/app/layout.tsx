import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Inter, Cairo, Tajawal } from "next/font/google";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const tajawal = Tajawal({
  subsets: ["arabic", "latin"],
  variable: "--font-tajawal",
  weight: ["400", "500", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Zorvia Notes — Beyond Intelligence",
  description:
    "Next-generation local-first digital handwriting, smart paper templates, and AI study companion.",
  applicationName: "Zorvia Notes",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/zorvia-icon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon.ico", sizes: "any" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: ["/icons/favicon.ico"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Zorvia Notes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#05030D" },
    { media: "(prefers-color-scheme: light)", color: "#F5F3FF" },
  ],
};

const themeAndLocaleBootScript = `
(function() {
  try {
    var raw = localStorage.getItem('zorvia-app-preferences');
    var theme = 'dark';
    var locale = 'en';
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.state) {
        if (parsed.state.theme === 'light' || parsed.state.theme === 'dark') {
          theme = parsed.state.theme;
        }
        if (parsed.state.locale === 'ar' || parsed.state.locale === 'en') {
          locale = parsed.state.locale;
        }
      }
    }
    var root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.classList.toggle('dark', theme === 'dark');
    root.setAttribute('lang', locale);
    root.setAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      dir="ltr"
      data-theme="dark"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${inter.variable} ${cairo.variable} ${tajawal.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeAndLocaleBootScript }} />
      </head>
      <body className="min-h-full flex flex-col selection:bg-violet-500/30 selection:text-violet-100">
        <ServiceWorkerRegister />
        {children}
      <script dangerouslySetInnerHTML={{ __html: `
  (function(){
    function goFull(e){
      try {
        if (e && e.target && e.target.closest && e.target.closest('.zorvia-ink-viewport')) {
          return;
        }
        var el = document.documentElement;
        if (!document.fullscreenElement && el.requestFullscreen) {
          el.requestFullscreen({ navigationUI: "hide" }).catch(function(){});
        }
      } catch(err){}
    }
    window.addEventListener("pointerdown", goFull, { passive: true });
  })();
` }} />
</body>
    </html>
  );
}
