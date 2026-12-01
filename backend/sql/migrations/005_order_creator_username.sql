ALTER TABLE orders
  ADD COLUMN created_by_username VARCHAR(120) NOT NULL DEFAULT '' AFTER channel;
