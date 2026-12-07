# JRPC Tool Log — J Roarke Plumbing Co.

A Windows app for the JRPC office to keep a register of every tool and record **who checked it out, where it went, and when it came back**.

## Download

Go to the **[Releases](../../releases/latest)** page and download one of these:

- **`JRPC-Tool-Log-Setup-x.y.z.exe`**: the installer (recommended). It adds a Start menu and desktop shortcut, and the app updates itself when a new version is released.
- **`JRPC-Tool-Log-Portable-x.y.z.exe`**: runs without installing. It doesn't update itself.

Windows may show "Windows protected your PC" because the app isn't code-signed. Click **More info → Run anyway**.

## First run: choose where the data lives

On first launch the app asks where to keep the log.

- **Shared folder (for several PCs):** pick a folder that every office PC can reach, such as a network drive (`\\server\share\Tool Log`) or a shared OneDrive, Dropbox or Google Drive folder. Install the app on each PC and choose **the same folder** on each.
- **This PC only:** keeps the log in `Documents\JRPC Tool Log`.

You can change the folder and your name (shown as "logged by") at any time under **Settings**. Other PCs' changes appear within a few seconds.

## What it does

- **Tool register:** name, asset tag #, category, make, model, serial #, VIN, date bought, price, vendor, warranty date, notes and a photo.
- **Check out:** who took it, where it's going (job site, address, truck), job #, expected return date and notes.
- **Return:** who brought it back and its condition. Anything other than "Good" marks the tool **in repair** until someone clicks *Back in service*.
- **Checked out** tab: everything currently out, with overdue tools first.
- **Activity log:** every check-out and return, searchable. *Export to Excel (CSV)* saves it as a file.
- Tools can be retired or deleted. Their history always stays in the log.

## Backups

All the data is plain files in the data folder:

```
tools\    one .json file per tool
log\      one .json file per check-out or return
photos\   tool photos
```

Back up that folder to back up everything. Each record is its own file, so two PCs saving at the same time don't overwrite each other. The exception is two people editing the *same* tool at the same moment, where the last save wins.

## Releasing a new version (for whoever maintains this repo)

1. Make your changes and raise `"version"` in `package.json`, e.g. `1.0.0` → `1.0.1`.
2. Commit and push to `main`.
3. GitHub Actions builds the installer and portable `.exe` and publishes them as Release `v1.0.1`. Installed copies update themselves on their next launch.

A push that doesn't change the version still gets built (to check nothing broke), but nothing is published.

## Development

```
npm install
npm start      # run the app
npm test       # storage tests
npm run dist   # build the Windows installer locally (on Windows)
```
