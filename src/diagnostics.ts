import * as path from 'path';

export type Related = {file: string; line: number; column: number; message: string};
export type Finding = {file: string; line: number; column: number; severity: 'error' | 'warning'; code: string; message: string; related: Related[]};

/** Reads Vix's rendered location structure; it does not classify the compiler message. */
export class DiagnosticLines {
  private pending = '';
  private header?: Pick<Finding, 'severity' | 'code' | 'message'>;
  private lastFinding?: Finding;
  private relatedMessage?: string;
  readonly findings: Finding[] = [];

  constructor(private readonly cwd: string) {}

  feed(chunk: string): void {
    this.pending += chunk;
    while (true) {
      const end = this.pending.indexOf('\n');
      if (end < 0) break;
      const line = this.pending.slice(0, end).replace(/\r$/, '');
      this.pending = this.pending.slice(end + 1);
      this.line(line);
    }
    if (this.pending.length > 65536) this.pending = ''; // Keep malformed tool output bounded.
  }

  finish(): Finding[] {
    if (this.pending) this.line(this.pending.replace(/\r$/, ''));
    this.pending = '';
    return this.findings;
  }

  private line(text: string): void {
    const header = /^(error|warning)\[([A-Z][0-9]+)\]:\s*(.+)$/.exec(text);
    if (header) {
      this.header = {severity: header[1] as 'error' | 'warning', code: header[2], message: header[3]};
      this.lastFinding = undefined;
      this.relatedMessage = undefined;
      return;
    }
    const location = /^\s*-->\s+(.+):(\d+):(\d+)\s*$/.exec(text);
    if (location) {
      const line = Number(location[2]), column = Number(location[3]);
      if (line > 0 && column > 0 && Number.isSafeInteger(line) && Number.isSafeInteger(column)) {
        if (this.header) {
          this.lastFinding = {...this.header, file: path.resolve(this.cwd, location[1]), line, column, related: []};
          this.findings.push(this.lastFinding);
        } else if (this.lastFinding && this.relatedMessage) {
          this.lastFinding.related.push({file: path.resolve(this.cwd, location[1]), line, column,
            message: this.relatedMessage});
        }
      }
      this.header = undefined;
      this.relatedMessage = undefined;
      return;
    }
    if (this.header) { this.header = undefined; this.lastFinding = undefined; return; }
    const note = /^\s*=\s*(?:note|related(?: \([^)]*\))?):\s*(.+)$/.exec(text);
    this.relatedMessage = note?.[1];
  }
}
