const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

async function task(command, uri, expectedStatus, extensionCommand = command) {
  let observed;
  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${command}`)), 90000);
    const started = vscode.tasks.onDidStartTask(event => {
      if (event.execution.task.definition.type !== 'vix' || event.execution.task.definition.command !== command) return;
      observed = event.execution.task;
    });
    const ended = vscode.tasks.onDidEndTaskProcess(event => {
      if (event.execution.task.definition.type !== 'vix' || event.execution.task.definition.command !== command) return;
      clearTimeout(timer); started.dispose(); ended.dispose(); resolve(event.exitCode);
    });
  });
  await vscode.commands.executeCommand(`vix.${extensionCommand}`, uri);
  const status = await done;
  assert.equal(status, expectedStatus, `${command} status`);
  assert.ok(observed, `${command} task started`);
  assert.ok(observed.execution instanceof vscode.ProcessExecution, `${command} uses a process task`);
  assert.equal(observed.execution.process, process.env.VIX_EXTENSION_TEST_CLI || 'vix');
  assert.equal(observed.execution.options.cwd, path.dirname(uri.fsPath));
  return observed;
}

async function runChecks() {
  const extension = vscode.extensions.getExtension('vixcpp.vixpp-vscode');
  assert.ok(extension, 'development extension loaded');
  await extension.activate();
  const blank = path.join(process.env.VIX_EXTENSION_TEST_PROJECT, 'blank', 'vix.package.toml');
  fs.mkdirSync(path.dirname(blank), {recursive: true});
  fs.writeFileSync(blank, '');
  await vscode.workspace.openTextDocument(vscode.Uri.file(blank));
  const completions = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider',
    vscode.Uri.file(blank), new vscode.Position(0, 0));
  assert.ok(completions.items.some(item => item.label === 'Vix package manifest'), 'manifest completion available');
  const commands = await vscode.commands.getCommands(true);
  for (const name of ['vix.newProject','vix.initProject','vix.build','vix.run','vix.test','vix.dev','vix.format','vix.showVersion','vix.add','vix.remove','vix.install','vix.update','vix.publish'])
    assert.ok(commands.includes(name), `${name} registered`);
  assert.ok(vscode.workspace.isTrusted, 'isolated fixture workspace trusted');
  const root = process.env.VIX_EXTENSION_TEST_PROJECT;
  assert.ok(root && fs.existsSync(path.join(root, 'vix.toml')));
  const manifest = vscode.Uri.file(path.join(root, 'vix.toml'));
  await vscode.commands.executeCommand('vix.build', manifest);
  await task('run', manifest, 0);
  await task('test', manifest, 0);
  await task('install', manifest, 0);
  await task('update', manifest, 0);
  await task('fmt', manifest, 0, 'format');
  await vscode.commands.executeCommand('vix.showVersion');
  let devExecution;
  const devStarted = new Promise(resolve => {
    const listener = vscode.tasks.onDidStartTask(event => {
      if (event.execution.task.definition.type !== 'vix' || event.execution.task.definition.command !== 'dev') return;
      listener.dispose(); devExecution = event.execution; resolve();
    });
  });
  const devStopped = new Promise(resolve => {
    const listener = vscode.tasks.onDidEndTaskProcess(event => {
      if (event.execution.task.definition.type !== 'vix' || event.execution.task.definition.command !== 'dev') return;
      listener.dispose(); resolve(event.exitCode);
    });
  });
  await vscode.commands.executeCommand('vix.dev', manifest);
  await Promise.race([devStarted, new Promise((_, reject) => setTimeout(() => reject(new Error('Dev did not start')), 15000))]);
  assert.ok(devExecution.task.isBackground, 'Dev uses a background task');
  await new Promise(resolve => setTimeout(resolve, 500));
  devExecution.terminate();
  await Promise.race([devStopped, new Promise((_, reject) => setTimeout(() => reject(new Error('Dev did not retire')), 15000))]);
  const source = path.join(root, 'src/main.cpp');
  const original = fs.readFileSync(source, 'utf8');
  try {
    fs.writeFileSync(source, 'int main() { return unknown_name; }\n');
    await vscode.commands.executeCommand('vix.build', manifest);
    await new Promise(resolve => setTimeout(resolve, 300));
    const findings = vscode.languages.getDiagnostics(vscode.Uri.file(source));
    assert.ok(findings.some(d => d.severity === vscode.DiagnosticSeverity.Error && /^C\d+$/.test(String(d.code))),
      `Vix source diagnostic absent from Problems: ${JSON.stringify(vscode.languages.getDiagnostics())}`);
  } finally { fs.writeFileSync(source, original); }
  const nested = path.join(root, 'nested');
  const nestedManifest = vscode.Uri.file(path.join(nested, 'vix.toml'));
  await vscode.commands.executeCommand('vix.build', nestedManifest);
  const nestedSource = path.join(nested, 'src/main.cpp');
  const nestedOriginal = fs.readFileSync(nestedSource, 'utf8');
  try {
    fs.writeFileSync(nestedSource, 'int main() { return nested_unknown; }\n');
    await vscode.commands.executeCommand('vix.build', nestedManifest);
    await new Promise(resolve => setTimeout(resolve, 300));
    const findings = vscode.languages.getDiagnostics(vscode.Uri.file(nestedSource));
    assert.ok(findings.some(d => d.severity === vscode.DiagnosticSeverity.Error && /^C\d+$/.test(String(d.code))),
      `Nested Vix source diagnostic absent from Problems: ${JSON.stringify(vscode.languages.getDiagnostics())}`);
  } finally { fs.writeFileSync(nestedSource, nestedOriginal); }
  const standalone = path.join(path.dirname(root), 'standalone with spaces', 'main.cpp');
  fs.mkdirSync(path.dirname(standalone), {recursive: true});
  fs.writeFileSync(standalone, '#include <iostream>\nint main() { std::cout << "STANDALONE_OK\\n"; }\n');
  fs.rmSync(path.join(path.dirname(standalone), 'main'), {force: true});
  const standaloneUri = vscode.Uri.file(standalone);
  await vscode.commands.executeCommand('vix.build', standaloneUri);
  assert.ok(fs.existsSync(path.join(path.dirname(standalone), 'main')), 'standalone Build published executable');
  await task('run', standaloneUri, 0);
  const interactive = path.join(path.dirname(standalone), 'input.cpp');
  fs.writeFileSync(interactive, '#include <iostream>\n#include <string>\nint main() { std::string value; std::getline(std::cin, value); return value == "PING" ? 0 : 3; }\n');
  let interactiveExecution;
  const interactiveStarted = new Promise(resolve => {
    const listener = vscode.tasks.onDidStartTask(event => {
      if (event.execution.task.definition.type !== 'vix' || event.execution.task.definition.command !== 'run') return;
      if (!event.execution.task.name.includes('input.cpp')) return;
      listener.dispose(); interactiveExecution = event.execution; resolve();
    });
  });
  const interactiveStopped = new Promise(resolve => {
    const listener = vscode.tasks.onDidEndTaskProcess(event => {
      if (event.execution.task.definition.type !== 'vix' || event.execution.task.definition.command !== 'run') return;
      if (!event.execution.task.name.includes('input.cpp')) return;
      listener.dispose(); resolve(event.exitCode);
    });
  });
  await vscode.commands.executeCommand('vix.run', vscode.Uri.file(interactive));
  await Promise.race([interactiveStarted, new Promise((_, reject) => setTimeout(() => reject(new Error('Interactive Run did not start')), 15000))]);
  try {
    await new Promise(resolve => setTimeout(resolve, 2000));
    const terminal = vscode.window.terminals.find(item => item.name.includes('run input.cpp'));
    assert.ok(terminal, 'Run uses a visible native terminal');
    terminal.sendText('PING');
    const status = await Promise.race([interactiveStopped,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Interactive Run did not retire')), 15000))]);
    assert.equal(status, 0, 'application received terminal input');
  } finally { if (interactiveExecution) interactiveExecution.terminate(); }
  if (process.env.VIX_EXTENSION_TEST_SECOND_PROJECT) {
    assert.ok((vscode.workspace.workspaceFolders || []).length >= 2, 'multi-root workspace opened');
    const second = vscode.Uri.file(path.join(process.env.VIX_EXTENSION_TEST_SECOND_PROJECT, 'vix.toml'));
    await vscode.commands.executeCommand('vix.build', second);
    await task('run', second, 0);
  }
}

module.exports.run = async () => {
  const marker = process.env.VIX_EXTENSION_TEST_MARKER;
  try {
    await runChecks();
    if (marker) fs.writeFileSync(marker, 'PASS\n');
  } catch (error) {
    if (marker) fs.writeFileSync(marker, `FAIL: ${error.stack || error}\n`);
    throw error;
  }
};
