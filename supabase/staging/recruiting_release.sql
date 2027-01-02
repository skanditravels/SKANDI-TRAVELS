-- psql entry point. Use only in an approved staging environment.
-- Both canonical scripts are transactional and rerunnable. Stop on the first error.
\set ON_ERROR_STOP on
\ir ../../docs/recruiting/candidate-profiles-deployment.sql
\ir employee_central.sql
\ir recruiting_smoke.sql
