import "server-only";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const DEFAULT_RUSTFS_BUCKET = process.env.RUSTFS_BUCKET || "andimap1sd";
const LEGACY_C1_BUCKET = "c1-document-uploads";
const DEFAULT_RUSTFS_ENDPOINT = "http://rustfs.ayutrans.id:9099";

const bucketClients = new Map<string, Files>();
let s3ClientInstance: S3Client | null = null;

  function isRustfsConfigured(): boolean {
    if (process.env.RUSTFS_ACCESS_KEY && process.env.RUSTFS_SECRET_KEY) {
      return true;
    }
    const s3Endpoint = process.env.AWS_ENDPOINT_URL_S3 || "";
    return Boolean(
      s3Endpoint &&
      !s3Endpoint.includes("neon.tech") &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY
    );
  }

  function getRustfsS3Client(): S3Client {
    if (!s3ClientInstance) {
      const hasExplicitRustfs = Boolean(
        process.env.RUSTFS_ACCESS_KEY && process.env.RUSTFS_SECRET_KEY
      );
      const accessKeyId = hasExplicitRustfs
        ? process.env.RUSTFS_ACCESS_KEY!
        : process.env.RUSTFS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || "";
      const secretAccessKey = hasExplicitRustfs
        ? process.env.RUSTFS_SECRET_KEY!
        : process.env.RUSTFS_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || "";
      const endpoint = hasExplicitRustfs
        ? process.env.RUSTFS_ENDPOINT || DEFAULT_RUSTFS_ENDPOINT
        : process.env.RUSTFS_ENDPOINT || process.env.AWS_ENDPOINT_URL_S3 || DEFAULT_RUSTFS_ENDPOINT;
      const region = hasExplicitRustfs
        ? process.env.RUSTFS_REGION || "us-east-1"
        : process.env.RUSTFS_REGION || process.env.AWS_REGION || "us-east-1";

      s3ClientInstance = new S3Client({
        region,
        endpoint,
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
      });
    }
    return s3ClientInstance;
  }

  export function resolveRustfsTarget(
    bucket: string = DEFAULT_RUSTFS_BUCKET,
    key: string = ""
  ): { bucket: string; key: string; prefix: string } {
    const physicalBucket = process.env.RUSTFS_BUCKET || DEFAULT_RUSTFS_BUCKET;
    const cleanKey = key.replace(/^\/+/, "");
    const isLegacyBucket =
      !bucket ||
      (bucket === LEGACY_C1_BUCKET && physicalBucket !== LEGACY_C1_BUCKET);
    const prefix = isLegacyBucket ? `${LEGACY_C1_BUCKET}/` : "";
    const resolvedKey =
      prefix && !cleanKey.startsWith(prefix) ? `${prefix}${cleanKey}` : cleanKey;

    return {
      bucket: isLegacyBucket ? physicalBucket : bucket,
      key: resolvedKey,
      prefix,
    };
  }

  async function toUploadBody(
    data: Buffer | Uint8Array | Blob | string
  ): Promise<Buffer | Uint8Array | string> {
    if (data instanceof Blob) {
      return Buffer.from(await data.arrayBuffer());
    }
    return data;
  }

  export function getStorageClient(bucket: string = LEGACY_C1_BUCKET): Files {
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
  bucket: string = LEGACY_C1_BUCKET
  ): Promise<{ path: string }> {
    if (isRustfsConfigured()) {
      const target = resolveRustfsTarget(bucket, path);
      const body = await toUploadBody(data);
      await getRustfsS3Client().send(
        new PutObjectCommand({
          Bucket: target.bucket,
          Key: target.key,
          Body: body,
          ContentType: contentType,
        })
      );
      return { path };
    }

    const client = getStorageClient(bucket);
    await client.upload(path, data, { contentType });
    return { path };
  }

  export async function getSignedStorageUrl(
    path: string,
    expiresInSeconds: number = 300,
  bucket: string = LEGACY_C1_BUCKET
  ): Promise<string> {
    if (isRustfsConfigured()) {
      const target = resolveRustfsTarget(bucket, path);
      return await getSignedUrl(
        getRustfsS3Client(),
        new GetObjectCommand({
          Bucket: target.bucket,
          Key: target.key,
        }),
        { expiresIn: expiresInSeconds }
      );
    }

    const client = getStorageClient(bucket);
    return await client.url(path, { expiresIn: expiresInSeconds });
  }

  export async function deleteStorageFile(
    path: string,
  bucket: string = LEGACY_C1_BUCKET
  ): Promise<void> {
    if (isRustfsConfigured()) {
      const target = resolveRustfsTarget(bucket, path);
      await getRustfsS3Client().send(
        new DeleteObjectCommand({
          Bucket: target.bucket,
          Key: target.key,
        })
      );
      return;
    }

    const client = getStorageClient(bucket);
    await client.delete(path);
  }

  export async function deleteStorageFiles(
    paths: string[],
  bucket: string = LEGACY_C1_BUCKET
  ): Promise<void> {
    if (paths.length === 0) return;

    if (isRustfsConfigured()) {
      const client = getRustfsS3Client();
      const resolvedBucket = resolveRustfsTarget(bucket, "").bucket;
      for (let i = 0; i < paths.length; i += 1000) {
        const batch = paths.slice(i, i + 1000).map((p) => ({
          Key: resolveRustfsTarget(bucket, p).key,
        }));
        await client.send(
          new DeleteObjectsCommand({
            Bucket: resolvedBucket,
            Delete: { Objects: batch, Quiet: true },
          })
        );
      }
      return;
    }

    const client = getStorageClient(bucket);
    await Promise.all(paths.map((p) => client.delete(p)));
  }

  export async function listStorageFiles(
    prefix?: string,
  bucket: string = LEGACY_C1_BUCKET
  ): Promise<string[]> {
    if (isRustfsConfigured()) {
      const client = getRustfsS3Client();
      const target = resolveRustfsTarget(bucket, prefix ?? "");
      const keys: string[] = [];
      let continuationToken: string | undefined;

      do {
        const res = await client.send(
          new ListObjectsV2Command({
            Bucket: target.bucket,
            Prefix: target.key || undefined,
            ContinuationToken: continuationToken,
          })
        );
        for (const obj of res.Contents ?? []) {
          if (!obj.Key) continue;
          const stripped =
            target.prefix && obj.Key.startsWith(target.prefix)
              ? obj.Key.slice(target.prefix.length)
              : obj.Key;
          if (stripped) keys.push(stripped);
        }
        continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
      } while (continuationToken);

      return keys;
    }

    const client = getStorageClient(bucket);
    const result: any = await client.list({ prefix });
    const items: any[] = Array.isArray(result) ? result : result?.files || result?.items || [];
    return items.map((item: any) => {
      if (typeof item === "string") return item;
      return item?.path || item?.key || item?.name || "";
    }).filter(Boolean);
  }
