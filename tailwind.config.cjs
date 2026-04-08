/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brq: {
          bg: "var(--brq-bg)",
          border: "var(--brq-border)",
          card: "var(--brq-card)",
          text: "var(--brq-text)",
          green: "var(--brq-green)",
          orange: "var(--brq-orange)",
          blue: "var(--brq-blue)",
          purple: "var(--brq-purple)",
          black: "var(--brq-black)",
        },
      },
    },
  },
  plugins: [],
};
