import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./features/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F7F8FA",
        surface: "#FFFFFF",
        border: "#E3E6EB",
        ink: "#16181D",
        secondary: "#5B6270",
        primary: "#2F5BEA",
        free: { fg: "#0F7047", bg: "#E7F6EE" },
        warn: { fg: "#8A5A00", bg: "#FFF3D6" },
        overdue: { fg: "#B42318", bg: "#FDECEA" },
      },
      fontFamily: { sans: ["Figtree", "system-ui", "sans-serif"] },
      borderRadius: { card: "12px" },
      boxShadow: { soft: "0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.06)" },
    },
  },
  plugins: [],
};
export default config;
