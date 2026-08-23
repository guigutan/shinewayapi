CREATE TABLE IF NOT EXISTS t_product (
  ProductID BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ProductCode VARCHAR(80) NOT NULL,
  ProductName VARCHAR(160) NOT NULL,
  ShortName VARCHAR(80) NULL,
  Specification VARCHAR(200) NULL,
  CycleSeconds DECIMAL(10,2) NOT NULL,
  Cavities INT NOT NULL DEFAULT 1,
  Status TINYINT(1) NOT NULL DEFAULT 1,
  CreateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_product_code (ProductCode),
  KEY idx_product_status_name (Status, ProductName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS t_machine_schedule (
  ScheduleID BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  MachineID INT UNSIGNED NOT NULL,
  ProductID BIGINT NULL,
  StartTime DATETIME NOT NULL,
  Note VARCHAR(255) NULL,
  CreateUser VARCHAR(50) NULL,
  CreateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_machine_schedule_start (MachineID, StartTime),
  KEY idx_schedule_time_machine (StartTime, MachineID),
  KEY idx_schedule_product_time (ProductID, StartTime),
  CONSTRAINT fk_schedule_machine FOREIGN KEY (MachineID) REFERENCES t_machine (MachineID),
  CONSTRAINT fk_schedule_product FOREIGN KEY (ProductID) REFERENCES t_product (ProductID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
