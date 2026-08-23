ALTER TABLE t_machine
  ADD COLUMN IF NOT EXISTS rowIndex INT NOT NULL DEFAULT 0 AFTER tdCount;

UPDATE t_machine
SET rowIndex = CASE
      WHEN colIndex > 0 AND tdCount > 0 THEN FLOOR((colIndex - 1) / tdCount) + 1
      ELSE 0
    END,
    colIndex = CASE
      WHEN colIndex > 0 AND tdCount > 0 THEN MOD(colIndex - 1, tdCount) + 1
      ELSE 0
    END
WHERE rowIndex = 0;

CREATE INDEX IF NOT EXISTS idx_machine_area_layout
  ON t_machine (Area, rowIndex, colIndex, Status);
