import fs from "node:fs";
import { Readable } from "node:stream";
import { getRequestContext } from "@/server/auth/request-context";
import { NotFoundError } from "@/server/errors";
import { jsonError } from "@/server/http";
import { logger } from "@/server/logger";
import { getOriginalFile, getRenditionFile } from "@/server/usecases/media/library";

// Streams a rendition (thumbnail/preview), or — for owners only — the untouched original as a
// download (`/api/media/:id/original`). Authorization and visibility are enforced by the use cases;
// this handler only adapts HTTP. GET never changes anything.
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ assetId: string; kind: string }> },
) {
  const ctx = await getRequestContext();
  try {
    const { assetId, kind } = await params;
    const id = Number(assetId);
    if (!Number.isInteger(id) || id <= 0) throw new NotFoundError();
    if (kind === "original") {
      const file = getOriginalFile(ctx, id);
      logger.info("original downloaded", { requestId: ctx.requestId, assetId: id });
      const stream = Readable.toWeb(
        fs.createReadStream(file.absPath, { flags: "r" }),
      ) as ReadableStream;
      return new Response(stream, {
        headers: {
          "Content-Type": file.mime,
          "Content-Length": String(file.byteSize),
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": `attachment; filename="${file.fileName.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
        },
      });
    }
    const file = getRenditionFile(ctx, id, kind);
    if (!fs.existsSync(file.absPath)) throw new NotFoundError();
    const stream = Readable.toWeb(fs.createReadStream(file.absPath)) as ReadableStream;
    return new Response(stream, {
      headers: {
        "Content-Type": file.mime,
        "Content-Length": String(file.byteSize),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch (e) {
    return jsonError(e, ctx.requestId);
  }
}
