import { defineConfig } from "vite";
export default defineConfig({
  base: process.env.BASE_PATH || "/",
  build: {
    outDir: "dist",
    rolldownOptions: {
      input: ["index.html", "calibrate.html"],
      output: {
        codeSplitting: {
          groups: [
            {
              name: "three-core",
              test: /three[/\\]build[/\\]three\.core\.js$/,
            },
          ],
        },
      },
    },
  },
});
