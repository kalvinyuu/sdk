import { defineConfig } from "vite"

export default defineConfig({
  build: {
    emptyOutDir: true,
    lib: {
      entry: new URL("./src/index.ts", import.meta.url).pathname,
      name: "ShopG41",
      fileName: (format) => {
        if (format === "es") return "sdk.js"
        return "sdk.umd.cjs"
      },
    },
  },
})
