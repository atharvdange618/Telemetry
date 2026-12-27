-- Remove share links whose site was already deleted.
DELETE FROM "public"."ShareLink" s
WHERE NOT EXISTS (SELECT 1 FROM "public"."Tenant" t WHERE t."id" = s."tenantId");

-- AddForeignKey
ALTER TABLE "public"."ShareLink" ADD CONSTRAINT "ShareLink_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
