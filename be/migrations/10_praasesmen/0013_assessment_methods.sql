-- Master Metode Asesmen & keterkaitannya dengan Instrumen Asesmen (IA) — M:N.
-- Menggantikan enum evidence_option (FR.AK.01/AK.02/MAPA.01). Dikelola Admin;
-- data seed metode baku ada di `be/seeders` (cmd/seed), bukan di migrasi.
-- Diletakkan sebelum plan units & record evidences agar FK dapat inline.
CREATE TABLE IF NOT EXISTS assessment_methods (
    id         varchar(32) PRIMARY KEY,
    code       varchar(50) NOT NULL,
    name       text        NOT NULL,
    sort_order smallint    NOT NULL DEFAULT 0,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_methods_code UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS assessment_method_instruments (
    assessment_method_id varchar(32) NOT NULL,
    instrument_id        varchar(32) NOT NULL,
    sort_order           smallint    NOT NULL DEFAULT 0,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_assessment_method_instruments PRIMARY KEY (assessment_method_id, instrument_id),
    CONSTRAINT fk_assessment_method_instruments_method FOREIGN KEY (assessment_method_id)
        REFERENCES assessment_methods (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_method_instruments_instrument FOREIGN KEY (instrument_id)
        REFERENCES instruments_assessment (id) ON DELETE CASCADE
);
