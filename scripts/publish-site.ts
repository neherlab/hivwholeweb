// Upload dist/ into the folder of the page host, static files before pages, then clear the cache of the host and wait for the clear.
// Objects of earlier deploys stay, so a page that a browser or CloudFront still holds keeps working.

import { join, resolve } from "node:path";

import { cloudFrontClient, invalidate, requireEnv, s3Client } from "./aws.ts";
import { JOBS, buildFiles, uploadBuild, uploadSteps } from "./site-upload.ts";

const args = Bun.argv.slice(2);

const distIndex = args.indexOf("--dist");

const DIST = resolve(distIndex === -1 ? join(import.meta.dir, "..", "dist") : (args[distIndex + 1] ?? ""));

const bucket = requireEnv("AWS_S3_BUCKET");

const folder = requireEnv("AWS_S3_FOLDER");

const distribution = requireEnv("AWS_CLOUDFRONT_DISTRIBUTION_ID");

if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\/$/.test(folder)) {
  console.error(`AWS_S3_FOLDER is the folder of the host with a trailing slash, such as hiv.neherlab.org/, not ${folder}`);
  process.exit(1);
}

const s3 = s3Client(JOBS);

const files = await buildFiles(DIST);

const [staticFiles = [], pages = []] = uploadSteps(files);

console.error(`uploading ${staticFiles.length} static files to s3://${bucket}/${folder}`);
await uploadBuild({ client: s3, dist: DIST, files: staticFiles, bucket, prefix: folder, key: (file) => file });

console.error(`uploading ${pages.length} pages to s3://${bucket}/${folder}`);
await uploadBuild({ client: s3, dist: DIST, files: pages, bucket, prefix: folder, key: (file) => file });

await invalidate(cloudFrontClient(), distribution, ["/*"]);

console.error(`published ${files.length} files`);
