-- 011: 区域独立成表
-- 区域名称、分布图行/列数量、机台横向/纵向间隔统一由 t_area 承接，
-- 机台本身只保留 Area（区域名）+ rowIndex/colIndex（所在行列）。

CREATE TABLE IF NOT EXISTS t_area (
  AreaID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  AreaName VARCHAR(50) NOT NULL COMMENT '区域名称，如 一楼',
  MapRows INT NOT NULL DEFAULT 0 COMMENT '分布图行数量',
  MapCols INT NOT NULL DEFAULT 0 COMMENT '分布图列数量',
  GapX INT NOT NULL DEFAULT 12 COMMENT '机台左右间隔(px)',
  GapY INT NOT NULL DEFAULT 12 COMMENT '机台上下间隔(px)',
  OrderBy INT NOT NULL DEFAULT 0 COMMENT '显示顺序',
  Status TINYINT NOT NULL DEFAULT 1 COMMENT '1启用 0停用',
  CreateUser VARCHAR(50) NULL,
  CreateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdateUser VARCHAR(50) NULL,
  UpdateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_area_name (AreaName)
);

-- 从现有机台数据初始化区域（一楼/二楼/三楼），继承原有分布图行列数量
INSERT INTO t_area (AreaName, MapRows, MapCols, CreateUser, UpdateUser)
SELECT Area, MAX(COALESCE(trCount, 0)), MAX(COALESCE(tdCount, 0)), 'system', 'system'
FROM t_machine
WHERE Area IS NOT NULL AND Area <> ''
GROUP BY Area
ON DUPLICATE KEY UPDATE
  MapRows = GREATEST(t_area.MapRows, VALUES(MapRows)),
  MapCols = GREATEST(t_area.MapCols, VALUES(MapCols));
