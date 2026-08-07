INSERT INTO t_module_permission (UserID, ModuleKey, CanView, CanEdit)
SELECT UserID, 'attendance', 1, 0 FROM t_user
ON DUPLICATE KEY UPDATE CanView=VALUES(CanView);
