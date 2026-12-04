-- Master Instrumen Asesmen (IA.01..IA.11).
-- Dikelola Admin; sama untuk semua pengajuan. Dipakai oleh MAPA.01 (kolom
-- instrument_id pada assessment_plan_units) dan MAPA.02 (application_instruments),
-- serta oleh potensi asesi (0016). Diletakkan di sini agar FK dapat inline.
CREATE TABLE IF NOT EXISTS instruments_assessment (
    id         varchar(32) PRIMARY KEY,
    code       varchar(20) NOT NULL,     -- 'IA.01'..'IA.11'
    name       text        NOT NULL,     -- mis. "Ceklis Observasi"
    sort_order smallint    NOT NULL DEFAULT 0,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_instruments_assessment_code UNIQUE (code)
);
