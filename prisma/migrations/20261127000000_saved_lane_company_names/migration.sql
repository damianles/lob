-- Optional company names on saved lanes (Lane + Company vs Lane only).
ALTER TABLE "SavedLane" ADD COLUMN IF NOT EXISTS "originCompanyName" TEXT;
ALTER TABLE "SavedLane" ADD COLUMN IF NOT EXISTS "destinationCompanyName" TEXT;
