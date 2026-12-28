import CommandPwa from "./pwa-client.js";

export const metadata = {
  title: "LRNS Command",
  description: "Central de direção, projetos e decisões",
  manifest: "/command/manifest.webmanifest",
  appleWebApp: { capable: true, title: "LRNS Command", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/command/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/command/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: { url: "/command/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
};

export const viewport = { themeColor: "#173864", width: "device-width", initialScale: 1 };

export default function CommandLayout({ children }) {
  return <><CommandPwa />{children}</>;
}
