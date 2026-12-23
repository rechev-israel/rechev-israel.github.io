-- Requested by the owner on 2026-12-23: "haircut + beard" can be booked online. 20 minutes, 60 ILS.
-- Adds one row next to the regular haircut, in the same business, and only if no such service exists yet. Nothing else is touched.
INSERT INTO "Service" ("id", "businessId", "nameHe", "nameEn", "descriptionHe", "descriptionEn", "durationMin", "price", "sortOrder", "updatedAt")
SELECT 'svchaircutbeard20261223', s."businessId", 'תספורת + זקן', 'Haircut + beard', 'תספורת יחד עם סידור הזקן, למראה שלם ומדויק.', 'A haircut together with a beard tidy-up, for a complete look.', 20, 60, s."sortOrder", now()
FROM "Service" s
WHERE s."id" = 'cmwm4lvsr0001l208okvkre1i'
  AND NOT EXISTS (SELECT 1 FROM "Service" x WHERE x."businessId" = s."businessId" AND x."nameHe" = 'תספורת + זקן')
ON CONFLICT ("id") DO NOTHING;
