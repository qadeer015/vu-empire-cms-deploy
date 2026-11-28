ALTER TABLE `extension_installations`
    ADD COLUMN `users` JSON NULL AFTER `status`;

UPDATE `extension_installations`
SET `users` = JSON_ARRAY()
WHERE `users` IS NULL;

ALTER TABLE `extension_installations`
    MODIFY COLUMN `users` JSON NOT NULL;
