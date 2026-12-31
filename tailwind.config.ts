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
        primary: { DEFAULT: "#2F5BEA", soft: "#EAF0FF", hover: "#274FD6" },
        free: { fg: "#0F7047", bg: "#E7F6EE" },
        warn: { fg: "#8A5A00", bg: "#FFF3D6" },
        overdue: { fg: "#B42318", bg: "#FDECEA", hover: "#FBD9D5" },
      },
      // Type scale: page title 26/700, section 18/600, body 15/400, labels 13/500. Nothing below 13px.
      fontSize: {
        xs: ["13px", { lineHeight: "1.5" }], // labels, hints
        sm: ["15px", { lineHeight: "1.5" }], // body, buttons
        base: ["16px", { lineHeight: "1.5" }], // inputs (16px on mobile stops iOS zoom)
        lg: ["18px", { lineHeight: "1.25" }], // section title
        xl: ["18px", { lineHeight: "1.25" }], // section title
        "2xl": ["26px", { lineHeight: "1.25", fontWeight: "700" }], // page title
      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        heading: ["var(--font-heading)", "var(--font-body)", "system-ui", "sans-serif"],
      },
      // One radius for controls (8px) and one for panels (12px).
      borderRadius: { card: "8px", panel: "12px" },
      // Shadows only on floating panels.
      boxShadow: { float: "0 8px 24px rgba(16,24,40,0.12)" },
    },
  },
  plugins: [],
};
export default config;
