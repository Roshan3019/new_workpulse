import type { Config } from "tailwindcss";

/**
 * Design tokens for the premium UI pass (skills/premium-ui/SKILL.md).
 * One type scale (four sizes), one spacing scale (8-point), glass only on floating layers.
 * The root font size is 16px (globals.css), so 1 step = 4px: 1 → 4, 2 → 8, 4 → 16, 6 → 24, 8 → 32, 12 → 48, 16 → 64.
 */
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
      // Type scale: exactly four sizes. title 28/36, heading 20/28, body 16/24, caption 13/16.
      // Inter ships 400/500/600, so 500 is available as a quiet middle weight; headings use 600 and 700.
      fontSize: {
        caption: ["13px", { lineHeight: "16px" }], // labels, times, metadata
        body: ["16px", { lineHeight: "24px" }], // text, rows, inputs, buttons
        heading: ["20px", { lineHeight: "28px", fontWeight: "600" }], // sections, drawer titles
        title: ["28px", { lineHeight: "36px", fontWeight: "700" }], // page title, one per page
        // Legacy aliases point at the same four sizes, so screens not yet migrated stay on the scale
        // (14px/12px defaults would break the floor and the four-size rule). Steps 3-4 rename them.
        xs: ["13px", { lineHeight: "16px" }],
        sm: ["16px", { lineHeight: "24px" }],
        base: ["16px", { lineHeight: "24px" }],
        lg: ["20px", { lineHeight: "28px" }],
        xl: ["20px", { lineHeight: "28px" }],
        "2xl": ["28px", { lineHeight: "36px", fontWeight: "700" }],
      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        heading: ["var(--font-heading)", "var(--font-body)", "system-ui", "sans-serif"],
      },
      // Spacing: no overrides needed. With a 16px root, Tailwind's scale is 4px per step:
      // 1 = 4px, 2 = 8px, 4 = 16px, 6 = 24px, 8 = 32px, 12 = 48px, 16 = 64px. Code uses only those.
      // One radius for controls (8px) and one for panels (12px).
      borderRadius: { card: "8px", control: "8px", panel: "12px" },
      // Floating layers only: one soft shadow, used with the glass surfaces.
      boxShadow: {
        float: "0 8px 24px rgba(16,24,40,0.12)",
        layer: "0 2px 8px rgba(16,24,40,0.06)",
        glass: "0 8px 32px rgba(16,24,40,0.08)",
      },
      // Control heights: 40 desktop / 48 phone.
      height: {
        control: "40px",
        "control-lg": "48px",
      },
      minHeight: {
        control: "40px",
        "control-lg": "48px",
      },
    },
  },
  plugins: [],
};
export default config;
