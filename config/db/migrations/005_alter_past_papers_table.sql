-- Migration: 005_alter_past_papers_table
-- Replaces filePath, storageProvider, storageKey, originalFilename, fileSize
-- with a single nullable fileId foreign key referencing the centralized files table.

ALTER TABLE `past_papers`
  DROP COLUMN `filePath`,
  DROP COLUMN `storageProvider`,
  DROP COLUMN `storageKey`,
  DROP COLUMN `originalFilename`,
  DROP COLUMN `fileSize`,
  ADD COLUMN `fileId` bigint unsigned DEFAULT NULL AFTER `authorId`,
  ADD CONSTRAINT `fk_pastpapers_file` FOREIGN KEY (`fileId`) REFERENCES `files` (`id`) ON DELETE SET NULL;