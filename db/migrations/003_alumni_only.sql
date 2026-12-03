-- Skillbridge is for graduates (alumni), employers and career services only: there are no student accounts.
--
-- Existing student accounts become alumni. Their graduation year was an expected one, so they go back to
-- sending their details (status 'onboarding') and are verified again as graduates.
UPDATE users
SET role = 'alumni',
    status = CASE WHEN status = 'suspended' THEN 'suspended' WHEN email_verified_at IS NULL THEN 'unverified_email' ELSE 'onboarding' END,
    submitted_at = NULL, verified_at = NULL, verified_by = NULL, rejection_reason = NULL,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE role = 'student';

-- The users table's CHECK still lists 'student' (SQLite cannot change a CHECK without rebuilding the table,
-- and rebuilding it would cascade-delete sessions and profiles), so these triggers refuse the role instead.
CREATE TRIGGER users_no_student_insert BEFORE INSERT ON users WHEN NEW.role = 'student'
BEGIN
    SELECT RAISE(ABORT, 'Skillbridge accounts are for alumni, employers and admins only');
END;

CREATE TRIGGER users_no_student_update BEFORE UPDATE OF role ON users WHEN NEW.role = 'student'
BEGIN
    SELECT RAISE(ABORT, 'Skillbridge accounts are for alumni, employers and admins only');
END;
