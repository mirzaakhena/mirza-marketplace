CREATE TABLE loan (
  id text PRIMARY KEY,
  book_id text NOT NULL,
  member_id text NOT NULL,
  requested_at timestamptz NOT NULL,
  approved_at timestamptz,
  due_at timestamptz,
  returned_at timestamptz
);
