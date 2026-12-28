import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AssignProvider } from "@/features/assign/assign-provider";
import { AssignPanel } from "@/features/assign/assign-panel";

export const metadata: Metadata = {
  title: { default: "DayBoard", template: "%s · DayBoard" },
  description: "Studio scheduling and tasks for Cinegem Studio.",
};
export const viewport: Viewport = { themeColor: "#2F5BEA", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><AssignProvider>{children}<AssignPanel /></AssignProvider></body>
    </html>
  );
}
