import {spawn} from 'child_process';

export function verifyToolchain(executable: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ['--version'], {shell: false, stdio: ['ignore', 'pipe', 'pipe']});
    let output = '';
    let settled = false;
    const timer = setTimeout(() => { child.kill(); finish(new Error('Vix version check timed out')); }, 5000);
    function finish(error?: Error): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else if (/^vix\s+\S+/m.test(output)) resolve(output.trim());
      else reject(new Error('The executable did not return a supported Vix version'));
    }
    child.stdout?.on('data', (chunk: Buffer) => { output = (output + chunk.toString()).slice(0, 2048); });
    child.on('error', (error: Error) => finish(error));
    child.on('close', (status: number | null) => finish(status === 0 ? undefined : new Error(`Vix version check exited with status ${status}`)));
  });
}
