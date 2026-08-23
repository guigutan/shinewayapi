INSERT INTO t_module_permission(UserID,ModuleKey,CanView,CanEdit)
SELECT UserID,'products',CanView,CanEdit FROM t_module_permission WHERE ModuleKey='machines'
ON DUPLICATE KEY UPDATE CanView=VALUES(CanView),CanEdit=VALUES(CanEdit);

INSERT INTO t_module_permission(UserID,ModuleKey,CanView,CanEdit)
SELECT UserID,'schedules',CanView,CanEdit FROM t_module_permission WHERE ModuleKey='machines'
ON DUPLICATE KEY UPDATE CanView=VALUES(CanView),CanEdit=VALUES(CanEdit);
