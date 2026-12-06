const MIB = 1024 * 1024;

/** Deployment settings shared with FastAPI, expressed in bytes. */
function fileLimit(name: "HAL_PHOTO_MAX_BYTES" | "HAL_AUDIO_MAX_BYTES", defaultBytes: number): number {
  const raw = process.env[name];
  if (!raw?.trim()) return defaultBytes;
  const bytes = Number(raw);
  if (!Number.isSafeInteger(bytes) || bytes <= 0) throw new Error(`Invalid byte limit: ${name}`);
  return bytes;
}

// O32: a written source, 4 MiB at most (same value as SOURCE_MAX_BYTES on the Python server).
const SOURCE_UPLOAD_BYTES = 4 * MIB;

function requestLimit(path: string, contentType: string | null): number {
  if (contentType?.split(";", 1)[0].trim().toLowerCase() !== "multipart/form-data") return MIB;
  if (path === "/formation/sources") return MIB + SOURCE_UPLOAD_BYTES;
  if (path !== "/signalements" && path !== "/signalements/transcrire") return MIB;
  const photoBudget = MIB + fileLimit("HAL_PHOTO_MAX_BYTES", 10 * MIB);
  return path === "/signalements" ? photoBudget : photoBudget + fileLimit("HAL_AUDIO_MAX_BYTES", 25 * MIB);
}

export async function readRelayBody(request: Request, backendPath: string): Promise<ArrayBuffer | Response> {
  const limit = requestLimit(backendPath, request.headers.get("content-type"));
  const tooLarge = () => Response.json(
    { error: { code: "REQUETE_TROP_LOURDE", message: "La requête dépasse la taille autorisée." } },
    { status: 413 },
  );
  if (Number(request.headers.get("content-length")) > limit) {
    void request.body?.cancel().catch(() => {});
    return tooLarge();
  }
  const reader = request.body?.getReader();
  let bytes = new Uint8Array(0);
  let size = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const nextSize = size + value.byteLength;
        if (nextSize > limit) {
          void reader.cancel().catch(() => {});
          return tooLarge();
        }
        if (nextSize > bytes.length) {
          const grown = new Uint8Array(Math.min(limit, Math.max(nextSize, 4096, 2 * bytes.length)));
          grown.set(bytes);
          bytes = grown;
        }
        bytes.set(value, size);
        size = nextSize;
      }
    } finally {
      reader.releaseLock();
    }
  }
  return size === bytes.length ? bytes.buffer : bytes.buffer.slice(0, size);
}
