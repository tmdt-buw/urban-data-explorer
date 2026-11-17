export type ImportSource = File;

export function importLayerName(filename: string): string {
  return filename.replace(/(?:\.json\.gz|\.[^.]+)$/i, "").slice(0, 120);
}

export async function readImportFile(file: File): Promise<ImportSource> {
  if (!file.size) throw new Error("file-empty");
  if (!/\.(csv|json|geojson|json\.gz)$/i.test(file.name)) throw new Error("file-format");
  // Keep the native File: no full text, ArrayBuffer or Base64 copy in the UI.
  return file;
}

export function importBody(file: ImportSource, options: Record<string, string | string[] | boolean>): Blob {
  const metadata = JSON.stringify({ filename: file.name, options }) + "\n";
  return new Blob([metadata, file], { type: "application/octet-stream" });
}
