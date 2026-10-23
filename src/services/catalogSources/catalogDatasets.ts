import type {SourceFile} from './types';
import type {StationKind} from '../../types/catalogStation';
import {validCatalogStations} from './stationPresence';

export type CatalogDatasetStatus = SourceFile['status'] | 'partial';
export type CatalogDataset = {
  id: string;
  file: SourceFile;
  files: SourceFile[];
  status: CatalogDatasetStatus;
};

export function isCurrentFile(file: SourceFile): boolean {
  return file.url === file.source.sourceUrl;
}

export function sourceFileUrl(file: SourceFile): string {
  return isCurrentFile(file) ? file.source.downloadUrl || file.url : file.url;
}

function datasetStatus(files: SourceFile[]): CatalogDatasetStatus {
  if (!files.length || files.some(file => file.status === 'loading')) return 'loading';
  const loaded = files.filter(file => file.status === 'loaded').length;
  if (loaded === files.length) return 'loaded';
  if (loaded > 0) return 'partial';
  if (files.some(file => file.status === 'invalid')) return 'invalid';
  if (files.some(file => file.status === 'unavailable')) return 'unavailable';
  return 'archive';
}

/** Group by the catalog's Dataset IRI, including its fragment, not its title or file URL. */
export function groupCatalogDatasets(files: SourceFile[]): CatalogDataset[] {
  const groups = new Map<string, SourceFile[]>();
  for (const file of files) {
    const id = file.source.catalogUrl || file.source.recordUrl || file.source.id;
    const group = groups.get(id);
    if (group) group.push(file);
    else groups.set(id, [file]);
  }
  return Array.from(groups, ([id, entries]) => {
    const ordered = [...entries].sort((a, b) =>
      Number(isCurrentFile(b)) - Number(isCurrentFile(a)) || b.url.localeCompare(a.url) || a.id.localeCompare(b.id));
    const current = ordered.filter(isCurrentFile);
    return {
      id,
      file: current.find(file => file.status === 'loaded') || current[0] || ordered[0],
      files: ordered,
      // Reading a historical interval must not change current dataset availability.
      status: datasetStatus(current),
    };
  });
}

/** Keep the files of sources with stations in the selected map category.
 * Availability does not affect this filter: stations without readings remain on the map.
 */
export function catalogFilesForStationKind(files: SourceFile[], kind: StationKind): SourceFile[] {
  const included = new Map<string, boolean>();
  return files.filter(file => {
    if (!included.has(file.source.id))
      included.set(file.source.id, validCatalogStations(file.source).some(station => station.kind === kind));
    return included.get(file.source.id);
  });
}
