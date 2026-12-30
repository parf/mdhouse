import { constants } from 'node:fs';
import { lstat, open, readlink, realpath } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';

export class HiddenFileError extends Error {}

/** Open the canonical path supplied by the jail. Never follow a replacement link or reopen by name. */
async function checkedOpen(abs: string) {
  const file = await open(abs, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK).catch(() => null);
  if (!file) throw new HiddenFileError();
  try {
    const info = await file.stat();
    if (!info.isFile()) throw new HiddenFileError();
    // A parent could also have changed. Linux identifies the opened path directly.
    if (process.platform === 'linux') {
      if (await readlink(`/proc/self/fd/${file.fd}`) !== abs) throw new HiddenFileError();
    } else {
      const here = await lstat(abs);
      if (here.dev !== info.dev || here.ino !== info.ino || (await realpath(abs)) !== abs) throw new HiddenFileError();
    }
    return { file, size: info.size };
  } catch {
    await file.close();
    throw new HiddenFileError();
  }
}

async function readPart(file: FileHandle, start: number, length: number) {
  const bytes = Buffer.allocUnsafe(length);
  let offset = 0;
  while (offset < length) {
    const { bytesRead } = await file.read(bytes, offset, length - offset, start + offset);
    if (!bytesRead) throw new HiddenFileError();
    offset += bytesRead;
  }
  return bytes;
}

export async function checkedBytes(abs: string, limit?: number, start = 0): Promise<Buffer> {
  const { file, size } = await checkedOpen(abs);
  try {
    if (limit === undefined) return await file.readFile();
    return await readPart(file, start, Math.min(limit, Math.max(0, size - start)));
  } finally {
    await file.close();
  }
}

export const checkedText = async (abs: string) => new TextDecoder().decode(await checkedBytes(abs));

/** Sniff and stream from the same handle. The stream closes it on end, error or cancellation. */
export async function checkedResponse(req: Request, abs: string, headers: (head: Uint8Array) => Record<string, string>): Promise<Response> {
  const { file, size } = await checkedOpen(abs);
  try {
    const head = await readPart(file, 0, Math.min(size, 8192));
    const responseHeaders = headers(head);
    // A stream over a handle does not get Bun.file's automatic single-range responses.
    const range = /^bytes=(\d*)-(\d*)$/i.exec(req.headers.get('range') ?? '');
    let start = 0;
    let end = size - 1;
    let status = 200;
    if (range && (range[1] || range[2]) && (!range[1] || !range[2] || Number(range[1]) <= Number(range[2]))) {
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
      responseHeaders['accept-ranges'] = 'bytes';
      if (start >= size) {
        await file.close();
        return new Response(null, { status: 416, headers: { ...responseHeaders, 'content-range': 'bytes */' + size, 'content-length': '0' } });
      }
      status = 206;
      responseHeaders['content-range'] = `bytes ${start}-${end}/${size}`;
    }
    responseHeaders['content-length'] = String(end - start + 1);
    const init = { headers: responseHeaders, status };
    if (req.method === 'HEAD' || end - start < 1024 * 1024) {
      const data = req.method === 'HEAD' ? null :
        end < head.length ? head.subarray(start, end + 1) : await readPart(file, start, end - start + 1);
      await file.close();
      return new Response(data, init);
    }
    // Bun does not take ownership of Bun.file(fd). Keep the handle until completion or cancellation.
    let at = start;
    return new Response(new ReadableStream({
      async pull(controller) {
        try {
          const chunk = await readPart(file, at, Math.min(64 * 1024, end + 1 - at));
          at += chunk.length;
          controller.enqueue(chunk);
          if (at > end) {
            await file.close();
            controller.close();
          }
        } catch (err) {
          await file.close();
          throw err;
        }
      },
      cancel: () => file.close(),
    }), init);
  } catch (err) {
    await file.close();
    throw err;
  }
}
