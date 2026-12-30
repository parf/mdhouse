import { constants } from 'node:fs';
import { lstat, open, readlink, realpath } from 'node:fs/promises';
import { Readable } from 'node:stream';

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

export async function checkedBytes(abs: string, limit?: number, start = 0): Promise<Buffer> {
  const { file, size } = await checkedOpen(abs);
  try {
    if (limit === undefined) return await file.readFile();
    const bytes = Buffer.allocUnsafe(Math.min(limit, Math.max(0, size - start)));
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, start + offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    return bytes.subarray(0, offset);
  } finally {
    await file.close();
  }
}

export const checkedText = async (abs: string) => new TextDecoder().decode(await checkedBytes(abs));

/** Sniff and stream from the same handle. The stream closes it on end, error or cancellation. */
export async function checkedResponse(req: Request, abs: string, headers: (head: Uint8Array) => Record<string, string>): Promise<Response> {
  const { file, size } = await checkedOpen(abs);
  try {
    const head = Buffer.allocUnsafe(Math.min(size, 8192));
    const { bytesRead } = await file.read(head, 0, head.length, 0);
    const init = { headers: headers(head.subarray(0, bytesRead)) };
    if (req.method === 'HEAD' || bytesRead === size) {
      await file.close();
      return new Response(req.method === 'HEAD' ? null : head, init);
    }
    const stream = Readable.toWeb(file.createReadStream({ start: 0 }), { strategy: { highWaterMark: 1 } });
    return new Response(stream as unknown as ReadableStream<Uint8Array>, init);
  } catch (err) {
    await file.close();
    throw err;
  }
}
