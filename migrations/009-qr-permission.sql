INSERT INTO t_module_permission(UserID,ModuleKey,CanView,CanEdit)
SELECT UserID,'qr-quality',CanView,CanEdit FROM t_module_permission WHERE ModuleKey='products'
ON DUPLICATE KEY UPDATE CanView=VALUES(CanView),CanEdit=VALUES(CanEdit);
