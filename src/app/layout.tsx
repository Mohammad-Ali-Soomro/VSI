import type { Metadata } from "next";
import "@fontsource/eb-garamond/latin-400.css";
import "@fontsource/eb-garamond/latin-400-italic.css";
import "@fontsource/figtree/latin-400.css";
import "@fontsource/figtree/latin-500.css";
import "@fontsource/figtree/latin-600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "VSI — Intelligence, with intention.",
    template: "%s | VSI",
  },
  description:
    "An early look at Ventured Super Intelligence: a planned business operating kernel connecting discovery, operating blueprints and human control.",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body id="top">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
