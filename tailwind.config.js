/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#14213d",
        mint: "#0f766e",
        line: "#d8dee9",
      },
      boxShadow: {
        soft: "0 14px 34px rgba(20, 33, 61, 0.08)",
      },
    },
  },
  plugins: [],
};
