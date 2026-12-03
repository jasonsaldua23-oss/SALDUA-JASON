-- Skillbridge is open to graduates of every degree program and school, not only BIT graduates of one campus.
--   profiles.specialization (one of the five BIT majors) becomes profiles.program, the graduate's degree program
--   profiles.school is the school they graduated from
-- Graduates who joined before this change keep their details: their program gets the full BIT degree name and
-- their school is the campus Skillbridge started at.

ALTER TABLE profiles RENAME COLUMN specialization TO program;
ALTER TABLE profiles ADD COLUMN school TEXT;

UPDATE profiles SET program = 'Bachelor of Industrial Technology – ' || program
WHERE program IN ('Computer Technology', 'Electrical Technology', 'Electronics Technology', 'Drafting Technology', 'Machine Technology');

UPDATE profiles SET school = 'Bulacan State University – Meneses Campus'
WHERE program IS NOT NULL AND school IS NULL;
