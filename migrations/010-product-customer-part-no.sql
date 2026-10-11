-- 产品增加客户料号（客户侧物料编码），由产品信息维护，扫码客户端与扫码记录展示
ALTER TABLE t_product
  ADD COLUMN IF NOT EXISTS CustomerPartNo VARCHAR(80) NULL AFTER ShortName;
