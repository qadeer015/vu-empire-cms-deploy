-- Migration: 006_alter_assignments_table
-- Keeps text-based columns (assignment, solution, solutionText, solutionType)
-- and adds file reference columns for file-based assignments.
-- Supports both text-based and file-based assignment solutions.

ALTER TABLE `assignments`
  ADD COLUMN `assignmentFileId` bigint unsigned DEFAULT NULL AFTER `authorId`,
  ADD COLUMN `solutionFileId` bigint unsigned DEFAULT NULL AFTER `assignmentFileId`,
  ADD CONSTRAINT `fk_assignment_file` FOREIGN KEY (`assignmentFileId`) REFERENCES `files` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_assignment_solution_file` FOREIGN KEY (`solutionFileId`) REFERENCES `files` (`id`) ON DELETE SET NULL;