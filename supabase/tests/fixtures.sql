-- Fake SQL-only Auth identities. No passwords and no usable login sessions.
-- Loaded ONLY by the transactional test runner, always rolled back. Not a seed
-- for a live project; public business/user data is deliberately absent.
insert into auth.users(id, email, aud, role, created_at, updated_at) values
('a0000000-0000-4000-8000-000000000001', 'owner-a@example.test', 'authenticated', 'authenticated', now(), now()),
('b0000000-0000-4000-8000-000000000002', 'owner-b@example.test', 'authenticated', 'authenticated', now(), now()),
('c0000000-0000-4000-8000-000000000003', 'operator-a@example.test', 'authenticated', 'authenticated', now(), now()),
('d0000000-0000-4000-8000-000000000004', 'viewer-a@example.test', 'authenticated', 'authenticated', now(), now()),
('e0000000-0000-4000-8000-000000000005', 'admin-a@example.test', 'authenticated', 'authenticated', now(), now()),
('f0000000-0000-4000-8000-000000000006', 'approver-a@example.test', 'authenticated', 'authenticated', now(), now());
