-- Skema sertifikasi (mis. 'Gada Pratama') beserta struktur unit kompetensi:
-- unit -> elemen -> kriteria. Dipakai sebagai master data penilaian.
-- Tiap tabel memakai trigger updated_at dan index untuk kolom relasi.

CREATE TABLE IF NOT EXISTS certification_schemas (
    id                varchar(32)  PRIMARY KEY,          -- short uuid, digenerate di Go
    code              varchar(50)  NOT NULL,             -- slug internal, mis. 'gada_pratama'
    name              varchar(255) NOT NULL,             -- mis. 'Gada Pratama'
    schema_code       varchar(100),                      -- nomor resmi BNSP, mis. 'SS/OKU/04/GU/X/2019'
    sort_order        smallint     NOT NULL DEFAULT 0,
    is_active         boolean      NOT NULL DEFAULT true,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_certification_schemas_code UNIQUE (code),
    CONSTRAINT uq_certification_schemas_name UNIQUE (name)
);

DROP TRIGGER IF EXISTS trg_certification_schemas_updated_at ON certification_schemas;
CREATE TRIGGER trg_certification_schemas_updated_at
BEFORE UPDATE ON certification_schemas
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_certification_schemas_sort_order ON certification_schemas (sort_order);
