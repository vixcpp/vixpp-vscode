# Vix for Visual Studio Code

[Website](https://vixcpp.com) | [Documentation](https://vixcpp.com/docs/) | [Downloads](https://vixcpp.com/downloads/) | [Registry](https://registry.vixcpp.com)

Vix is a C++ programming platform for native software development. The Vix extension for Visual Studio Code lets you work with the Vix Toolchain directly from the editor. You can create projects, build and run C++ programs, run tests, format source files, and manage package dependencies.

## Prerequisites

You'll need the following tools installed on your machine:

- [Vix](https://vixcpp.com/downloads/)
- A compatible C++ compiler

The extension uses the `vix` executable already installed on your system. It does not include a compiler or debugger.

To check whether Vix is installed, open a terminal and run:

```bash
vix --version
```

Vix has its own build engine, so you don't need CMake or Ninja to work with ordinary native Vix projects.

If you're already using the C/C++ extension or clangd for code completion, navigation, or diagnostics, you can continue using them alongside Vix.

## Getting started

Open the Command Palette (`Ctrl+Shift+P` on Linux and Windows) and select **Vix: New Project**. Choose where you want to create your project, then open the generated directory in VS Code.

If you already have a directory containing C++ source files, use **Vix: Initialize Project** instead.

Native Vix projects are configured through a `vix.toml` file. See the [manifest documentation](https://vixcpp.com/docs/toolchain/manifests/vix-toml/) for information about source files, targets, dependencies, and build configuration.

Once your project is open, use **Vix: Build** to build it or **Vix: Run** to build and execute it.

You can also run these commands from the integrated terminal:

```bash
vix build
vix run
```

## Running a C++ file

You don't need to create a project every time you want to try something in C++.

Create a file named `main.cpp`:

```cpp
#include <vix/Print.hpp>

int main()
{
    vix::print("Hello, Vix!");
    return 0;
}
```

With the file open, select **Vix: Run** from the Command Palette.

If you prefer working from the terminal, run:

```bash
vix run main.cpp
```

To produce an executable without running the program, use **Vix: Build**.

For more information, see [`vix run`](https://vixcpp.com/docs/toolchain/commands/run/) and [`vix build`](https://vixcpp.com/docs/toolchain/commands/build/).

## Working with projects

The extension looks for `vix.toml` in the active file's parent directories to determine which project you're working on.

This is particularly useful when you have several Vix projects in the same workspace. You don't need to change the workspace root every time you switch projects. Open a source file belonging to the project you want to build or run.

If there is no active file and several projects are available, you'll be asked to select one.

### Development

If you're making changes to a program and want to rebuild it automatically, use **Vix: Dev**.

The development session runs in an integrated terminal, where you can follow the build output and interact with your program. Press `Ctrl+C` to interrupt the session.

See [`vix dev`](https://vixcpp.com/docs/toolchain/commands/dev/) for details on file watching, rebuilding, and process restarts.

### Testing

Use **Vix: Test** to run the tests registered in your project. The results are displayed in the integrated terminal.

See [`vix test`](https://vixcpp.com/docs/toolchain/commands/test/) for information about registering and running tests.

### Formatting

You can format C++ source files using **Vix: Format**. The formatting behavior is determined by the installed Vix Toolchain.

See [`vix fmt`](https://vixcpp.com/docs/toolchain/commands/fmt/) for the available formatting options.

## Commands

The following commands are available from the Command Palette.

| Command                 | Toolchain command                                                    |
| ----------------------- | -------------------------------------------------------------------- |
| Vix: New Project        | [`vix new`](https://vixcpp.com/docs/toolchain/commands/new/)         |
| Vix: Initialize Project | [`vix init`](https://vixcpp.com/docs/toolchain/commands/init/)       |
| Vix: Build              | [`vix build`](https://vixcpp.com/docs/toolchain/commands/build/)     |
| Vix: Run                | [`vix run`](https://vixcpp.com/docs/toolchain/commands/run/)         |
| Vix: Dev                | [`vix dev`](https://vixcpp.com/docs/toolchain/commands/dev/)         |
| Vix: Test               | [`vix test`](https://vixcpp.com/docs/toolchain/commands/test/)       |
| Vix: Format             | [`vix fmt`](https://vixcpp.com/docs/toolchain/commands/fmt/)         |
| Vix: Add Package        | [`vix add`](https://vixcpp.com/docs/toolchain/commands/add/)         |
| Vix: Remove Package     | [`vix remove`](https://vixcpp.com/docs/toolchain/commands/remove/)   |
| Vix: Install Packages   | [`vix install`](https://vixcpp.com/docs/toolchain/commands/install/) |
| Vix: Update Packages    | [`vix update`](https://vixcpp.com/docs/toolchain/commands/update/)   |
| Vix: Publish Package    | [`vix publish`](https://vixcpp.com/docs/toolchain/commands/publish/) |
| Vix: Show Version       | `vix --version`                                                      |

## Diagnostics

When a build reports errors or warnings, you can find those with source locations in the Problems panel. Selecting a problem takes you to the corresponding location in your source code.

Sometimes a build fails for reasons that cannot be associated with a particular line of C++ code. This can happen during project configuration or dependency resolution. In these cases, check the **Vix Build** output channel for the complete diagnostic.

If you're unfamiliar with a diagnostic code reported by Vix, look it up in the [diagnostic reference](https://vixcpp.com/docs/diagnostics/).

You can cancel an ongoing build from the VS Code progress notification.

## Package management

Packages can be added to a project using **Vix: Add Package**. You can browse available packages in the [Vix Registry](https://registry.vixcpp.com/).

If you've just opened an existing project and need to install its locked dependencies, use **Vix: Install Packages**. To update those dependencies, use **Vix: Update Packages**.

To publish a package, your project must contain a `vix.package.toml` file. Once the package is ready, select **Vix: Publish Package** and follow the instructions in the terminal.

Package resolution, lockfiles, authentication, and package verification are handled by Vix itself rather than the extension.

For more information:

- [Dependencies](https://vixcpp.com/docs/toolchain/dependencies/)
- [Package manifests](https://vixcpp.com/docs/toolchain/manifests/vix-package-toml/)
- [Registry](https://vixcpp.com/docs/toolchain/registry/)

## Manifest files

Completion snippets are available for `vix.toml` and `vix.package.toml` when starting with an empty manifest.

For the available configuration fields, their accepted values, and validation rules, refer to the [project and package file documentation](https://vixcpp.com/docs/toolchain/manifests/).

Manifests are validated by the Vix Toolchain.

## Settings

If the extension cannot find Vix, make sure the directory containing the `vix` executable is available on the `PATH` used by VS Code.

You can also specify the executable directly using the **Vix: Executable Path** setting.

For example, in your `settings.json`:

```json
{
  "vix.executablePath": "/usr/local/bin/vix"
}
```

Replace this path with the location of your Vix installation.

This setting is also useful if you have several versions of Vix installed and want to use a particular one. Paths containing spaces are supported.

## Platform support

We've tested the extension with desktop VS Code on Linux.

| Environment            | Status         |
| ---------------------- | -------------- |
| Linux                  | Tested         |
| Windows                | Not yet tested |
| macOS                  | Not yet tested |
| Remote extension hosts | Not yet tested |
| Web extension hosts    | Not yet tested |

The extension does not currently provide its own C++ language server, IntelliSense configuration, debugger, or compilation database.

## Workspace Trust

You must trust your workspace before running Vix commands from the extension.

Opening a project does not automatically install or update its dependencies, build it, or publish a package. These operations require an explicit command.

The extension does not store Registry credentials. Authentication and network operations associated with package management are handled by the installed Vix Toolchain.

## Migration from Vix++ 0.1.x

If you've used an earlier version of this extension, you may remember the `.vix` language, Vix++ snippets, and commands associated with the previous Vix++ implementation.

Starting with version 0.2.0, these features have been removed. The extension works with C++ source files and native Vix projects.

We've kept the original Marketplace identifier, `vixcpp.vixpp-vscode`, so existing installations can receive updates.

Your existing project files and user settings are not automatically modified during the migration.

## Documentation

- [Getting started with Vix](https://vixcpp.com/docs/)
- [Installation](https://vixcpp.com/docs/installation/)
- [Standard](https://vixcpp.com/docs/standard/)
- [Domains](https://vixcpp.com/docs/domains/)
- [Toolchain](https://vixcpp.com/docs/toolchain/)
- [Build system](https://vixcpp.com/docs/toolchain/build-system/)
- [Command reference](https://vixcpp.com/docs/toolchain/commands/)
- [Project and package files](https://vixcpp.com/docs/toolchain/manifests/)
- [Diagnostics](https://vixcpp.com/docs/diagnostics/)

## License

This project is licensed under the MIT License.
