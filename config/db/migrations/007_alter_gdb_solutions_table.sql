-- Migration: 007_alter_gdb_solutions_table
-- Keeps the `solution` column for text-based solutions.
-- Adds `fileId` column to reference the centralized files table for file-based solutions.

ALTER TABLE `gdb_solutions`
  ADD COLUMN `fileId` bigint unsigned DEFAULT NULL AFTER `authorId`,
  ADD CONSTRAINT `fk_gdb_solutions_file` FOREIGN KEY (`fileId`) REFERENCES `files` (`id`) ON DELETE SET NULL;