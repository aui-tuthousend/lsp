-- Master data role. Baris role diisi oleh seeder (cmd/seed), id digenerate di Go.
CREATE TABLE IF NOT EXISTS roles (
    id          varchar(32)  PRIMARY KEY,          -- short uuid, digenerate di Go
    code        varchar(50)  NOT NULL,             -- mis. 'admin', 'manager_sertifikasi'
    name        varchar(100) NOT NULL,             -- mis. 'Manager Sertifikasi'
    description text,
    created_at  timestamptz  NOT NULL DEFAULT now(),
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_roles_code UNIQUE (code)
);

DROP TRIGGER IF EXISTS trg_roles_updated_at ON roles;
CREATE TRIGGER trg_roles_updated_at
BEFORE UPDATE ON roles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
