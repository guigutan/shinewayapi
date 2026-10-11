CREATE TABLE IF NOT EXISTS t_qr_rule (
  RuleID BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  RuleName VARCHAR(160) NOT NULL,
  Description VARCHAR(500) NULL,
  Status TINYINT(1) NOT NULL DEFAULT 1,
  CreateUser VARCHAR(50) NULL,
  CreateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdateUser VARCHAR(50) NULL,
  UpdateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_qr_rule_name (RuleName),
  KEY idx_qr_rule_status (Status, RuleName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS t_qr_rule_version (
  VersionID BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  RuleID BIGINT NOT NULL,
  VersionNo INT NOT NULL,
  VersionNote VARCHAR(300) NULL,
  RuleConfig JSON NOT NULL,
  VersionStatus TINYINT NOT NULL DEFAULT 0 COMMENT '0=draft,1=published,2=archived',
  CreateUser VARCHAR(50) NULL,
  CreateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PublishedUser VARCHAR(50) NULL,
  PublishedTime DATETIME NULL,
  UNIQUE KEY uk_qr_rule_version (RuleID, VersionNo),
  KEY idx_qr_version_status (RuleID, VersionStatus, VersionNo),
  CONSTRAINT fk_qr_version_rule FOREIGN KEY (RuleID) REFERENCES t_qr_rule (RuleID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS t_product_qr_rule (
  ProductID BIGINT NOT NULL PRIMARY KEY,
  RuleID BIGINT NOT NULL,
  UpdateUser VARCHAR(50) NULL,
  UpdateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_product_qr_rule_rule (RuleID),
  CONSTRAINT fk_product_qr_product FOREIGN KEY (ProductID) REFERENCES t_product (ProductID),
  CONSTRAINT fk_product_qr_rule FOREIGN KEY (RuleID) REFERENCES t_qr_rule (RuleID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS t_scan_station (
  StationID BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  StationCode VARCHAR(50) NOT NULL,
  StationName VARCHAR(120) NOT NULL,
  Location VARCHAR(200) NULL,
  Status TINYINT(1) NOT NULL DEFAULT 1,
  LastSeenTime DATETIME NULL,
  CreateUser VARCHAR(50) NULL,
  CreateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdateUser VARCHAR(50) NULL,
  UpdateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_scan_station_code (StationCode),
  KEY idx_scan_station_status (Status, StationCode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS t_qr_scan_record (
  ScanID BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  RequestID CHAR(36) NOT NULL,
  ProductID BIGINT NOT NULL,
  RuleID BIGINT NOT NULL,
  VersionID BIGINT NOT NULL,
  StationID BIGINT NOT NULL,
  UserID BIGINT NULL,
  UserNO VARCHAR(50) NULL,
  QrCode VARCHAR(1024) NOT NULL,
  CodeHash CHAR(64) NOT NULL,
  AcceptedDuplicateKey VARCHAR(160) NULL,
  IsPassed TINYINT(1) NOT NULL,
  IsDuplicate TINYINT(1) NOT NULL DEFAULT 0,
  FailureMessage VARCHAR(500) NULL,
  ValidationJson JSON NOT NULL,
  ClientTime DATETIME NULL,
  ScanTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_qr_scan_request (RequestID),
  UNIQUE KEY uk_qr_scan_accepted_duplicate (AcceptedDuplicateKey),
  KEY idx_qr_scan_time (ScanTime),
  KEY idx_qr_scan_product_time (ProductID, ScanTime),
  KEY idx_qr_scan_station_time (StationID, ScanTime),
  KEY idx_qr_scan_code_hash (CodeHash),
  CONSTRAINT fk_qr_scan_product FOREIGN KEY (ProductID) REFERENCES t_product (ProductID),
  CONSTRAINT fk_qr_scan_rule FOREIGN KEY (RuleID) REFERENCES t_qr_rule (RuleID),
  CONSTRAINT fk_qr_scan_version FOREIGN KEY (VersionID) REFERENCES t_qr_rule_version (VersionID),
  CONSTRAINT fk_qr_scan_station FOREIGN KEY (StationID) REFERENCES t_scan_station (StationID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

INSERT INTO t_qr_rule(RuleName,Description,Status,CreateUser,UpdateUser)
VALUES('演示包装二维码规则','格式：SW-物料编码-8位日期-6位流水号；全厂永久防重复。',1,'system','system')
ON DUPLICATE KEY UPDATE Description=VALUES(Description),Status=1;

SET @demo_rule_id=(SELECT RuleID FROM t_qr_rule WHERE RuleName='演示包装二维码规则' LIMIT 1);
INSERT INTO t_qr_rule_version(RuleID,VersionNo,VersionNote,RuleConfig,VersionStatus,CreateUser,PublishedUser,PublishedTime)
SELECT @demo_rule_id,1,'系统演示版本','{"matchMode":"ALL","trim":true,"conditions":[{"id":"length","name":"二维码总长度","operator":"LENGTH_EQUALS","length":23,"errorMessage":"二维码长度必须为23位"},{"id":"vendor","name":"厂商代码","operator":"SEGMENT_EQUALS","start":1,"length":2,"value":"SW","errorMessage":"第1至2位必须为SW"},{"id":"material","name":"物料编码","operator":"SEGMENT_PRODUCT_ATTRIBUTE","start":4,"length":4,"attributeName":"ProductCodeSuffix4","errorMessage":"二维码物料编码与产品不匹配"},{"id":"date","name":"生产日期","operator":"SEGMENT_DATE","start":9,"length":8,"value":"yyyyMMdd","errorMessage":"生产日期必须为有效的yyyyMMdd日期"},{"id":"serial","name":"流水号","operator":"SEGMENT_FORMAT","start":18,"length":6,"value":"999999","errorMessage":"流水号必须为6位数字"},{"id":"unique","name":"全厂防重复","operator":"UNIQUE","value":"GLOBAL","errorMessage":"二维码已在其他工位检验合格"}]}',1,'system','system',NOW()
WHERE NOT EXISTS(SELECT 1 FROM t_qr_rule_version WHERE RuleID=@demo_rule_id AND VersionNo=1);

INSERT INTO t_product(ProductCode,ProductName,ShortName,Specification,CycleSeconds,Cavities,Status)
VALUES
('P-A100','A100 二维码检验演示产品','A100','SW-A100',60,1,1),
('P-B200','B200 二维码检验演示产品','B200','SW-B200',60,1,1)
ON DUPLICATE KEY UPDATE ProductName=VALUES(ProductName),ShortName=VALUES(ShortName),Specification=VALUES(Specification),Status=1;

INSERT INTO t_product_qr_rule(ProductID,RuleID,UpdateUser)
SELECT ProductID,@demo_rule_id,'system' FROM t_product WHERE ProductCode IN('P-A100','P-B200')
ON DUPLICATE KEY UPDATE RuleID=VALUES(RuleID),UpdateUser=VALUES(UpdateUser);

INSERT INTO t_scan_station(StationCode,StationName,Location,Status,CreateUser,UpdateUser)
VALUES('PACK-01','包装检验一号工位','演示工位',1,'system','system')
ON DUPLICATE KEY UPDATE StationName=VALUES(StationName),Location=VALUES(Location),Status=1;
