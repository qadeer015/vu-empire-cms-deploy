-- Migration: 004_create_files_table
-- Creates a centralized file management system with a separate files table.
-- Each module (past papers, assignments, GDB solutions) will store only a nullable
-- foreign key referencing the file record instead of storing file information directly.

CREATE TABLE `files` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,

  `originalFilename` varchar(255) NOT NULL,
  `storageProvider` enum('local','s3','gdrive','cloudinary') NOT NULL DEFAULT 'gdrive',

  `storageKey` varchar(500) NOT NULL,

  `mimeType` varchar(150) DEFAULT NULL,
  `fileExtension` varchar(20) DEFAULT NULL,
  `fileSize` bigint unsigned DEFAULT NULL,

  `checksum` varchar(64) DEFAULT NULL,

  `authorId` bigint unsigned NOT NULL,

  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deletedAt` timestamp NULL DEFAULT NULL,

  PRIMARY KEY (`id`),

  KEY `idx_files_authorId` (`authorId`),
  KEY `idx_files_storageProvider` (`storageProvider`),
  KEY `idx_files_deletedAt` (`deletedAt`),

  CONSTRAINT `fk_files_author`
    FOREIGN KEY (`authorId`)
    REFERENCES `users` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;