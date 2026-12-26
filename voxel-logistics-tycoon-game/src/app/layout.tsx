import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Грузовой край: игра про грузоперевозки",
  description: "Воксельный мир с тремя городами и 700 моделями машин. Возите грузы, нанимайте водителей и развивайте базу. До 5 игроков в комнате.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#1f6b4a" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
