-- ============================================================================
-- SentinelStream — PostgreSQL 19 Inspection & System-Wise Queries
-- ============================================================================
-- Database : sentinelstream
-- Host/Port: localhost:5433
-- User     : postgres
--
-- How to run via psql:
--   "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -h localhost -p 5433 -d sentinelstream
-- Or open this file in pgAdmin 4 -> Query Tool (connected to `sentinelstream`).
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. SCHEMA & TABLE INSPECTION
-- ----------------------------------------------------------------------------

-- List all tables in public schema
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- Inspect columns and data types of `users`
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'users'
ORDER BY ordinal_position;

-- Inspect columns and data types of `loan_applications`
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'loan_applications'
ORDER BY ordinal_position;


-- ----------------------------------------------------------------------------
-- 2. USER MANAGEMENT & ROLE-BASED ACCESS QUERIES (`users`)
-- ----------------------------------------------------------------------------

-- View all registered & seeded users (excluding password hashes)
SELECT
    id,
    name,
    email,
    role,
    status,
    department,
    created_at,
    last_login
FROM users
ORDER BY id ASC;

-- User count summary grouped by role and account status
SELECT
    role,
    status,
    COUNT(*) AS user_count
FROM users
GROUP BY role, status
ORDER BY role, status;

-- View only active staff (Admins & Bank Officers / Analysts)
SELECT id, name, email, role, department, last_login
FROM users
WHERE role IN ('admin', 'analyst') AND status = 'active'
ORDER BY role, name;

-- View all blocked / suspended accounts
SELECT id, name, email, role, department, created_at, last_login
FROM users
WHERE status = 'blocked'
ORDER BY last_login DESC NULLS LAST;

-- View newly registered borrowers & customers (excluding seeded accounts)
SELECT id, name, email, role, status, created_at, last_login
FROM users
WHERE email NOT IN (
    'admin@gmail.com',
    'analyst@gmail.com',
    'customer@gmail.com',
    'applicant@gmail.com'
)
ORDER BY created_at DESC;


-- ----------------------------------------------------------------------------
-- 3. LOAN APPLICATIONS & UNDERWRITING AUDIT QUERIES (`loan_applications`)
-- ----------------------------------------------------------------------------

-- View latest 50 evaluated loan applications
SELECT
    application_id,
    applicant_name,
    submitted_by_email,
    submitted_by_role,
    loan_amnt,
    person_income,
    loan_grade,
    loan_intent,
    ROUND((default_probability * 100)::numeric, 2) AS default_risk_pct,
    credit_score,
    risk_level,
    decision,
    officer_status,
    created_at
FROM loan_applications
ORDER BY created_at DESC
LIMIT 50;

-- Manual Review Queue (applications awaiting Bank Officer / Admin decision)
SELECT
    application_id,
    applicant_name,
    submitted_by_email,
    loan_amnt,
    person_income,
    loan_grade,
    ROUND((default_probability * 100)::numeric, 2) AS default_risk_pct,
    credit_score,
    officer_status,
    created_at
FROM loan_applications
WHERE decision = 'Manual Review' OR officer_status = 'Pending Review'
ORDER BY created_at DESC;

-- High & Critical risk applications flagged by the model
SELECT
    application_id,
    applicant_name,
    submitted_by_email,
    loan_amnt,
    loan_int_rate,
    cb_person_default_on_file,
    ROUND((default_probability * 100)::numeric, 2) AS default_risk_pct,
    credit_score,
    decision,
    created_at
FROM loan_applications
WHERE risk_level IN ('High', 'Critical')
ORDER BY default_probability DESC;

-- View applications reviewed/overridden by an Officer or Admin
SELECT
    application_id,
    applicant_name,
    decision AS model_decision,
    officer_status,
    officer_note,
    reviewed_by_email,
    created_at
FROM loan_applications
WHERE officer_status IN ('Officer Approved', 'Officer Declined')
ORDER BY created_at DESC;


-- ----------------------------------------------------------------------------
-- 4. JOINED USER + APPLICATION REPORTS
-- ----------------------------------------------------------------------------

-- Full audit view joining users with their submitted loan applications
SELECT
    la.application_id,
    u.name AS account_holder,
    u.email AS account_email,
    u.role AS account_role,
    u.status AS account_status,
    la.loan_amnt,
    la.loan_grade,
    ROUND((la.default_probability * 100)::numeric, 2) AS default_risk_pct,
    la.credit_score,
    la.decision,
    la.officer_status,
    la.created_at
FROM loan_applications la
LEFT JOIN users u ON la.user_id = u.id
ORDER BY la.created_at DESC;

-- Per-user application activity & average risk summary
SELECT
    u.id,
    u.name,
    u.email,
    u.role,
    u.status,
    COUNT(la.id) AS total_applications,
    ROUND(COALESCE(AVG(la.credit_score), 0)::numeric, 0) AS avg_credit_score,
    ROUND(COALESCE(AVG(la.default_probability) * 100, 0)::numeric, 2) AS avg_default_risk_pct
FROM users u
LEFT JOIN loan_applications la ON u.id = la.user_id
GROUP BY u.id, u.name, u.email, u.role, u.status
ORDER BY total_applications DESC, u.id ASC;


-- ----------------------------------------------------------------------------
-- 5. SYSTEM PORTFOLIO & RISK ANALYTICS AGGREGATIONS
-- ----------------------------------------------------------------------------

-- Overall portfolio KPIs
SELECT
    COUNT(*) AS total_evaluations,
    COUNT(*) FILTER (WHERE decision = 'Eligible') AS eligible_count,
    COUNT(*) FILTER (WHERE decision = 'Manual Review') AS manual_review_count,
    COUNT(*) FILTER (WHERE decision = 'Not Eligible') AS not_eligible_count,
    ROUND(COALESCE(AVG(loan_amnt), 0)::numeric, 2) AS avg_loan_amount,
    ROUND(COALESCE(AVG(credit_score), 0)::numeric, 0) AS avg_credit_score,
    ROUND(COALESCE(AVG(default_probability) * 100, 0)::numeric, 2) AS avg_default_risk_pct
FROM loan_applications;

-- Breakdown by Loan Grade
SELECT
    loan_grade,
    COUNT(*) AS total_apps,
    ROUND(AVG(loan_amnt)::numeric, 2) AS avg_loan_amount,
    ROUND((AVG(default_probability) * 100)::numeric, 2) AS avg_default_risk_pct
FROM loan_applications
GROUP BY loan_grade
ORDER BY loan_grade;

-- Breakdown by Loan Purpose / Intent
SELECT
    loan_intent,
    COUNT(*) AS total_apps,
    ROUND(AVG(loan_amnt)::numeric, 2) AS avg_loan_amount,
    ROUND((AVG(default_probability) * 100)::numeric, 2) AS avg_default_risk_pct
FROM loan_applications
GROUP BY loan_intent
ORDER BY total_apps DESC;


-- ----------------------------------------------------------------------------
-- 6. ADMIN MAINTENANCE QUERIES (UNCOMMENT ONLY WHEN NEEDED)
-- ----------------------------------------------------------------------------

-- Block a user account by email
-- UPDATE users SET status = 'blocked' WHERE email = 'example@gmail.com';

-- Unblock a user account by email
-- UPDATE users SET status = 'active' WHERE email = 'example@gmail.com';

-- Change a user's role (applicant | customer | analyst | admin)
-- UPDATE users SET role = 'analyst', department = 'Credit Risk Underwriting' WHERE email = 'example@gmail.com';

-- Delete a specific test loan application
-- DELETE FROM loan_applications WHERE application_id = 'LN-XXXXXXXX';
