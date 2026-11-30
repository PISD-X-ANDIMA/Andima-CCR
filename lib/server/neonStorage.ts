import "server-only";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

const bucketClients = new Map<string, Files>();

export function getStorageClient(bucket: string = "c1-document-uploads"): Files {
  let client = bucketClients.get(bucket);
  if (!client) {
    client = new Files({ adapter: neon({ bucket }) });
    bucketClients.set(bucket, client);
  }
  return client;
}

export async function uploadStorageFile(
  path: string,
  data: Buffer | Uint8Array | Blob | string,
  contentType: string = "application/octet-stream",
  bucket: string = "c1-document-uploads"
): Promise<{ path: string }> {
  const client = getStorageClient(bucket);
  await client.upload(path, data, { contentType });
  return { path };
}

export async function getSignedStorageUrl(
  path: string,
  expiresInSeconds: number = 300,
  bucket: string = "c1-document-uploads"
): Promise<string> {
  const client = getStorageClient(bucket);
  return await client.url(path, { expiresIn: expiresInSeconds });
}

export async function deleteStorageFile(
  path: string,
  bucket: string = "c1-document-uploads"
): Promise<void> {
  const client = getStorageClient(bucket);
  await client.delete(path);
}

export async function deleteStorageFiles(
  paths: string[],
  bucket: string = "c1-document-uploads"
): Promise<void> {
  const client = getStorageClient(bucket);
  await Promise.all(paths.map((p) => client.delete(p)));
}

export async function listStorageFiles(
  prefix?: string,
  bucket: string = "c1-document-uploads"
): Promise<string[]> {
  const client = getStorageClient(bucket);
  const items = await client.list({ prefix });
  return items.map((item) => {
    if (typeof item === "string") return item;
    const obj = item as { path?: string; key?: string; name?: string };
    return obj.path || obj.key || obj.name || "";
  }).filter(Boolean);
}
