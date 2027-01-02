/** True when the script for this computer is a .bat file; otherwise it is a shell script. */
export const isWindows = () => navigator.userAgent.includes('Windows');

/**
 * Names without extension, each once: IMG_1.jpg also stands for IMG_1.CR3 and IMG_1.xmp.
 * Quotes and control characters are removed, so a name cannot end its string in the script.
 */
function photoNames(photos) {
  const names = new Map();
  for (const { filename } of photos) {
    // eslint-disable-next-line no-control-regex
    const name = filename.replace(/\.[^.]+$/, '').replace(/[\x00-\x1f"]/g, '');
    if (name) names.set(name.toLowerCase(), name);
  }
  return [...names.values()];
}

/** No ( ) blocks and no call: both break on names that contain ( ) & or %. */
function windowsScript(sourceFolder, names) {
  const text = (value) => value.replace(/%/g, '%%');
  const folder = sourceFolder.replace(/\//g, '\\').replace(/\\+$/, '');

  return [
    '@echo off',
    'setlocal DisableDelayedExpansion',
    'chcp 65001 >nul',
    `set "SRC=${text(folder)}"`,
    'set "DST=%SRC%\\_Selected"',
    'set /a FOUND=0',
    'echo PixelForge - copy selected photos',
    'echo.',
    'echo From: "%SRC%"',
    'echo To:   "%DST%"',
    'echo.',
    'if not exist "%SRC%\\" echo ERROR: this folder was not found. Check the source folder in the collection settings.& pause & exit /b 1',
    'if not exist "%DST%\\" mkdir "%DST%"',
    '',
    ...names.flatMap((name) => [
      `set "N=${text(name)}"`,
      'set "HIT="',
      // # as the loop variable: a name may contain %F, but hardly %#
      'for %%# in ("%SRC%\\%N%.*") do if /i "%%~n#"=="%N%" copy /Y "%%~f#" "%DST%\\" >nul && set "HIT=1"',
      'if defined HIT set /a FOUND+=1',
      'if not defined HIT echo NOT COPIED: "%N%"',
    ]),
    '',
    'echo.',
    `echo Copied %FOUND% of ${names.length} photos.`,
    `if not %FOUND%==${names.length} echo The photos marked NOT COPIED are not in the source folder.`,
    'start "" "%DST%"',
    'pause',
    '',
  ].join('\r\n');
}

function shellScript(sourceFolder, names) {
  const quote = (value) => `'${value.replace(/'/g, "'\\''")}'`;

  return [
    '#!/bin/bash',
    `SRC=${quote(sourceFolder.replace(/\/+$/, ''))}`,
    'DST="$SRC/_Selected"',
    'FOUND=0',
    'echo "PixelForge - copy selected photos"',
    'echo "From: $SRC"',
    'echo "To:   $DST"',
    'echo',
    'if [ ! -d "$SRC" ]; then',
    '  echo "ERROR: this folder was not found. Check the source folder in the collection settings."',
    '  exit 1',
    'fi',
    'mkdir -p "$DST"',
    '',
    'copy_photo() {',
    '  local file base hit=',
    '  for file in "$SRC/$1".*; do',
    '    base="${file##*/}"',
    '    if [ -f "$file" ] && [ "${base%.*}" = "$1" ] && cp "$file" "$DST/"; then hit=1; fi',
    '  done',
    '  if [ -n "$hit" ]; then FOUND=$((FOUND + 1)); else echo "NOT COPIED: $1"; fi',
    '}',
    '',
    ...names.map((name) => `copy_photo ${quote(name)}`),
    '',
    'echo',
    `echo "Copied $FOUND of ${names.length} photos."`,
    `if [ "$FOUND" -ne ${names.length} ]; then echo "The photos marked NOT COPIED are not in the source folder."; fi`,
    'open "$DST" 2>/dev/null || xdg-open "$DST" 2>/dev/null',
    'exit 0',
    '',
  ].join('\n');
}

/**
 * The script that copies the chosen photos into the _Selected subfolder of the source folder.
 *
 * @param {string} sourceFolder - Local folder path (e.g. "D:\Photos\Wedding2024")
 * @param {Array<{filename: string}>} photos - Photos chosen by the client
 */
export function buildCopyScript(sourceFolder, photos) {
  // "Copy as path" in Windows puts quotes around the path
  // eslint-disable-next-line no-control-regex
  const folder = sourceFolder.replace(/[\x00-\x1f"]/g, '').trim();
  const names = photoNames(photos);
  return isWindows() ? windowsScript(folder, names) : shellScript(folder, names);
}

/** Downloads the script. */
export function downloadCopyScript(sourceFolder, photos, collectionName) {
  const safeName = collectionName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const blob = new Blob([buildCopyScript(sourceFolder, photos)], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}_selected.${isWindows() ? 'bat' : 'command'}`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
