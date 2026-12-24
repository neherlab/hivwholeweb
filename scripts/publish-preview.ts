// Upload dist/ to sites of the preview host, each into its own folder, then clear only those sites and wait.
// Usage: bun scripts/publish-preview.ts [--dist <dir>] <site>...; prints the URL of each site.
//
// Environment:
//   AWS_S3_BUCKET                    Bucket of the preview host
//   AWS_S3_FOLDER                    Folder of the preview host, such as previews.hiv.neherlab.org/
//   AWS_CLOUDFRONT_DISTRIBUTION_ID   Distribution of the preview host
//   AWS_DEFAULT_REGION               Region of the bucket

import { join, resolve } from "node:path";

import { cloudFrontClient, invalidate, requireEnv, s3Client } from "./aws.ts";
import { siteName } from "./preview-sites.ts";
import { JOBS, buildFiles, hostFolder, uploadBuild } from "./site-upload.ts";

const args = Bun.argv.slice(2);

const distIndex = args.indexOf("--dist");

const DIST = resolve(distIndex === -1 ? join(import.meta.dir, "..", "dist") : (args[distIndex + 1] ?? ""));

const names = distIndex === -1 ? args : args.filter((_, index) => index !== distIndex && index !== distIndex + 1);

if (names.length === 0) {
  console.error("Usage: bun scripts/publish-preview.ts [--dist <dir>] <site>...");
  process.exit(2);
}

const sites = names.map(siteName);

const empty = names.filter((_, index) => sites[index] === "");

if (empty.length > 0) {
  console.error(`site names without a letter or digit: ${empty.join(", ")}`);
  process.exit(2);
}

const bucket = requireEnv("AWS_S3_BUCKET");

const folder = hostFolder();

const distribution = requireEnv("AWS_CLOUDFRONT_DISTRIBUTION_ID");

const s3 = s3Client(JOBS);

const files = await buildFiles(DIST);

for (const site of sites) {
  console.error(`uploading ${files.length} files to s3://${bucket}/${folder}${site}/`);
  await uploadBuild({ client: s3, dist: DIST, files, bucket, prefix: `${folder}${site}/`, key: (file) => file });
}

await invalidate(
  cloudFrontClient(),
  distribution,
  sites.map((site) => `/${site}/*`),
);

console.log(sites.map((site) => `https://${site}.${folder.slice(0, -1)}`).join("\n"));
