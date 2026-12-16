# Dominium

Dominium is a desktop AI assistant for macOS and Windows. It runs AI models locally on your computer.

These are early test builds. Expect bugs, and please report anything that goes wrong.

## Download

Open the [latest release](https://github.com/incognito-byte/Dominium/releases) and download the file for your computer.

| Computer | File |
|---|---|
| Mac with Apple Silicon (M1 or newer) | `Dominium-<version>-mac-arm64.dmg` |
| Windows on Intel or AMD | `Dominium-<version>-windows-x64.exe` |
| Windows on ARM | `Dominium-<version>-windows-arm64.exe` |

Not all files are in every release yet.

## Install on macOS

The app is not signed by Apple yet, so macOS blocks it the first time.

1. Open the `.dmg` file and drag **Dominium** into **Applications**.
2. Open Dominium from Applications. macOS says it cannot verify the app. Click **Done**.
3. Open **System Settings** > **Privacy & Security**. Scroll down and click **Open Anyway** next to the Dominium message. Enter your password.
4. Open Dominium again and click **Open Anyway**.

If macOS says the app "is damaged", run this command in Terminal, then open the app again:

```sh
xattr -dr com.apple.quarantine /Applications/Dominium.app
```

Dominium has no Dock icon. Look for its icon in the menu bar at the top of the screen.

## Install on Windows

The installer is not signed yet, so Windows SmartScreen warns you.

1. Run the `.exe` file.
2. If Windows shows "Windows protected your PC", click **More info**, then **Run anyway**.
3. The installer installs Dominium for your user account and starts it.
