CREATE DATABASE IF NOT EXISTS orange_farm
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE orange_farm;

CREATE TABLE IF NOT EXISTS oranges (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_oranges_name (name)
);
