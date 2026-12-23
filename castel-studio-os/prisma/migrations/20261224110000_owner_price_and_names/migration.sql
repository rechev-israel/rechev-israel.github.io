-- Requested by the owner on 2026-12-23: beard trim costs 20 ILS, and the spelling of two service names is corrected.
-- Exact rows only, and only while they still hold the old value, so a later change made in the admin is never overwritten.
-- Existing appointments keep the price they were booked with.
UPDATE "Service" SET "price" = 20, "updatedAt" = now() WHERE "id" = 'cmxuxzayr0001l807fd4980md' AND "price" = 25;
UPDATE "Service" SET "nameEn" = 'Beard trim', "updatedAt" = now() WHERE "id" = 'cmxuxzayr0001l807fd4980md' AND "nameEn" = "nameHe";
UPDATE "Service" SET "nameEn" = 'Men''s haircut', "updatedAt" = now() WHERE "id" = 'cmwm4lvsr0001l208okvkre1i' AND "nameEn" = "nameHe";
UPDATE "Service" SET "nameHe" = 'תספורת גבר', "updatedAt" = now() WHERE "id" = 'cmwm4lvsr0001l208okvkre1i' AND "nameHe" = 'תיספורת גבר';
UPDATE "Service" SET "nameEn" = 'Scissor haircut', "updatedAt" = now() WHERE "id" = 'cmwm4miqg0005l208gttozjeo' AND "nameEn" = "nameHe";
UPDATE "Service" SET "nameHe" = 'תספורת גזירות', "updatedAt" = now() WHERE "id" = 'cmwm4miqg0005l208gttozjeo' AND "nameHe" = 'תיספורת גזירות';
