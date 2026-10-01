// HTTP Content-Encoding is already decoded by fetch. A stored application/gzip
// file is not: detect the remaining gzip bytes, not the URL or response headers.
// https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream
async function readLimited(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Weather source exceeds decoded size limit.");
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function readWeatherJson(response: Response, maxBytes = 128 * 1024 * 1024): Promise<string> {
  if (!response.body) throw new Error("Weather source has no response body.");
  let bytes = await readLimited(response.body, maxBytes);
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    bytes = await readLimited(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")), maxBytes);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
