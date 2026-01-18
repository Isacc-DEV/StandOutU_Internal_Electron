# SmartWork Electron Desktop Application

A desktop application wrapper for SmartWork built with Electron, providing native desktop features and integration.

## Overview

This Electron application provides a desktop wrapper for the SmartWork web application, enabling native desktop features such as:
- System notifications with sound and icon effects
- App badge counts for unread notifications
- Job window management for viewing job postings
- Desktop shortcuts and system integration

## Prerequisites

- Node.js (v14 or higher recommended)
- npm or yarn
- The SmartWork frontend running on `http://localhost:3000`
- The SmartWork backend API running (default: `http://localhost:4000`)

## Installation

1. Install dependencies:
```bash
npm install
```

2. Ensure Electron dependencies are available:
```bash
node ..\scripts\ensure-electron-deps.js
```

## Development

### Running the Application

Start the Electron app:
```bash
npm start
```

The application will connect to the frontend at `http://localhost:3000`. Make sure the frontend is running before starting Electron.

### Environment Variables

- `ELECTRON_DEVTOOLS=1` - Opens DevTools automatically on startup

### Development with DevTools

To run with DevTools enabled:
```bash
set ELECTRON_DEVTOOLS=1 && npm start
```

## Building

### Prepare Embedded Frontend

Before building, prepare the embedded frontend:
```bash
npm run prepare:embedded
```

### Build Installer

Build a Windows installer (NSIS):
```bash
npm run build
```

The installer will be created in the `dist` directory.

### Build Unpacked (Development)

Build an unpacked version for testing:
```bash
npm run build:unpacked
```

## Project Structure

```
StandOutU_Internal_Electron/
├── main.js          # Main Electron process
├── preload.js       # Preload script for secure IPC
├── package.json     # Project configuration and dependencies
├── sound.wav        # Notification sound effect
├── favicon.ico      # Application icon
└── dist/            # Build output directory
```

## Features

### Notifications

The app supports native system notifications with:
- Custom title and body text
- Sound effects (optional)
- Icon animation effects (optional)
- Native OS notification integration

### App Badge

Display unread notification counts:
- macOS: Dock badge
- Windows: Overlay icon with badge
- Other platforms: System badge count

### Job Windows

Open job postings in separate windows with:
- Isolated session partition
- Secure sandboxing
- Automatic window management
- URL validation

## IPC API

The application exposes the following IPC methods via `window.smartwork`:

- `showNotification(title, body, options)` - Show a system notification
- `setAppBadge(count, badgeDataUrl)` - Set the app badge count
- `openJobWindow(url)` - Open a job posting in a separate window
- `isElectron` - Boolean flag indicating Electron environment

## Configuration

### Version

The application version is set in `package.json` at the top level:
```json
"version": "0.1.0"
```
This version is used by electron-builder for the built executable. Update this value before building a new release.

### Icon/Avatar

The application icon (avatar) is configured in `package.json` under the `build` section:
- **App Icon**: `build/icon.ico` - Used for the application executable
- **Installer Icon**: `build/icon.ico` - Used for the installer
- **Uninstaller Icon**: `build/icon.ico` - Used for the uninstaller

**To set your icon:**
1. Create a `build` directory in the project root
2. Place your icon file as `build/icon.ico` (Windows requires `.ico` format)
3. For best results, use multiple icon sizes (16x16, 32x32, 48x48, 256x256) in a single `.ico` file

**Note**: Currently the config references `build/icon.ico`, but you can change the path in `package.json` if your icon is located elsewhere.

### Build Configuration

The build configuration is defined in `package.json` under the `build` section:
- App ID: `com.smartwork.desktop`
- Product Name: `SmartWork`
- Windows target: NSIS installer
- Creates desktop and start menu shortcuts

### Frontend Integration

The Electron app loads the frontend from `http://localhost:3000` by default. In production builds, it uses the embedded frontend from the `embedded-frontend` directory.

## Troubleshooting

### Frontend Not Loading

- Ensure the frontend is running on `http://localhost:3000`
- Check for firewall or network issues
- Verify the frontend URL in `main.js`

### Sound Not Playing

- Verify `sound.wav` exists in the project root
- Check that `play-sound` dependency is installed
- Ensure audio permissions are granted

### Build Issues

- Run `npm run prepare:embedded` before building
- Ensure all dependencies are installed
- Check that `electron-builder` is properly configured

## Dependencies

### Production
- `play-sound` - Sound playback for notifications

### Development
- `electron` (39.2.6) - Electron framework
- `electron-builder` (^24.13.3) - Build and package the application
- `7zip-bin` (^5.2.0) - Compression for Windows builds

## Scripts

- `npm start` - Start the Electron application
- `npm run prepare:embedded` - Prepare embedded frontend for build
- `npm run build` - Build Windows installer
- `npm run build:unpacked` - Build unpacked application
- `npm run lint` - Lint check (currently not configured)

## License

Private project - All rights reserved.
