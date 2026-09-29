// Prints every questionnaire HTML in this folder to an A4 PDF (Chromium from Playwright).
// Usage: node print-all.cjs <project-dir> <out-dir>
const fs = require("fs");
const path = require("path");
const { chromium } = require(path.resolve(process.argv[2], "node_modules/@playwright/test"));
const out = process.argv[3];
const FOOT = {
  en: "Ciao Berto · Business data questionnaire · Page",
  sq: "Ciao Berto · Pyetësor për të dhënat e biznesit · Faqe",
};

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const f of fs.readdirSync(__dirname).filter((n) => n.endsWith(".html"))) {
    const lang = f.endsWith("-sq.html") ? "sq" : "en";
    await page.goto("file:///" + path.join(__dirname, f).replace(/\\/g, "/"));
    await page.pdf({
      path: path.join(out, f.replace(/\.html$/, ".raw.pdf")),
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `<div style="font-family:Segoe UI,Arial;font-size:7.5pt;color:#7a7166;width:100%;text-align:center;">${FOOT[lang]} <span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
      margin: { top: "16mm", bottom: "18mm", left: "15mm", right: "15mm" },
    });
  }
  await browser.close();
  console.log("printed");
})();
