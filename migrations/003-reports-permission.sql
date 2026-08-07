INSERT INTO t_module_permission (UserID, ModuleKey, CanView, CanEdit)
SELECT UserID, 'reports', 1, 0 FROM t_user
ON DUPLICATE KEY UPDATE CanView=1, CanEdit=0;
