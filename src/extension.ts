import * as path from 'path';
import {ChildProcess, spawn} from 'child_process';
import * as vscode from 'vscode';
import {Context, contextForPath, declaredRootPackages, isCppSource} from './projects';
import {verifyToolchain} from './toolchain';
import {DiagnosticLines} from './diagnostics';

type ProjectCommand = 'build' | 'run' | 'test' | 'dev' | 'fmt' | 'add' | 'remove' | 'install' | 'update' | 'publish';
let buildOutput: vscode.OutputChannel;
let buildDiagnostics: vscode.DiagnosticCollection;
const activeBuilds = new Set<ChildProcess>();
const activeTasks = new Set<vscode.TaskExecution>();

function executable(): string {
  return vscode.workspace.getConfiguration('vix').get<string>('executablePath', 'vix').trim() || 'vix';
}

function requireTrust(): boolean {
  if (vscode.workspace.isTrusted) return true;
  void vscode.window.showWarningMessage('Trust this workspace before running Vix commands.');
  return false;
}

async function readyExecutable(): Promise<string | undefined> {
  if (!requireTrust()) return undefined;
  const selected = executable();
  try { await verifyToolchain(selected); return selected; }
  catch (error) {
    void vscode.window.showErrorMessage(`Vix is unavailable at ${selected}: ${String(error)}. Set vix.executablePath or install Vix.`);
    return undefined;
  }
}

function scopeFor(root: string): vscode.WorkspaceFolder | vscode.TaskScope {
  return vscode.workspace.getWorkspaceFolder(vscode.Uri.file(root)) ??
    (vscode.workspace.workspaceFolders?.length ? vscode.TaskScope.Workspace : vscode.TaskScope.Global);
}

async function runTask(command: string, args: string[], cwd: string, title: string,
                       background = false): Promise<void> {
  const binary = await readyExecutable();
  if (!binary) return;
  const task = new vscode.Task(
    {type: 'vix', command, cwd},
    scopeFor(cwd), title.replace(/^Vix: /, ''), 'Vix',
    new vscode.ProcessExecution(binary, [command, ...args], {cwd}));
  task.isBackground = background;
  task.presentationOptions = {reveal: vscode.TaskRevealKind.Always,
    panel: vscode.TaskPanelKind.Dedicated, clear: false, focus: false};
  activeTasks.add(await vscode.tasks.executeTask(task));
}

async function runBuild(args: string[], cwd: string): Promise<void> {
  const binary = await readyExecutable();
  if (!binary) return;
  buildDiagnostics.clear();
  buildOutput.clear();
  buildOutput.show(true);
  await vscode.window.withProgress({location: vscode.ProgressLocation.Notification,
    title: `Vix: Build ${path.basename(cwd)}`, cancellable: true}, (_progress, token) =>
    new Promise<void>((resolve, reject) => {
      const child = spawn(binary, ['build', ...args], {cwd, shell: false});
      activeBuilds.add(child);
      const out = new DiagnosticLines(cwd), err = new DiagnosticLines(cwd);
      function forwardLines() {
        let pending = '';
        return {
          write(text: string) {
            pending += text;
            let end: number;
            while ((end = pending.indexOf('\n')) >= 0) {
              buildOutput.appendLine(pending.slice(0, end).replace(/\r$/, ''));
              pending = pending.slice(end + 1);
            }
            if (pending.length > 65536) { buildOutput.append(pending); pending = ''; }
          },
          finish() { if (pending) buildOutput.appendLine(pending); pending = ''; },
        };
      }
      const stdoutLines = forwardLines(), stderrLines = forwardLines();
      child.stdout?.on('data', (chunk: Buffer) => { const text = chunk.toString(); stdoutLines.write(text); out.feed(text); });
      child.stderr?.on('data', (chunk: Buffer) => { const text = chunk.toString(); stderrLines.write(text); err.feed(text); });
      const cancellation = token.onCancellationRequested(() => child.kill('SIGINT'));
      let settled = false;
      child.once('error', error => {
        if (settled) return;
        settled = true; activeBuilds.delete(child); cancellation.dispose(); reject(error);
      });
      child.once('close', () => {
        if (settled) return;
        settled = true; activeBuilds.delete(child); cancellation.dispose();
        stdoutLines.finish(); stderrLines.finish();
        const byFile = new Map<string, vscode.Diagnostic[]>();
        for (const finding of [...out.finish(), ...err.finish()]) {
          const location = new vscode.Position(finding.line - 1, finding.column - 1);
          const diagnostic = new vscode.Diagnostic(new vscode.Range(location, location),
            finding.message, finding.severity === 'error' ?
              vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning);
          diagnostic.code = finding.code;
          diagnostic.source = 'Vix';
          diagnostic.relatedInformation = finding.related.map(related => {
            const point = new vscode.Position(related.line - 1, related.column - 1);
            return new vscode.DiagnosticRelatedInformation(
              new vscode.Location(vscode.Uri.file(related.file), new vscode.Range(point, point)),
              related.message);
          });
          byFile.set(finding.file, [...(byFile.get(finding.file) ?? []), diagnostic]);
        }
        for (const [file, entries] of byFile) buildDiagnostics.set(vscode.Uri.file(file), entries);
        resolve();
      });
    }));
}

function selectedUri(explicit?: vscode.Uri): vscode.Uri | undefined {
  if (explicit) return explicit.scheme === 'file' ? explicit : undefined;
  return vscode.window.activeTextEditor?.document.uri;
}

async function saveSelected(uri?: vscode.Uri): Promise<boolean> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || !uri || editor.document.uri.toString() !== uri.toString() || !editor.document.isDirty) return true;
  if (await editor.document.save()) return true;
  void vscode.window.showErrorMessage('Save the source file before running Vix.');
  return false;
}

function contextAt(uri: vscode.Uri): Context | undefined {
  const folder = vscode.workspace.getWorkspaceFolder(uri);
  return contextForPath(uri.fsPath, folder?.uri.fsPath);
}

async function projectChoices(): Promise<Context[]> {
  const roots = new Map<string, Context>();
  const candidates: vscode.Uri[] = [
    ...(vscode.workspace.workspaceFolders ?? []).map(folder => folder.uri),
    ...vscode.workspace.textDocuments.filter(doc => doc.uri.scheme === 'file').map(doc => doc.uri),
  ];
  for (const uri of candidates) {
    const context = contextAt(uri);
    if (context?.kind === 'project') roots.set(context.root, context);
  }
  return [...roots.values()].sort((a, b) => a.root.localeCompare(b.root));
}

async function selectContext(command: ProjectCommand, explicit?: vscode.Uri): Promise<Context | undefined> {
  if (explicit && explicit.scheme !== 'file') {
    void vscode.window.showInformationMessage('Vix commands require a local file or project.');
    return undefined;
  }
  const uri = selectedUri(explicit);
  if (uri && !await saveSelected(uri)) return undefined;
  const selected = uri && contextAt(uri);
  const sourceAllowed = command === 'build' || command === 'run' || command === 'fmt';
  if (selected?.kind === 'project' || (selected?.kind === 'source' && sourceAllowed)) return selected;
  const choices = await projectChoices();
  if (choices.length === 1) return choices[0];
  if (choices.length > 1) {
    const item = await vscode.window.showQuickPick(choices.map(context => ({
      label: path.basename(context.root), description: context.root, context,
    })), {placeHolder: `Select the Vix project for ${command}`});
    return item?.context;
  }
  void vscode.window.showInformationMessage('Open a Vix project manifest or a C++ source file first.');
  return undefined;
}

async function workspaceDirectory(): Promise<string | undefined> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (folders.length === 1) return folders[0].uri.fsPath;
  if (folders.length > 1) {
    const item = await vscode.window.showQuickPick(folders.map(folder => ({
      label: folder.name, description: folder.uri.fsPath, folder,
    })), {placeHolder: 'Select a workspace folder'});
    return item?.folder.uri.fsPath;
  }
  const selection = await vscode.window.showOpenDialog({canSelectFiles: false,
    canSelectFolders: true, canSelectMany: false, openLabel: 'Select directory'});
  return selection?.[0]?.fsPath;
}

async function projectOperation(command: ProjectCommand, explicit?: vscode.Uri): Promise<void> {
  const context = await selectContext(command, explicit);
  if (!context) return;
  if (context.kind === 'source') {
    if (!context.source) return;
    if (command === 'build') await runBuild([context.source], context.root);
    else await runTask(command, [context.source], context.root,
      `Vix: ${command} ${path.basename(context.source)}`);
    return;
  }
  if (command === 'publish' && !context.packageManifest) {
    void vscode.window.showErrorMessage('This project has no vix.package.toml to publish.');
    return;
  }
  if (command === 'add') {
    const identity = await vscode.window.showInputBox({prompt: 'Registry publisher/package or Git URL to add',
      ignoreFocusOut: true});
    if (!identity?.trim()) return;
    const args = [identity.trim()];
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(identity.trim())) {
      const revision = await vscode.window.showInputBox({prompt: 'Git revision (optional)', ignoreFocusOut: true});
      if (revision === undefined) return;
      if (revision?.trim()) args.push(revision.trim());
    } else {
      const requirement = await vscode.window.showInputBox({
        prompt: 'Optional version requirement: exact=1.2.3 or compatible=1.2.3', ignoreFocusOut: true,
        validateInput: value => value && !/^(exact|compatible)=\S+$/.test(value) ?
          'Use exact=<version> or compatible=<version>.' : undefined,
      });
      if (requirement === undefined) return;
      if (requirement) args.push('--version', requirement);
      const registry = await vscode.window.showInputBox({
        prompt: 'Registry ID (leave empty for the default vix Registry)', ignoreFocusOut: true,
      });
      if (registry === undefined) return;
      if (registry.trim()) args.push('--registry', registry.trim());
    }
    await runTask(command, args, context.root, `Vix: add ${identity}`);
    return;
  }
  if (command === 'remove') {
    let options: Array<{label: string; argument: string; registry?: string}> = [];
    try { options = declaredRootPackages(path.join(context.root, 'vix.toml')); } catch { /* CLI remains the authority */ }
    let identity: string | undefined;
    let registry: string | undefined;
    if (options.length) {
      const selected = await vscode.window.showQuickPick(options, {placeHolder: 'Select a declared root dependency'});
      identity = selected?.argument;
      registry = selected?.registry;
    } else {
      identity = await vscode.window.showInputBox({prompt: 'Declared Registry package or Git URL to remove'});
    }
    if (!identity) return;
    await runTask(command, [identity, ...(registry ? ['--registry', registry] : [])],
      context.root, `Vix: remove ${identity}`);
    return;
  }
  const chosen = selectedUri(explicit);
  const args = command === 'fmt' && uriIsCpp(chosen) ? [chosen!.fsPath] : [];
  if (command === 'build') await runBuild(args, context.root);
  else await runTask(command, args, context.root,
    `Vix: ${command} ${path.basename(context.root)}`, command === 'dev');
}

function uriIsCpp(uri?: vscode.Uri): boolean { return !!uri && uri.scheme === 'file' && isCppSource(uri.fsPath); }

function register(context: vscode.ExtensionContext, name: string, action: (uri?: vscode.Uri) => Promise<void>): void {
  context.subscriptions.push(vscode.commands.registerCommand(name, async (uri?: vscode.Uri) => {
    try { await action(uri); }
    catch (error) { void vscode.window.showErrorMessage(`Vix ${name}: ${String(error)}`); }
  }));
}

export function activate(context: vscode.ExtensionContext): void {
  buildOutput = vscode.window.createOutputChannel('Vix Build');
  buildDiagnostics = vscode.languages.createDiagnosticCollection('vix');
  context.subscriptions.push(buildOutput, buildDiagnostics);
  context.subscriptions.push(new vscode.Disposable(() => {
    for (const child of activeBuilds) child.kill('SIGINT');
    activeBuilds.clear();
    for (const execution of activeTasks) execution.terminate();
    activeTasks.clear();
  }));
  context.subscriptions.push(vscode.tasks.onDidEndTask(event => activeTasks.delete(event.execution)));
  context.subscriptions.push(vscode.tasks.registerTaskProvider('vix', {
    provideTasks: () => [],
    resolveTask: task => task,
  }));
  context.subscriptions.push(vscode.languages.registerCompletionItemProvider([
    {scheme: 'file', pattern: '**/vix.toml'},
    {scheme: 'file', pattern: '**/vix.package.toml'},
  ], {provideCompletionItems: document => {
    if (document.getText().trim()) return [];
    const pkg = path.basename(document.uri.fsPath) === 'vix.package.toml';
    const item = new vscode.CompletionItem(pkg ? 'Vix package manifest' : 'Vix project manifest',
      vscode.CompletionItemKind.Snippet);
    item.insertText = new vscode.SnippetString(pkg ?
      'format = 1\n\n[package]\nsource = "git"\n\n[integration]\ntype = "native-vix"\ninclude-roots = ["include"]\n\n[[exports]]\nname = "${1:core}"\nproject-target = "${2:core}"\n' :
      'format = 1\n\n[project]\nname = "${1:app}"\ncxx-standard = "c++20"\n\n[[targets]]\nname = "${1:app}"\nkind = "executable"\nsources = ["src/main.cpp"]\n');
    return [item];
  }}));
  register(context, 'vix.showVersion', async () => {
    const binary = await readyExecutable();
    if (binary) void vscode.window.showInformationMessage(await verifyToolchain(binary));
  });
  register(context, 'vix.newProject', async () => {
    if (!requireTrust()) return;
    const cwd = await workspaceDirectory();
    if (!cwd) return;
    const destination = await vscode.window.showInputBox({prompt: 'New project directory name or path',
      validateInput: value => value.trim() ? undefined : 'Enter a project path.'});
    if (destination) await runTask('new', [destination], cwd, 'Vix: new project');
  });
  register(context, 'vix.initProject', async () => {
    if (!requireTrust()) return;
    const cwd = await workspaceDirectory();
    if (cwd) await runTask('init', [], cwd, `Vix: initialize ${path.basename(cwd)}`);
  });
  for (const [name, command] of [
    ['vix.build', 'build'], ['vix.run', 'run'], ['vix.test', 'test'],
    ['vix.dev', 'dev'], ['vix.format', 'fmt'], ['vix.add', 'add'],
    ['vix.remove', 'remove'], ['vix.install', 'install'],
    ['vix.update', 'update'], ['vix.publish', 'publish'],
  ] as const) register(context, name, uri => projectOperation(command, uri));
}

export function deactivate(): void { /* VS Code owns and disposes registered tasks and commands. */ }
