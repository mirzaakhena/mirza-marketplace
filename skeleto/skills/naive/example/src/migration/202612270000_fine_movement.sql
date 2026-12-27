CREATE TABLE fine_movement (
  id text PRIMARY KEY,
  loan_id text NOT NULL,
  kind text NOT NULL,
  amount bigint NOT NULL,
  UNIQUE (loan_id, kind)
);
