-- FR.MAPA.02 - Peta Instrumen Asesmen (instance hub)
-- Matriks: instrumen (IA.01..IA.11) x Unit Kompetensi (opsional per KUK) untuk
-- sebuah permohonan. Ini juga "instance hub": tiap tabel detail per-IA
-- (IA.01..IA.11) merujuk ke baris di sini lewat kolom application_instrument_id.
-- Sumber baris: hasil MAPA.01/MAPA.02 dan/atau potensi asesi terpilih.
CREATE TABLE IF NOT EXISTS application_instruments (
    id                          varchar(32) PRIMARY KEY,
    application_id              varchar(32) NOT NULL,   -- instance per permohonan (asesi)
    instrument_id               varchar(32) NOT NULL,   -- FK master instrumen (IA.01..IA.11)
    competency_unit_id          varchar(32) NOT NULL,
    competency_unit_criteria_id varchar(32),            -- opsional: bila dipetakan per KUK
    sort_order                  smallint    NOT NULL DEFAULT 0,
    created_at                  timestamptz NOT NULL DEFAULT now(),
    updated_at                  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_application_instruments_application FOREIGN KEY (application_id) REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_application_instruments_instrument FOREIGN KEY (instrument_id) REFERENCES instruments_assessment (id) ON DELETE RESTRICT,
    CONSTRAINT fk_application_instruments_unit FOREIGN KEY (competency_unit_id) REFERENCES competency_units (id) ON DELETE RESTRICT,
    CONSTRAINT fk_application_instruments_kuk  FOREIGN KEY (competency_unit_criteria_id) REFERENCES competency_unit_criteria (id) ON DELETE SET NULL
);
-- Satu instrumen tidak boleh dipetakan dua kali ke unit/KUK yang sama
-- (NULL KUK disamakan lewat COALESCE).
CREATE UNIQUE INDEX IF NOT EXISTS uq_application_instruments_instance ON application_instruments
    (application_id, instrument_id, competency_unit_id, COALESCE(competency_unit_criteria_id, ''));
CREATE INDEX IF NOT EXISTS idx_application_instruments_instrument ON application_instruments (instrument_id);
