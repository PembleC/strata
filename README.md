# Strata

Shows what is filling a Windows drive, drawn as a geological map, and what you could do about it. It only looks.

## Open it
Double-click `Strata.exe`. Nothing to install. It opens in a window of its own; press the one button to begin. Close the window and Strata ends a few seconds later. Double-clicking again brings the running copy to the front. Drop a folder onto `Strata.exe` to survey just that folder.

### "Windows protected your PC"
Windows shows this for a downloaded program that is new to it and is not signed by a publisher it knows. Strata is not signed, because a signing certificate costs money. The warning does not mean something was found, and it does not mean Strata was checked either. To run it, choose **More info**, then **Run anyway**. If you would rather not, don't: try the sample in your browser, or run it from source.

You can check that your copy is the one that was published. In PowerShell: `Get-FileHash Strata.exe`. It should say

SHA-256 of Strata.exe 1.0.0: `be602c021cabd92a1bbf75a6be28373086a88746a2b118743066ec8339dbeaa3`

Leave Windows' protection switched on. Strata does not need it off.

## Using it
- **The three figures at the top** are what could be cleared. Press one to see the places and the proper way to do each.
- **Map**: area is space on disk. Press a folder's name to enter it, or double-press inside it. Scroll or Backspace to come out.
- **Section**: one layer per folder level. **Kind / Age** changes what the colors mean. Press a layer of the core sample to show only that.
- **Lists**: Make room, Here, Largest, Kinds, Old, Twins, Growth. Largest, Kinds, Old and search follow the folder you are in.
- **Keys**: arrows and Enter, Backspace, `/` search, `M` map or section, `C` color, `1` to `7` lists, `?` help.

## What it will not do
Strata has no command to delete, move, rename or change your files, and it never opens them. It reads names, sizes and dates. Nothing is sent anywhere: it has no account, no update check and no code that contacts another computer.

It writes only to its own folder, `%LOCALAPPDATA%\Strata` (from source: `data`, which syncs if it is inside OneDrive): the last twelve surveys, which hold folder names, and a small note that lets an open page reconnect. **Delete my saved surveys** at the bottom of the window empties them. Your browser also keeps your view settings and the "Strata has closed" page. To remove Strata, delete `Strata.exe` and that folder.

## Honest limits
- Sizes are space occupied, with 1 GB = 1024 MB as Explorer counts. Files kept only in the cloud count as almost nothing.
- The total never quite reaches what Windows reports. Restore points, closed folders and the file table are out of reach without administrator rights. The gap is shown.
- Kinds are judged by file name. Twins share a name and length only; their contents are not compared.
- "Old" means not changed. Windows does not reliably record when a file was last opened.
- Growth ignores folders under 2 MB, and says so when one was too small to have been recorded.
- If the browser unloads Strata's page in the background, Strata waits half an hour for it before ending.
- It needs Chrome or Edge for a window of its own. Otherwise it opens as a tab in your default browser.

## Safety
The server listens on 127.0.0.1 only and wants a random key, new each run, on every request. The link that opens the page works once. It checks the Host and Origin headers and starts Windows programs directly, never through a shell.

## From source
Needs Node.js 20 or newer and no packages. Double-click `Start Strata.cmd`; close the black window to stop.
- `node tools/build-exe.js` makes `dist/Strata.exe` (Node 24, Windows x64) and writes its hash above. `node tools/build-demo.js` makes the hosted sample in `dist/demo`.
- `public/config.js` holds the support link, empty and hidden for now, and the sample's download address. Rebuild after changing it.
- Tests: `node --test test/strata.test.js` and, with Strata closed, `node --test test/exe.test.js`.
