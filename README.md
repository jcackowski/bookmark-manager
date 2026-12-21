# Bookmark Manager

A free, private bookmark manager that works on your desktop and your phone, with no account to create and no service to pay for.

Save pages into folders, give them your own titles and notes, and find them again from any device. Your bookmarks live in your browser and in your own Google Drive, never on someone else's server.

## Quickstart
1. Open **https://bookmarks.jaycackowski.com** in Chrome, Edge, Samsung Internet or Opera.
2. Install it:
   - **On a phone:** choose **Add to home screen** or **Install** from the browser menu.
   - **On a desktop:** use the install icon in the address bar.
3. Click **Add** to save your first page, or import your browser's bookmarks from **Settings → Import**.
4. To use it on more than one device, open **Settings → Sync** and connect Google Drive on each one.
5. On Android, share any page and pick **Bookmarks** in the share sheet to save it to Unsorted.

The desktop browser extension, with its side panel and right-click saving, isn't in the Chrome or Edge web stores yet.

## What you can do
- **Organize in folders.** Nest them as deep as you like, and drag bookmarks and folders around. Everything that isn't filed yet waits in **Unsorted**.
- **Give folders their own icons.** Pick one of 24 folder colors, or a picture from about 2,600 emoji, icons, flags and logos.
- **Make bookmarks your own.** Set your own title and add notes. The page's own title is kept underneath.
- **Find things fast.** Search looks through titles, addresses and notes in every folder. **All bookmarks** shows everything in one list, newest first or sorted by name.
- **Save in one step.**
  - **On a desktop:** use the browser extension's side panel, right-click "Save page to Bookmarks", or press Alt+Shift+S. The side panel opens on what you saved, ready to file. On a page that can't be saved, such as a new tab, Alt+Shift+S opens the manager.
  - **On Android:** share a page from any app and pick **Bookmarks** in the share sheet.
- **Change your mind.** Deleted items go to Trash for 30 days before they're gone for good.
- **Sync between devices.** Connect Google Drive and each device keeps its own copy, merging changes one bookmark at a time. The newest edit wins, and a deleted bookmark doesn't come back.
- **Keep your data.** Export everything as a readable `bookmarks.json`, or as a bookmarks file any browser can import. Import from Chrome, Edge or Firefox bookmark files.
- **Use it offline.** Everything except sync works without a connection.

## How it works
- **Desktop (Chrome and Edge):** a browser extension with a side panel for quick saves and a full manager in a tab.
- **Phones:** the same app as a website you install to your home screen (a PWA).
  - **On Android,** install it from Chrome, Samsung Internet, Edge or Opera to get it in the share sheet. Firefox doesn't support that yet, but it can stay your default browser.
- **Sync:** both use one file, `bookmarks.json`, in a "Bookmark Manager" folder in your Google Drive. You can see it there, and delete it if you ever stop using the app.

## Privacy
- There's no server holding your bookmarks. They're stored in the browser on each device and in your own Drive.
- The app only asks Google for access to files it creates itself, not the rest of your Drive.
- The web app uses one small serverless function, only to sign in to Google. It keeps the sign-in in a cookie that page scripts can't read, and never sees your bookmarks.
- The extension can show page preview images. It reads the pages you save only if you allow it, and your browser asks first.
- There are no ads and no tracking.

## Credits
Folder pictures come from [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) and [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) by Microsoft (MIT), [Flat Color Icons](https://github.com/icons8/flat-Color-icons) by Icons8 (MIT), [Circle Flags](https://github.com/HatScripts/circle-flags) by HatScripts (MIT) and [Skill Icons](https://github.com/tandpfun/skill-icons) by tandpfun (MIT). Logos belong to their owners.
