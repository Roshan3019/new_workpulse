import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AssignProvider } from "@/features/assign/assign-provider";
import { AssignPanel } from "@/features/assign/assign-panel";
import { WorkspaceProvider } from "@/lib/data/workspace-context";
import { WorkspaceGate } from "@/components/workspace-gate";

const headingFont = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-heading", display: "swap" });
const bodyFont = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: { default: "DayBoard", template: "%s · DayBoard" },
  description: "Studio scheduling and tasks for your studio team.",
};
export const viewport: Viewport = { themeColor: "#2F5BEA", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${headingFont.variable} ${bodyFont.variable}`}>
      <body>
        {/* Ambient light sits behind the whole app; it never covers content or catches clicks. */}
        <div className="ambient-light" aria-hidden="true" />
        <WorkspaceProvider>
          <WorkspaceGate>
            <AssignProvider>
              {children}
              <AssignPanel />
            </AssignProvider>
          </WorkspaceGate>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
