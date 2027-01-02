<div align="center">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="static/icon.svg"><img src=".github/readme/logo.svg" width="96" alt=""></picture>

# Velella Bookmarks

**Folders, tags and notes for the pages you save, on your desktop and your phone.**<br>
There's no account to create. Your bookmarks live in your browser and your own Google Drive, Git repository or server.

[Open the app](https://app.velella.app) · [Quickstart](#quickstart) · [What you can do](#what-you-can-do) · [Privacy](#privacy)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/desktop-dark.png">
  <img src=".github/readme/desktop-light.png" width="900" alt="The app on a desktop: folders on the left, the bookmarks in the Design folder in the middle, and one bookmark's title, folder, tags and notes open on the right.">
</picture>

</div>

I built this for anyone who likes tidy folders but would rather not sign up for another bookmarking service. It's free, with no paid tier, because there's no server storing your bookmarks to pay for.

## Quickstart

1. **Open** https://app.velella.app in Chrome, Edge, Samsung Internet or Opera.
2. **Install it.** On a phone, choose **Add to home screen** or **Install** from the browser menu. On a desktop, use the install icon in the address bar.
3. **Add bookmarks.** Click **Add** to save your first page, or bring in your browser's bookmarks from **Settings → Import**.
4. **Sync, if you want to.** On each device, open **Settings → Sync** and connect Google Drive, a private [Git repository](#syncing-with-a-git-repository), or a folder on your own [WebDAV server](#syncing-with-your-own-server).

## What you can do

<table>
<tr>
<td width="50%" valign="middle">

### Save a page

Paste an address and give it your own title, folder, tags and notes. Save a page you already have and the app shows you where it is instead of adding it twice.

[More ways to save →](#saving-a-page)

</td>
<td width="50%">
<picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset=".github/readme/features/save-dark-still.webp"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/features/save-light-still.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/readme/features/save-dark.webp"><img src=".github/readme/features/save-light.webp" width="100%" alt="Clicking Add, pasting an address, typing a title, and the new bookmark at the top of the list."></picture>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Folders and tags

Nest folders as deep as you like and drag things around. Anything not filed yet waits in **Unsorted**. Add tags to find one bookmark from several angles, and rename, merge or clear out tags on their own page.

</td>
<td width="50%">
<picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset=".github/readme/features/folders-dark-still.webp"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/features/folders-light-still.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/readme/features/folders-dark.webp"><img src=".github/readme/features/folders-light.webp" width="100%" alt="Dragging a bookmark from Unsorted into the Development folder, then opening the folder to see it there."></picture>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Folder pictures

Give a folder one of 23 colors, or a picture from about 2,600 emoji, icons, flags and logos.

</td>
<td width="50%">
<picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset=".github/readme/features/pictures-dark-still.webp"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/features/pictures-light-still.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/readme/features/pictures-dark.webp"><img src=".github/readme/features/pictures-light.webp" width="100%" alt="Right-clicking a plain folder, choosing Change icon, and picking a stack of books."></picture>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Layouts

Show bookmarks as a list, a compact list, a grid or a masonry wall of preview images. Choose light or dark, or follow your system.

</td>
<td width="50%">
<picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset=".github/readme/features/layouts-dark-still.webp"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/features/layouts-light-still.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/readme/features/layouts-dark.webp"><img src=".github/readme/features/layouts-light.webp" width="100%" alt="Switching the Display menu from List to Masonry, then scrolling through cards with preview images."></picture>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Search

Search titles, addresses, notes and tags in every folder at once. Results narrow as you type.

</td>
<td width="50%">
<picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset=".github/readme/features/search-dark-still.webp"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/features/search-light-still.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/readme/features/search-dark.webp"><img src=".github/readme/features/search-light.webp" width="100%" alt="Typing “reference” in the search box while the list narrows to the seven bookmarks that match."></picture>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### On your phone

Install the web app and it's the same library, laid out for a small screen. [Sync](#how-sync-works) keeps your phone and desktop in step.

</td>
<td width="50%">
<picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset=".github/readme/features/phone-dark-still.webp"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/features/phone-light-still.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/readme/features/phone-dark.webp"><img src=".github/readme/features/phone-light.webp" width="100%" alt="The app on a phone: opening the folder drawer, choosing Design, and scrolling its bookmarks."></picture>
</td>
</tr>
</table>

**Also in the app:**

- **Trash and backups.** Deleted items stay in Trash for 30 days. Daily backups go to your Drive, repository or server when sync is on, and to a folder you choose, with or without sync (Chrome, Edge and other browsers that let sites save to a folder).
- **Offline use.** Everything except sync works without a connection.
- **Import and export.** Bring in the bookmarks file any browser exports. Export everything as a readable `bookmarks.json`, or as a file any browser can import.

## Saving a page

| Where you are | How to save |
|---|---|
| **Desktop, with the [extension](#installing-the-extension)** (Chrome, Edge) | Use the side panel, right-click and pick **Save page to Velella**, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>. <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> opens your library in the side panel. |
| **Android, with the app installed** | Share a page from any app and pick **Velella**. It lands in Unsorted. |
| **Anywhere else** | Open the app and click **Add** |

On Android, install from Chrome, Samsung Internet, Edge or Opera to get the share option. Firefox doesn't support it yet, but it can stay your default browser.

<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/panel-save-dark.png"><img src=".github/readme/panel-save-light.png" width="32%" alt="The extension's side panel on its Save tab: the page in view is already saved in Design, with its title, folder, tags and notes to edit."></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/panel-library-dark.png"><img src=".github/readme/panel-library-light.png" width="32%" alt="The side panel's Library tab: a search box above all bookmarks, newest first."></picture>

</div>

### Installing the extension

It isn't in the Chrome Web Store yet, so for now you build it yourself. You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org).

1. **Build it:**
   ```sh
   git clone https://github.com/jcackowski/velella.git
   cd velella
   npm install
   npm run build:ext
   ```
2. **Load it.** Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, choose **Load unpacked** and pick the `extension/.output/chrome-mv3` folder.

The extension and the web app keep separate copies of your bookmarks, even in the same browser. Sync brings them together. Your own build syncs with a Git repository or a WebDAV server; Google Drive also needs a Google client of your own, described in [`extension/.env.example`](extension/.env.example).

## How sync works

<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/sync-dark.svg"><img src=".github/readme/sync-light.svg" width="840" alt="The desktop's browser extension and the phone's installed web app each hold the same three bookmarks. Both send changes to, and get them from, bookmarks.json: one file, in the place you choose, which can be Google Drive, a Git repository or your own server."></picture>

</div>

- **Each device keeps its own full copy** and merges changes one bookmark at a time. The newest edit wins, and a deleted bookmark doesn't come back.
- **You can see the file.** It's in a "Velella" folder in your Drive, or in the repository or server folder you chose. Delete it if you ever stop using the app.

### Syncing with a Git repository

`bookmarks.json` can live in a repository on GitHub, or on a Gitea or Forgejo server such as gitea.com or codeberg.org. Each sync that changes it is one commit, and daily backups go in a `Backups` folder beside it.

1. **Make a private repository** just for your bookmarks. It can be empty. The app won't use a public one.
2. **Make a token** that can read and write that repository's files. On GitHub, use a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for only that repository, with **Contents** set to **Read and write**. On Gitea and Forgejo, it's in your settings under **Applications**.
3. **Connect** in **Settings → Sync** with the repository's address and the token.

- **When the token expires,** the app asks for a new one. Your bookmarks stay where they are.
- **The token is kept unencrypted** on the device until you disconnect, so limit it to that one repository where you can.
- **The web app, so also your phone,** can use your own server only if CORS is on (`ENABLED = true` under `[cors]` in its `app.ini`). The extension asks for access to your server instead.

### Syncing with your own server

In **Settings → Sync**, connect **WebDAV** with the address of a folder that already exists on the server, your username and a password (an app password, where the server has them). `bookmarks.json` goes in that folder, with a `Backups` folder beside it.

- **The extension** asks for access to your server and should work with most of them.
- **The web app, so also your phone,** can only use a server that allows web apps to connect (CORS). Many don't, including a standard Nextcloud.
- **The address has to be `https://`,** because your password is sent with every request. It's kept unencrypted on the device until you disconnect.

## Privacy

- **I don't hold your bookmarks.** They're in the browser on each device and, if you sync, in your own Drive, repository or server.
- **Drive access is limited** to files the app creates itself, not the rest of your Drive.
- **One small serverless function** signs the web app in to Google. It keeps the sign-in in a cookie that page scripts can't read, and never sees your bookmarks.
- **Page preview images are optional.** The extension reads the pages you save only if you allow it, and your browser asks first.
- **No ads and no tracking.**

## Planned

- The extension in the Chrome Web Store
- An extension for Firefox ([#5](https://github.com/jcackowski/velella/issues/5))
- Saving from the share sheet on iPhone ([#2](https://github.com/jcackowski/velella/issues/2))

No dates: I build this in my spare time. If one matters to you, say so on its issue.

## License

Velella is licensed under [AGPL-3.0](LICENSE). © Jay Cackowski. The fonts and icons keep their own licenses.
