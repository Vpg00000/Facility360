-- Store the declared MIME type on upload tokens so confirm-time verification
-- can compare the object's actual Content-Type against what was authorised.
ALTER TABLE "upload_tokens" ADD COLUMN IF NOT EXISTS "mime_type" VARCHAR(120);
