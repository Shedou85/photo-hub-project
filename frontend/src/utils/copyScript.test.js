// @vitest-environment node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCopyScript, downloadCopyScript } from './copyScript';

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
const onWindows = process.platform === 'win32';

let root;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-script-'));
  vi.stubGlobal('navigator', { userAgent: onWindows ? WINDOWS : MAC });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  fs.rmSync(root, { recursive: true, force: true });
});

/** Puts the files in a folder, runs the script made for the uploaded names and returns what it copied. */
function run(folderName, files, uploaded, typedFolder = (folder) => folder) {
  const folder = path.join(root, folderName);
  fs.mkdirSync(folder);
  files.forEach((name) => fs.writeFileSync(path.join(folder, name), name));

  // The last step opens the folder on the screen; not wanted here
  const script = buildCopyScript(typedFolder(folder), uploaded.map((filename) => ({ filename })))
    .replace(/^(start|open) .*$/m, onWindows ? 'rem' : ':');
  const file = path.join(root, onWindows ? 'run.bat' : 'run.command');
  fs.writeFileSync(file, script);
  const { stdout, stderr } = onWindows
    ? spawnSync('cmd.exe', ['/d', '/c', file], { input: '\r\n', encoding: 'utf8' })
    : spawnSync('bash', [file], { encoding: 'utf8' });

  const target = path.join(folder, '_Selected');
  return { copied: fs.existsSync(target) ? fs.readdirSync(target).sort() : [], output: stdout, stderr };
}

describe('the copy script, run on this computer', () => {
  it.each([
    ['plain names', 'Wedding', ['IMG_1.jpg', 'IMG_2.jpg']],
    ['brackets in a file', 'Wedding', ['IMG (1).jpg', 'IMG_2.jpg']],
    ['brackets in the folder', 'Wedding (2024)', ['IMG_1.jpg']],
    ['percent signs', '100% Sale', ['100% love.jpg', 'a%20b.jpg', '%PATH%.jpg', '50%F.jpg']],
    ['other signs', "Tom & Ana's ^ day!", ['Tom & Ana.jpg', "it's.jpg", 'a^b!c.jpg', '$HOME `id` $(id).jpg', 'a=b;c,d.jpg']],
    ['Lithuanian and Russian letters', 'Vestuvės Žemė', ['Šokis ąčęėįšųūž.jpg', 'Свадьба 1.jpg']],
    ['several dots', 'Wedding', ['2024.05.01 - 1.jpg']],
  ])('copies files with %s', (_title, folder, files) => {
    const { copied, output, stderr } = run(folder, files, files);
    expect(copied).toEqual([...files].sort());
    expect(output).toContain(`Copied ${files.length} of ${files.length} photos.`);
    expect(output).not.toContain('NOT COPIED');
    expect(stderr).toBe('');
  });

  it('takes the RAW file and its settings too, but no photo with a longer name', () => {
    const files = ['IMG_1.CR3', 'IMG_1.JPG', 'IMG_1.xmp', 'IMG_10.CR3', 'IMG_1.edit.jpg', 'IMG_2.CR3'];
    expect(run('Wedding', files, ['IMG_1.JPG']).copied).toEqual(['IMG_1.CR3', 'IMG_1.JPG', 'IMG_1.xmp']);
  });

  it('works when the folder has RAW files only', () => {
    expect(run('Raw', ['IMG_1.NEF', 'IMG_2.NEF'], ['IMG_2.jpg']).copied).toEqual(['IMG_2.NEF']);
  });

  it('names the photos that are missing and counts only the copied ones', () => {
    const { copied, output } = run('Wedding', ['IMG_1.jpg'], ['IMG_1.jpg', 'GONE (1).jpg']);
    expect(copied).toEqual(['IMG_1.jpg']);
    expect(output).toMatch(/NOT COPIED: "?GONE \(1\)/);
    expect(output).toContain('Copied 1 of 2 photos.');
  });

  it('copies hundreds of photos from a folder with Lithuanian letters', () => {
    const files = Array.from({ length: 400 }, (_, i) => `Žiedai_${String(i).padStart(4, '0')}.jpg`);
    expect(run('Vestuvės Šiauliuose', files, files).copied).toHaveLength(400);
  }, 60000);

  it('accepts a path in quotes and with a slash at the end', () => {
    expect(run('Wedding', ['IMG_1.jpg'], ['IMG_1.jpg'], (folder) => `"${folder}${path.sep}"`).copied).toEqual(['IMG_1.jpg']);
  });

  it('says so when the folder does not exist', () => {
    const { output } = run('Wedding', [], ['IMG_1.jpg'], (folder) => `${folder} (old)`);
    expect(output).toContain('ERROR: this folder was not found');
    expect(output).not.toContain('Copied');
  });
});

describe('downloadCopyScript', () => {
  it.each([[WINDOWS, 'My_Wedding__2024__selected.bat', '@echo off'], [MAC, 'My_Wedding__2024__selected.command', '#!/bin/bash']])(
    'downloads the script for %s', async (userAgent, filename, start) => {
      vi.stubGlobal('navigator', { userAgent });
      const link = { style: {}, click: vi.fn() };
      const body = { appendChild: vi.fn(), removeChild: vi.fn() };
      vi.stubGlobal('document', { createElement: () => link, body });
      const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
      const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      downloadCopyScript('D:\\Photos', [{ filename: 'IMG_1.jpg' }], 'My Wedding: 2024!');

      expect(link.download).toBe(filename);
      expect(link.click).toHaveBeenCalledOnce();
      expect(body.removeChild).toHaveBeenCalledWith(link);
      expect(revoke).toHaveBeenCalledWith('blob:x');
      expect((await create.mock.calls[0][0].text()).startsWith(start)).toBe(true);
    });
});
