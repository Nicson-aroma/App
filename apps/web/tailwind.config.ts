import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          ink: "#07111f",
          teal: "#0b8f8c",
          sand: "#f3e7d2",
          ember: "#ff6a3d",
        },
      },
    },
  },
  plugins: [],
};

export default config;

