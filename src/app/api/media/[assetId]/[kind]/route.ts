import fs from "node:fs";
import { Readable } from "node:stream";
import { getRequestContext } from "@/server/auth/request-context";
import { NotFoundError } from "@/server/errors";
import { jsonError } from "@/server/http";
import { getRenditionFile } from "@/server/usecases/media/library";

// Streams a rendition (thumbnail/preview) — never an original. Authorization and visibility are
// enforced by the use case; this handler only adapts HTTP.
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
