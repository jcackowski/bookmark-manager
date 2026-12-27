<div align="center">

<img src="static/icon.svg" width="72" alt="">

# Bookmark Manager

**Folders, tags and notes for the pages you save, on your desktop and your phone.**<br>
There's no account to create. Your bookmarks live in your browser and your own Google Drive or server.

[Open the app](https://bookmarks.jaycackowski.com) · [Quickstart](#quickstart) · [What you can do](#what-you-can-do) · [Privacy](#privacy)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/desktop-dark.png">
  <img src=".github/readme/desktop-light.png" width="900" alt="The app on a desktop: folders and tags on the left, the bookmarks in the Design folder in the middle, and one bookmark's folder, tags and notes open on the right.">
</picture>

</div>

I built this for anyone who likes tidy folders but would rather not sign up for another bookmarking service. It's free, with no paid tier, because there's no server storing your bookmarks to pay for.

## Quickstart

1. **Open** https://bookmarks.jaycackowski.com in Chrome, Edge, Samsung Internet or Opera.
2. **Install it.** On a phone, choose **Add to home screen** or **Install** from the browser menu. On a desktop, use the install icon in the address bar.
3. **Add bookmarks.** Click **Add** to save your first page, or bring in your browser's bookmarks from **Settings → Import**.
4. **Sync, if you want to.** On each device, open **Settings → Sync** and connect Google Drive, or a folder on your own [WebDAV server](#syncing-with-your-own-server).

## What you can do

| Feature | What it does |
|---|---|
| **Folders and tags** | Nest folders as deep as you like and drag things around. Add tags to find one bookmark from several angles. Anything not filed yet waits in **Unsorted**. |
| **Your own touches** | Set your own titles and add notes. Give folders one of 23 colors, or a picture from about 2,600 emoji, icons, flags and logos. |
| **Search** | Search titles, addresses, notes and tags in every folder at once. |
| **Trash and backups** | Deleted items stay in Trash for 30 days. Daily backups go to your Drive or server when sync is on, and to a folder you choose, with or without sync (Chrome, Edge and other browsers that let sites save to a folder). |
| **Offline use** | Everything except sync works without a connection. |
| **Export** | Export everything as a readable `bookmarks.json`, or as a file any browser can import. |

<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/phone-list-dark.png"><img src=".github/readme/phone-list-light.png" width="32%" alt="All bookmarks on a phone, newest first, each with its site, date, folder and tags."></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/phone-folders-dark.png"><img src=".github/readme/phone-folders-light.png" width="32%" alt="The folder drawer on a phone, with a picture on each folder and the tags below."></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/phone-icons-dark.png"><img src=".github/readme/phone-icons-light.png" width="32%" alt="Choosing a color or picture for a folder on a phone."></picture>

</div>

## Saving a page

| Where you are | How to save |
|---|---|
| **Desktop, with the extension** (Chrome, Edge) | Use the side panel, right-click and pick **Save page to Bookmarks**, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>. <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> opens your library in the side panel |
| **Android, with the app installed** | Share a page from any app and pick **Bookmarks**. It lands in Unsorted. |
| **Anywhere else** | Open the app and click **Add** |

On Android, install from Chrome, Samsung Internet, Edge or Opera to get the share option. Firefox doesn't support it yet, but it can stay your default browser.

## How sync works

```mermaid
flowchart LR
    A["Desktop<br>browser extension"] <--> D[("bookmarks.json<br>in your Google Drive<br>or on your server")]
    B["Phone<br>installed web app"] <--> D
```

- **Each device keeps its own full copy** and merges changes one bookmark at a time. The newest edit wins, and a deleted bookmark doesn't come back.
- **You can see the file.** It's in a "Bookmark Manager" folder in your Drive. Delete it if you ever stop using the app.

### Syncing with your own server

In **Settings → Sync**, connect **WebDAV** with the address of a folder that already exists on the server, your username and a password (an app password, where the server has them). `bookmarks.json` goes in that folder, with a `Backups` folder beside it.

- **The extension** asks for access to your server and should work with most of them.
- **The web app, so also your phone,** can only use a server that allows web apps to connect (CORS). Many don't, including a standard Nextcloud.
- **The address has to be `https://`,** because your password is sent with every request. It's kept unencrypted on the device until you disconnect.

## Privacy

- **I don't hold your bookmarks.** They're in the browser on each device and, if you sync, in your own Drive or on your own server.
- **Drive access is limited** to files the app creates itself, not the rest of your Drive.
- **One small serverless function** signs the web app in to Google. It keeps the sign-in in a cookie that page scripts can't read, and never sees your bookmarks.
- **Page preview images are optional.** The extension reads the pages you save only if you allow it, and your browser asks first.
- **No ads and no tracking.**

## Planned

- The extension in the Chrome Web Store
- Sync through GitHub instead of Google Drive ([#3](https://github.com/jcackowski/bookmark-manager/issues/3))
- Sync through your own Gitea server ([#3](https://github.com/jcackowski/bookmark-manager/issues/3))
- An extension for Firefox ([#5](https://github.com/jcackowski/bookmark-manager/issues/5))
- Saving from the share sheet on iPhone ([#2](https://github.com/jcackowski/bookmark-manager/issues/2))

No dates: I build this in my spare time. If one matters to you, say so on its issue.
