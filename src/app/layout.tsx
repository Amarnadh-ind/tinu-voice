import type { Metadata, Viewport } from "next";
import "@fontsource/gabarito/600.css";
import "@fontsource/gabarito/700.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Talk to Tinu, a voice concept for TinyPal",
  description: "A hands-free voice mode for TinyPal's parenting assistant, with live latency measurements. A concept by Sai Sontem.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1f1c40" },
  ],
};

// Picks the theme before first paint so night visitors never get a white
// flash: the saved choice wins, otherwise night light between 9 pm and 6 am.
const themeScript = `(function(){try{var s=localStorage.getItem("tinu.theme");var h=new Date().getHours();document.documentElement.dataset.theme=s||((h>=21||h<6)?"night":"day");}catch(e){document.documentElement.dataset.theme="day";}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
