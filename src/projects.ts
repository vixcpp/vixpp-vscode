import * as fs from 'fs';
import * as path from 'path';

export type Context = { kind: 'project' | 'source'; root: string; source?: string; packageManifest: boolean };

const sources = new Set(['.cpp', '.cc', '.cxx', '.c++']);
export function isCppSource(file: string): boolean { return sources.has(path.extname(file).toLowerCase()); }

function exists(file: string): boolean {
  try { return fs.statSync(file).isFile(); } catch { return false; }
}

/** Walk only ancestors of the selected file. No cache or workspace tree scan. */
export function contextForPath(file: string, boundary?: string): Context | undefined {
  const selected = path.resolve(file);
  let directory = exists(selected) ? path.dirname(selected) : selected;
  const limit = boundary ? path.resolve(boundary) : path.parse(directory).root;
  if (boundary && directory !== limit && !directory.startsWith(limit + path.sep)) return undefined;
  while (true) {
    const project = exists(path.join(directory, 'vix.toml'));
    const pkg = exists(path.join(directory, 'vix.package.toml'));
    if (project || pkg) return {kind: 'project', root: directory, packageManifest: pkg};
    if (directory === limit || directory === path.dirname(directory)) break;
    directory = path.dirname(directory);
  }
  if (exists(selected) && isCppSource(selected))
    return {kind: 'source', root: path.dirname(selected), source: selected, packageManifest: false};
  return undefined;
}

/** Display choices from root manifest declarations; Vix still validates the manifest. */
export function declaredRootPackages(manifest: string): Array<{label: string; argument: string; registry?: string}> {
  const result: Array<{label: string; argument: string; registry?: string}> = [];
  let current: Record<string, string> | undefined;
  function commit(): void {
    if (!current) return;
    const item = current;
    const argument = item.source === 'git' ? item.repository :
      item.source === 'registry' && item.publisher && item.name ? `${item.publisher}/${item.name}` : undefined;
    if (argument) result.push({label: item.alias ? `${argument} (${item.alias})` : argument,
      argument, ...(item.source === 'registry' && item.registry ? {registry: item.registry} : {})});
  }
  for (const line of fs.readFileSync(manifest, 'utf8').split(/\r?\n/)) {
    if (/^\s*\[\[packages\]\]\s*(?:#.*)?$/.test(line)) { commit(); current = {}; continue; }
    if (/^\s*\[/.test(line)) { commit(); current = undefined; continue; }
    if (!current) continue;
    const entry = /^\s*(alias|source|repository|publisher|name|registry)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')\s*(?:#.*)?$/.exec(line);
    if (entry) {
      try { current[entry[1]] = entry[3] === undefined ? JSON.parse(`"${entry[2]}"`) as string : entry[3]; }
      catch { /* malformed display entry; CLI owns validation */ }
    }
  }
  commit();
  return result;
}
