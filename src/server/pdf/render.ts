import "server-only";
import { chromium } from "playwright-core";

// Server-side PDF (ADR-033): a headless browser opens one of our own print pages AS THE USER
// (their session cookie, nothing else) and prints it — the same output as Ctrl+P → Save as PDF.
// Only our local address is ever opened. CSP is bypassed for this trusted page only because the
// production policy upgrades http subresources to https, which 127.0.0.1 does not serve.
// ponytail: one render at a time and a fresh browser per PDF; keep a warm browser if this is slow.

let queue: Promise<unknown> = Promise.resolve();

export function renderPdf(opts: {
  url: string;
  cookie: string;
  channel: string;
  expectPath: string;
}): Promise<Buffer> {
  const run = queue.then(async () => {
    const browser = await chromium.launch({ channel: opts.channel });
    try {
      const context = await browser.newContext({
        bypassCSP: true,
        extraHTTPHeaders: { cookie: opts.cookie },
      });
      const page = await context.newPage();
      const res = await page.goto(opts.url, { waitUntil: "networkidle", timeout: 90_000 });
      // An expired session lands on the login page: never hand that out as the document.
      if (!res?.ok() || !new URL(page.url()).pathname.endsWith(opts.expectPath))
        throw new Error(`PDF render failed (${res?.status() ?? "no response"})`);
      return await page.pdf({ preferCSSPageSize: true, printBackground: true });
    } finally {
      await browser.close();
    }
  });
  queue = run.catch(() => undefined);
  return run;
}
