// Keep the upload plus its multipart fields within the Python ingress defaults.
function requestLimit(path: string, contentType: string | null): number {
  const mib = 1024 * 1024;
  if (contentType?.split(";", 1)[0].trim().toLowerCase() === "multipart/form-data") {
    if (path === "/signalements/transcrire") return 36 * mib;
    if (path === "/signalements") return 11 * mib;
  }
  return mib;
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
