# Vix for VS Code

The official extension for the Vix C++ Toolchain. Use it to create, build, run, test, format and manage native Vix projects from VS Code. It uses your installed `vix` command; it does not install a compiler, replace C++ editor support or change IntelliSense settings.

![Official Vix fox logo](icons/vix.png)

## Requirements

Install a compatible Vix Toolchain and a C++ compiler. The extension checks `vix --version` when you invoke a command. Set **Vix: Executable Path** (`vix.executablePath`) if `vix` is not on the VS Code process `PATH` or you want a specific installation. The path may contain spaces.

Workspace Trust is required before the extension executes Toolchain commands. Opening a project never runs `vix install`, `vix update` or `vix publish` automatically. The extension makes no hidden network requests and stores no Registry credentials.

## Commands

Open a `vix.toml`, `vix.package.toml` or C++ source file, then use the Command Palette. An active file selects its closest enclosing native project. With no active project, the extension lets you select among open project roots. Build and Run can also use a standalone `.cpp`, `.cc`, `.cxx` or `.c++` file.

| Command | Vix operation |
| --- | --- |
| Vix: New Project | `vix new <path>` |
| Vix: Initialize Project | `vix init` in the selected folder |
| Vix: Build | `vix build` or `vix build <source>` |
| Vix: Run | `vix run` or `vix run <source>` |
| Vix: Test | `vix test` |
| Vix: Dev | `vix dev` |
| Vix: Format | `vix fmt` or `vix fmt <source>` |
| Vix: Show Version | `vix --version` |
| Vix: Add Package | `vix add <publisher/package>` or `vix add <git-url>` |
| Vix: Remove Package | `vix remove <declared-root-package>` |
| Vix: Install Packages | `vix install` |
| Vix: Update Packages | `vix update` |
| Vix: Publish Package | `vix publish` |

Run, Dev, Test, Format and package commands run in native VS Code task terminals with the selected project's working directory. The terminal supports program input, Ctrl+C, Vix's browser-assisted publication, and the complete CLI output. Build streams to the Vix Build output channel so project-relative diagnostic paths can be resolved against the selected native project, including nested projects. Build can be cancelled from VS Code's progress notification. Paths and arguments are passed as separate process tokens. Package resolution, manifest transactions, credentials, signature verification and lockfiles remain Vix CLI responsibilities. `vix publish` is invoked only by explicit command and requires `vix.package.toml`.

**Build** reads Vix's rendered diagnostic locations to show source errors and warnings with their code, line and column in the Problems panel. Full compiler notes and diagnostics without source locations remain visible in the Build output channel. This parser does not reinterpret diagnostic meanings or guess missing source locations. Existing C++ and clangd diagnostics are unaffected. Blank `vix.toml` and `vix.package.toml` files offer minimal completion snippets; the CLI validates manifests.

For Toolchain and manifest details, see [Vix documentation](https://vixcpp.com/docs) and `vix help <command>`.

## Projects and limitations

The extension discovers native projects from actual `vix.toml` files, and recognizes `vix.package.toml` for publication. It examines the selected file's ancestors and open project roots. It does not crawl package caches or large directory trees on activation. Open a file in a deeply nested project to select that project directly. When several open projects are possible, choose one explicitly.

Linux desktop VS Code is the qualified development environment. Windows, macOS, remote and web extension hosts have not been qualified. Build diagnostics use the CLI's human-readable format. Compiler notes with reliable coordinates appear as related Problems information; other notes and unusual multi-location cases remain in the Build output channel. No automatic C++ IntelliSense provider or compilation database is added: existing C++ editor integration remains in control.

## Migration from Vix++ 0.1.x

Version 0.2.0 keeps the Marketplace identity `vixcpp.vixpp-vscode` so existing installations can receive a future update. The historical `.vix` language, `source.vix` grammar, Vix++ snippets, `vixpp.*` commands and Vix++ executable/generated-directory settings are removed. This extension works with C++ and Vix manifests. It does not edit existing user settings or project files during migration.

This repository retains its MIT license. The official logo is derived from the owner-provided Vix asset without changing the original.
