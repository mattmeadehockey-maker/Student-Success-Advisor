-- The quick setup gained a step ("Your grades", before "Your files"), so "finished" moved from 5 to 6.
-- Accounts that finished the old setup stored 5; without this they would be offered a "Finish setup" bar.
UPDATE `students` SET `onboarding_step` = 6 WHERE `onboarding_step` = 5;
