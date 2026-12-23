import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://aurlabs.online"),
  title: "Aur Labs — Free Open-Source Desktop, Mobile & CLI Software",
  description:
    "An independent, non-profit software lab building free desktop, mobile, and CLI tools for everyone. Explore our apps, read the lab journal, or join us.",
  openGraph: {
    title: "Aur Labs — Free Open-Source Desktop, Mobile & CLI Software",
    description: "Useful tools. Thoughtful design. Zero price tags.",
    type: "website",
    images: [
      {
        url: "/og-aur-labs.jpg",
        width: 1200,
        height: 630,
        alt: "Aur Labs — Good software. For everyone.",
      },
    ],
  },
  icons: {
    icon: [
      { url: "/favicon.png", type: "image/png", sizes: "64x64" },
      { url: "/logo-512.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.png",
    apple: "/apple-touch-icon.png",
  },
  verification: {
    google: "bVQ94t2r108cDEev6pYfOaW0zqL5cc125pylWS8I4Ag",
  },
  alternates: {
    types: {
      "application/rss+xml": "/feed.xml",
      "application/feed+json": "/feed.json",
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning className={inter.variable}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var t=localStorage.getItem("aur-theme-pearl");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}',
          }}
        />
      </head>
      <body className="antialiased">
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'function loadScript(a){var b=document.getElementsByTagName("head")[0],c=document.createElement("script");c.type="text/javascript",c.src="https://tracker.metricool.com/resources/be.js",c.onreadystatechange=a,c.onload=a,b.appendChild(c)}loadScript(function(){beTracker.t({hash:"7f41450ed7be09c428da7466910f7b94"})});',
          }}
        />
      </body>
    </html>
  );
}
