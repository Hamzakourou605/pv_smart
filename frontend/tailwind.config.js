/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}", "./public/index.html"],
  theme: {
    extend: {
      colors: {
        navy: "#142B4A",
        brand: "#2563EB",
        cyan: { DEFAULT: "#06B6D4" },
        surface: "#F4F6FA",
        ink: "#1E293B",
        ok: "#16A34A",
        warn: "#F59E0B",
        bad: "#DC2626",
      },
      fontFamily: { sans: ["Inter", "Segoe UI", "system-ui", "-apple-system", "Roboto", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(20,43,74,.06), 0 4px 12px rgba(20,43,74,.05)" },
    },
  },
  plugins: [],
};
