-- Disposable PostgreSQL fixture for P0-08C. Never run against hosted databases.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE TABLE public.quizzes (id text PRIMARY KEY);
CREATE TABLE public.exercises (id uuid PRIMARY KEY);
CREATE TABLE public.lessons (id uuid PRIMARY KEY);
