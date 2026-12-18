-- Master jenis TUK (Tempat Uji Kompetensi): Mandiri / Sewaktu / Tempat Kerja.
-- Dikelola Admin; baris awal diisi seeder (cmd/seed), id digenerate di Go.
CREATE TABLE IF NOT EXISTS tuk_types (
    id         varchar(32) PRIMARY KEY,
    code       varchar(50) NOT NULL,
    label      text        NOT NULL,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_tuk_types_code UNIQUE (code)
);

DROP TRIGGER IF EXISTS trg_tuk_types_updated_at ON tuk_types;
CREATE TRIGGER trg_tuk_types_updated_at
BEFORE UPDATE ON tuk_types
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
