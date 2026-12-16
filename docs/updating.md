# Updating INIQDASH

An installation has two parts:

| | Where | On update |
|---|---|---|
| **The application** | the `iniqdash` folder on your website | **replace** |
| **Your data** — account, Home Assistant token, dashboards, uploaded pictures | the private folder `iniqdash-private`, outside the website | **never replace or delete** |
| `server/local.php` | inside the application | **keep** (it says where your private folder is) |

Also yours, inside the application folder: widget packages you copied into `widgets/custom/` yourself (folders other than those a
release ships). Keep them when you update.

There is **no automatic update** inside INIQDASH: you update by replacing the application files, as below.

## Update

1. **Back up** the private folder `iniqdash-private` (download a copy) — and `server/local.php` and your own `widgets/custom/` folders.
   The private folder is the only place your dashboards, Studio widgets, pictures, account and Home Assistant token live.
2. **Download** the release files and check them against `SHA256SUMS` (optional but recommended).
3. Choose one way:
   - **Replace the folder (recommended):** rename the old `iniqdash` folder (for example to `iniqdash-old`), unpack the **full ZIP**
     (`iniqdash-<version>.zip`) and upload its `iniqdash` folder, then copy `server/local.php` (when it exists) and your own
     `widgets/custom/` folders from the old folder into the new one. Keep the old folder until you have checked the new version.
   - **Update in place:** the **update ZIP** (`iniqdash-<version>-update-from-<old version>.zip`) holds only the files that changed or
     are new since that version. Unpack it and upload its `iniqdash` folder **over** your installation, replacing files. Use it only on
     exactly that old version (the `VERSION` file says which you have); for any other version use the full ZIP.
4. **Wait** a few seconds after the last file is uploaded before you open the site: PHP may keep using the previous files for a moment
   (its code cache), and a page opened halfway through an upload can show *IniqDash could not start* — reload once the upload is done.
   If it stays, your host keeps PHP's code cache until it is cleared: restart PHP or clear the cache in your hosting panel.
5. **Open** your dashboard and sign in. Dashboards saved by an older version are converted in the browser when opened; nothing changes
   on the server until you save.

## Going back

Rename the folders back (or upload the old version's full ZIP the same way). If you **saved** anything with the new version, also put
the private-folder backup from step 1 back: a newer version may store things an older one does not understand.

## From 0.2.0-beta.1 to 0.2.0-beta.2

- Nothing to convert. Going back to 0.2.0-beta.1 needs no conversion either; there, a shortcut widget with more than 6 buttons
  shows its first 6.
- Shortcuts, page tabs and quick actions keep their buttons; their settings now list them.
- New, optional settings: `INIQDASH_MIN_PASSWORD_LENGTH` and `INIQDASH_REQUIRE_HTTPS=off` (see [STANDALONE-INSTALL.md](STANDALONE-INSTALL.md) and [docker.md](docker.md)).
- Running INIQDASH in Docker is new: see [docker.md](docker.md). An existing installation keeps running as it is.

## From 0.1.0-beta.1 to 0.2.0-beta.1

- Nothing to convert: dashboards, Studio widgets, pictures, the account and the Home Assistant connection are used as they are.
- New, optional: Smart Discovery checks while an IniqDash screen is open; to check while none is, schedule
  `php server/discovery-cron.php` — see [SMART-DISCOVERY.md](SMART-DISCOVERY.md).
- New, optional: **design packages** need the PHP `zip` extension (`ZipArchive`); everything else works without it.
- Going back to 0.1.0-beta.1 after saving a dashboard with a sidebar, or a Studio design using the new features, needs the backup.

If `server/local.php` was lost, INIQDASH looks for an existing `iniqdash-private` folder in the places the installation wizard uses and
finds it again — you see the sign-in page, not a new installation. If yours is somewhere else, copy `server/local.php` back.

## Restore

Put the backup of `iniqdash-private` back in its place (and `server/local.php`, if needed). To go back to an older version, upload that
version's application folder the same way.

## Will my dashboards improve?

Fixes to widgets, the editor and the look apply to all your dashboards at once. **Generated** dashboards are saved as they were
generated: to get an improved generator's layout, generate a new dashboard (your existing ones stay as they are).

Release notes for every version: [CHANGELOG.md](../CHANGELOG.md).
