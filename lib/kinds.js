'use strict';
// What a file is made of, judged by its name only. Nothing here opens a file.
const KINDS = [
  { key: 'programs', name: 'Programs', ext: 'exe dll sys ocx so pyd node lib a o obj pdb drv mui cat cpl scr com jar war class wasm dylib efi winmd rlib rmeta ax tlb pyc nexe' },
  { key: 'video', name: 'Video', ext: 'mp4 mkv mov avi wmv webm m4v mpg mpeg ts m2ts mts flv vob 3gp braw r3d mxf insv lrv lrf prproj ogv' },
  { key: 'pictures', name: 'Pictures', ext: 'jpg jpeg png gif bmp tif tiff webp heic heif avif raw cr2 cr3 nef arw dng raf orf rw2 psd psb ai svg ico xcf kra exr hdr tga icns jxl lrcat lrdata afphoto indd' },
  { key: 'audio', name: 'Audio', ext: 'mp3 wav flac m4a aac ogg wma aiff aif opus mid midi alac m4b wv ape flp als sf2' },
  { key: 'documents', name: 'Documents', ext: 'pdf doc docx xls xlsx xlsm ppt pptx txt rtf odt ods odp epub mobi azw3 md csv one pst ost eml msg tex pages numbers key gdoc chm fnt ttf otf ttc woff woff2' },
  { key: 'archives', name: 'Archives', ext: 'zip 7z rar tar gz bz2 xz zst tgz cab msi msix msixbundle appx appxbundle msp msu nupkg whl deb rpm apk ipa dmg pkg crx xpi vsix iso img br lz4 ipsw esd wim asar' },
  { key: 'disks', name: 'Virtual disks', ext: 'vhd vhdx vmdk vdi qcow2 avhdx vmem vmrs vsv hdd ova sparseimage' },
  { key: 'games', name: 'Game data', ext: 'pak ucas utoc uasset uexp ubulk umap vpk bsa ba2 bundle assets ress resource rpf forge pck wad gcf mpq big fsb wem bnk bik bk2 usm sav gma vvd vtx mdl nif dds ktx cooked upk xnb unity3d assetbundle rpkg archive streamed blk nds gba 3ds cia nsp xci wbfs rvz chd cso xsub xpak xpakdata ff psolib xpkg w3x mpk uplay' },
  { key: 'models', name: 'AI models', ext: 'gguf ggml safetensors ckpt onnx pt pth tflite mlmodel caffemodel h5 keras npz npy engine pbmm' },
  { key: 'data', name: 'Data and logs', ext: 'db sqlite sqlite3 db3 mdb accdb mdf ldf ldb sst dat bin data log etl evtx json jsonl xml parquet arrow feather edb jfm wal db-wal db-shm idx pack cache tmp dmp mdmp hdmp blf regtrans-ms vdm lock map plist yaml yml toml ini cfg conf manifest bak old pma aux sdb' },
  { key: 'code', name: 'Code and web', ext: 'js mjs cjs ts jsx tsx mts cts c cc cpp cxx h hpp hh cs java kt rs go py pyi ipynb rb php pl lua swift m mm sh bash ps1 psm1 psd1 bat cmd vbs html htm css scss sass less vue svelte sql r jl dart scala ex exs erl hs clj asm s cmake gradle glsl hlsl usf ush proto graphql res resx xaml qml po pot cu cuh' },
  { key: 'backups', name: 'Phone backups', ext: 'mdbackup' },
  { key: 'system', name: 'Memory files', ext: '' },
  { key: 'other', name: 'Unclassified', ext: '' },
];
const K = Object.fromEntries(KINDS.map((k, i) => [k.key, i]));
const EXT = new Map();
KINDS.forEach((k, i) => k.ext.split(' ').forEach(e => e && !EXT.has(e) && EXT.set(e, i)));
// Folder traits, handed down to everything inside.
const F = { GAME: 1, CLOUD: 2, WINDOWS: 4, PROGRAM: 8, MODEL: 16, LOCKED: 32, PHONE: 64, CACHE: 128 };
function dirFlags(parentFlags, name, depth, parentName) {
  const n = name.toLowerCase(), p = (parentName || '').toLowerCase();
  let f = parentFlags & ~F.LOCKED;
  if ((n === 'common' && p === 'steamapps') || n === 'xboxgames' || n === 'epic games' || n === 'riot games' || n === 'gog games' || (depth < 4 && /^(call of duty|world of warcraft|diablo|overwatch|starcraft|hearthstone|battlefield|assassin's creed|grand theft auto)/.test(n))) f |= F.GAME;
  if (/^(onedrive( - .+)?|dropbox|icloud ?drive|google drive)$/.test(n)) f |= F.CLOUD;
  if (depth === 1 && /^(windows|\$windows\.~(bt|ws)|windows\.old)$/.test(n)) f |= F.WINDOWS;
  if (depth === 1 && /^(program files( \(x86\))?|programdata)$/.test(n)) f |= F.PROGRAM;
  if (/^(\.ollama|\.lmstudio|huggingface)$/.test(n)) f |= F.MODEL;
  if (n === 'mobilesync') f |= F.PHONE;
  if (/cache/.test(n)) f |= F.CACHE;
  return f;
}
function extOf(name) {
  const i = name.lastIndexOf('.');
  if (i < 0 || name.length - i > 13 || i === name.length - 1) return '';
  const e = name.slice(i + 1).toLowerCase();
  return /^[a-z0-9_-]+$/.test(e) && !/^\d{3,}$/.test(e) ? e : '';
}
function kindOf(name, ext, flags, size = 0) {
  if (flags & F.MODEL) return K.models;
  if (ext === 'ts' || ext === 'mts') return size > 3e6 ? K.video : K.code; // film or TypeScript
  if (flags & F.PHONE) return K.backups;
  let k = EXT.get(ext);
  if (k === undefined) k = K.other;
  if (ext === 'sys' && /^(pagefile|hiberfil|swapfile)\.sys$/i.test(name)) return K.system;
  if (flags & F.GAME && (k === K.other || k === K.data || k === K.archives)) return K.games;
  if (flags & F.CACHE && k === K.other) return K.data;
  return k;
}
module.exports = { KINDS, K, F, dirFlags, extOf, kindOf };
